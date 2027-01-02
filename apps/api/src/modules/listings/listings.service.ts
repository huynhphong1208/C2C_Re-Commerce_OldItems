import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ConditionGradeDto, CreateListingDto } from './dto/create-listing.dto';
import { QueryListingsDto } from './dto/query-listings.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { findForbiddenKeyword } from './forbidden-keywords';
import { buildSearchText, removeVietnameseAccents, slugifyVietnamese } from './text-utils';

const UNVERIFIED_MAX_ACTIVE = 5;
const VIEW_TTL_MS = 30 * 60 * 1000; // 30 phút

function toArray(val?: string | string[]): string[] {
  if (!val) return [];
  const raw = Array.isArray(val) ? val : [val];
  return raw
    .flatMap((v) => v.split(','))
    .map((s) => s.trim())
    .filter(Boolean);
}

@Injectable()
export class ListingsService {
  // Cache chống spam tăng viewCount (1 lần / session / 30 phút)
  private readonly viewCache = new Map<string, number>();

  constructor(private readonly prisma: PrismaService) {}

  private shouldCountView(listingId: number, viewerKey: string): boolean {
    const now = Date.now();
    if (this.viewCache.size > 5000) {
      for (const [k, exp] of this.viewCache.entries()) {
        if (exp <= now) this.viewCache.delete(k);
      }
    }
    const key = `${listingId}:${viewerKey}`;
    const exp = this.viewCache.get(key);
    if (exp && exp > now) return false;
    this.viewCache.set(key, now + VIEW_TTL_MS);
    return true;
  }

  async create(userId: number, dto: CreateListingDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy người dùng',
      });
    }

    if (!user.phoneVerified) {
      throw new ForbiddenException({
        code: 'PHONE_NOT_VERIFIED',
        message: 'Vui lòng xác thực số điện thoại trước khi đăng bán',
      });
    }

    if (user.kycStatus !== 'VERIFIED' && !dto.saveAsDraft) {
      const activeCount = await this.prisma.listing.count({
        where: { sellerId: userId, status: 'ACTIVE' },
      });
      if (activeCount >= UNVERIFIED_MAX_ACTIVE) {
        throw new ForbiddenException({
          code: 'UNVERIFIED_LISTING_LIMIT',
          message: `Tài khoản chưa eKYC chỉ được có tối đa ${UNVERIFIED_MAX_ACTIVE} tin đang hoạt động`,
        });
      }
    }

    if (dto.conditionGrade === ConditionGradeDto.FAIR) {
      const hasDefectImage = dto.images.some((img) => img.isDefect);
      if (!dto.defectNote?.trim() || !hasDefectImage) {
        throw new BadRequestException({
          code: 'FAIR_DEFECT_REQUIRED',
          message: 'Tình trạng Khá (FAIR) bắt buộc mô tả lỗi và gắn nhãn ít nhất 1 ảnh lỗi',
        });
      }
    }

    if (
      dto.originalPrice &&
      dto.conditionGrade !== ConditionGradeDto.NEW_TAG &&
      dto.price > dto.originalPrice
    ) {
      throw new BadRequestException({
        code: 'PRICE_EXCEEDS_ORIGINAL',
        message: 'Giá bán không được lớn hơn giá gốc với sản phẩm đã qua sử dụng',
      });
    }

    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
    });
    if (!category) {
      throw new BadRequestException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Danh mục không tồn tại',
      });
    }

    const brand = dto.brandId
      ? await this.prisma.brand.findUnique({ where: { id: dto.brandId } })
      : null;

    const forbidden = findForbiddenKeyword(`${dto.title} ${dto.description}`);
    const status = forbidden
      ? 'REJECTED'
      : dto.saveAsDraft
      ? 'DRAFT'
      : 'PENDING_REVIEW';
    const rejectReason = forbidden
      ? `Hệ thống tự động từ chối do chứa từ khóa bị cấm: "${forbidden}"`
      : null;

    const searchText = buildSearchText([
      dto.title,
      brand?.name,
      category.name,
      dto.color,
      dto.material,
    ]);

    const tempSlug = `${slugifyVietnamese(dto.title)}-${Date.now()}`;

    const created = await this.prisma.listing.create({
      data: {
        sellerId: userId,
        slug: tempSlug,
        title: dto.title.trim(),
        description: dto.description.trim(),
        searchText,
        categoryId: dto.categoryId,
        brandId: dto.brandId ?? null,
        size: dto.size ?? null,
        color: dto.color ?? null,
        material: dto.material ?? null,
        measurements: (dto.measurements ?? undefined) as any,
        conditionGrade: dto.conditionGrade as any,
        defectNote: dto.defectNote ?? null,
        price: dto.price,
        originalPrice: dto.originalPrice ?? null,
        quantity: dto.quantity ?? 1,
        weightG: dto.weightG,
        lat: dto.lat,
        lng: dto.lng,
        province: dto.province,
        district: dto.district ?? null,
        status: status as any,
        rejectReason,
        co2SavedKg: category.co2PerItemKg,
        images: {
          create: dto.images.map((img, idx) => ({
            url: img.url,
            position: img.position ?? idx,
            isDefect: img.isDefect ?? false,
          })),
        },
      },
      include: { images: { orderBy: { position: 'asc' } } },
    });

    const finalSlug = `${slugifyVietnamese(dto.title)}-${created.id}`;
    const updated = await this.prisma.listing.update({
      where: { id: created.id },
      data: { slug: finalSlug },
      include: {
        images: { orderBy: { position: 'asc' } },
        category: true,
        brand: true,
      },
    });

    return { data: updated };
  }

  async findMine(userId: number, status?: string) {
    const where: Record<string, unknown> = { sellerId: userId };
    if (status && status !== 'ALL') {
      where.status = status;
    }
    const [items, counts] = await Promise.all([
      this.prisma.listing.findMany({
        where: where as any,
        include: {
          images: { orderBy: { position: 'asc' }, take: 1 },
          category: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.listing.groupBy({
        by: ['status'],
        where: { sellerId: userId },
        _count: { _all: true },
      }),
    ]);

    const statusCounts: Record<string, number> = {};
    for (const c of counts) {
      statusCounts[c.status] = c._count._all;
    }

    return { data: items, meta: { statusCounts } };
  }

  async findPublic(query: QueryListingsDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(60, Math.max(1, Number(query.pageSize) || 20));
    const skip = (page - 1) * pageSize;

    const where: Record<string, any> = { status: 'ACTIVE' };

    if (query.q && query.q.trim()) {
      const normalizedQ = removeVietnameseAccents(query.q.trim()).toLowerCase();
      where.OR = [
        { searchText: { contains: normalizedQ, mode: 'insensitive' } },
        { title: { contains: query.q.trim(), mode: 'insensitive' } },
      ];
    }

    // Category filter (bao gồm cả danh mục con nếu là danh mục cha)
    if (query.category && query.category.trim()) {
      const cat = await this.prisma.category.findUnique({
        where: { slug: query.category.trim() },
        include: { children: { select: { id: true } } },
      });
      if (cat) {
        const ids = [cat.id, ...cat.children.map((c) => c.id)];
        where.categoryId = { in: ids };
      } else {
        return {
          data: [],
          meta: { page, pageSize, total: 0, totalPages: 1 },
          facets: { conditions: [], sizes: [], brands: [] },
        };
      }
    }

    const brandSlugs = toArray(query.brand);
    if (brandSlugs.length > 0) {
      where.brand = { slug: { in: brandSlugs } };
    }

    const sizes = toArray(query.size);
    if (sizes.length > 0) {
      where.size = { in: sizes };
    }

    const conditions = toArray(query.condition);
    if (conditions.length > 0) {
      where.conditionGrade = { in: conditions };
    }

    const colors = toArray(query.color);
    if (colors.length > 0) {
      where.color = { in: colors };
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.price = {};
      if (query.minPrice !== undefined) where.price.gte = Number(query.minPrice);
      if (query.maxPrice !== undefined) where.price.lte = Number(query.maxPrice);
    }

    if (query.province && query.province.trim()) {
      where.province = { equals: query.province.trim(), mode: 'insensitive' };
    }

    if (query.verifiedSeller === 'true') {
      where.seller = { kycStatus: 'VERIFIED' };
    }

    // Haversine SQL lọc bán kính + khoảng cách km chính xác (N3)
    let distanceMap: Map<number, number> | null = null;
    if (
      query.lat !== undefined &&
      query.lng !== undefined &&
      Number.isFinite(Number(query.lat)) &&
      Number.isFinite(Number(query.lng))
    ) {
      const lat = Number(query.lat);
      const lng = Number(query.lng);
      const radius = Math.min(100, Math.max(1, Number(query.radius) || 20));
      const d = radius / 111;

      const nearbyRows = await this.prisma.$queryRaw<Array<{ id: number; distance_km: number }>>(
        Prisma.sql`
          SELECT id,
            (6371 * acos(
              LEAST(1, GREATEST(-1,
                cos(radians(${lat})) * cos(radians(lat)) * cos(radians(lng) - radians(${lng}))
                + sin(radians(${lat})) * sin(radians(lat))
              ))
            )) AS distance_km
          FROM "Listing"
          WHERE status = 'ACTIVE'
            AND lat BETWEEN ${lat - d} AND ${lat + d}
            AND lng BETWEEN ${lng - d} AND ${lng + d}
          ORDER BY distance_km ASC
          LIMIT 200
        `,
      );

      distanceMap = new Map();
      const matchedIds: number[] = [];
      for (const row of nearbyRows) {
        const km = Math.round(Number(row.distance_km) * 10) / 10;
        if (km <= radius) {
          distanceMap.set(row.id, km);
          matchedIds.push(row.id);
        }
      }

      if (matchedIds.length === 0) {
        return {
          data: [],
          meta: { page, pageSize, total: 0, totalPages: 1 },
          facets: { conditions: [], sizes: [], brands: [] },
        };
      }
      where.id = { in: matchedIds };
    }

    let orderBy: any = { createdAt: 'desc' };
    switch (query.sort) {
      case 'price_asc':
        orderBy = { price: 'asc' };
        break;
      case 'price_desc':
        orderBy = { price: 'desc' };
        break;
      case 'popular':
        orderBy = { viewCount: 'desc' };
        break;
      case 'newest':
      default:
        orderBy = { createdAt: 'desc' };
        break;
    }

    const [items, total, condFacets, sizeFacets, brandFacets] = await Promise.all([
      this.prisma.listing.findMany({
        where,
        include: {
          images: { orderBy: { position: 'asc' } },
          category: { select: { id: true, name: true, slug: true, parentId: true } },
          brand: { select: { id: true, name: true, slug: true } },
          seller: {
            select: {
              id: true,
              username: true,
              avatarUrl: true,
              kycStatus: true,
              reputationScore: true,
            },
          },
        },
        orderBy,
        skip,
        take: pageSize,
      }),
      this.prisma.listing.count({ where }),
      this.prisma.listing.groupBy({
        by: ['conditionGrade'],
        where: { ...where, conditionGrade: undefined },
        _count: { _all: true },
      }),
      this.prisma.listing.groupBy({
        by: ['size'],
        where: { ...where, size: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.listing.groupBy({
        by: ['brandId'],
        where: { ...where, brandId: { not: null } },
        _count: { _all: true },
      }),
    ]);

    const brandIds = brandFacets
      .map((b) => b.brandId)
      .filter((id): id is number => id !== null);
    const brandMap = new Map<number, { name: string; slug: string }>();
    if (brandIds.length > 0) {
      const rows = await this.prisma.brand.findMany({
        where: { id: { in: brandIds } },
        select: { id: true, name: true, slug: true },
      });
      for (const r of rows) brandMap.set(r.id, { name: r.name, slug: r.slug });
    }

    const enrichedItems = items.map((item) => ({
      ...item,
      distanceKm: distanceMap ? distanceMap.get(item.id) ?? null : null,
    }));

    if (query.sort === 'nearest' && distanceMap) {
      enrichedItems.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }

    return {
      data: enrichedItems,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
      facets: {
        conditions: condFacets.map((f) => ({
          value: f.conditionGrade,
          count: f._count._all,
        })),
        sizes: sizeFacets
          .filter((f): f is typeof f & { size: string } => Boolean(f.size))
          .map((f) => ({ value: f.size, count: f._count._all }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 16),
        brands: brandFacets
          .map((f) => {
            if (!f.brandId) return null;
            const info = brandMap.get(f.brandId);
            if (!info) return null;
            return { slug: info.slug, name: info.name, count: f._count._all };
          })
          .filter(Boolean)
          .sort((a: any, b: any) => b.count - a.count),
      },
    };
  }

  async findBySlug(slug: string, viewerKey = 'anon') {
    const listing = await this.prisma.listing.findUnique({
      where: { slug },
      include: {
        images: { orderBy: { position: 'asc' } },
        category: {
          include: { parent: { select: { id: true, name: true, slug: true } } },
        },
        brand: true,
        seller: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
            bio: true,
            province: true,
            kycStatus: true,
            reputationScore: true,
            createdAt: true,
          },
        },
      },
    });

    if (!listing || listing.status === 'HIDDEN') {
      throw new NotFoundException({
        code: 'LISTING_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm',
      });
    }

    if (listing.status === 'ACTIVE' && this.shouldCountView(listing.id, viewerKey)) {
      this.prisma.listing
        .update({
          where: { id: listing.id },
          data: { viewCount: { increment: 1 } },
        })
        .catch(() => {});
    }

    const [completedOrders, lateOrCancelled, sameShopListings] = await Promise.all([
      this.prisma.order.count({
        where: {
          sellerId: listing.sellerId,
          status: { in: ['COMPLETED', 'RELEASED'] },
        },
      }),
      this.prisma.order.count({
        where: {
          sellerId: listing.sellerId,
          status: 'CANCELLED_REFUNDED',
        },
      }),
      this.prisma.listing.findMany({
        where: {
          sellerId: listing.sellerId,
          status: 'ACTIVE',
          id: { not: listing.id },
        },
        include: {
          images: { orderBy: { position: 'asc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        take: 4,
      }),
    ]);

    const denom = completedOrders + lateOrCancelled;
    const onTimeRate =
      denom > 0 ? Math.round((completedOrders / denom) * 100) / 100 : 1;

    return {
      data: {
        ...listing,
        seller: {
          ...listing.seller,
          completedOrders,
          onTimeRate,
          isTrustedSeller: listing.seller.reputationScore >= 4.5 && completedOrders >= 10,
        },
        sameShopListings,
      },
    };
  }

  async getShopByUsername(username: string) {
    const seller = await this.prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        fullName: true,
        avatarUrl: true,
        bio: true,
        province: true,
        kycStatus: true,
        reputationScore: true,
        createdAt: true,
      },
    });

    if (!seller) {
      throw new NotFoundException({
        code: 'SHOP_NOT_FOUND',
        message: 'Không tìm thấy shop',
      });
    }

    const [activeListings, reviews, completedOrders] = await Promise.all([
      this.prisma.listing.findMany({
        where: { sellerId: seller.id, status: 'ACTIVE' },
        include: {
          images: { orderBy: { position: 'asc' }, take: 1 },
          category: { select: { id: true, name: true, slug: true } },
          brand: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.review.findMany({
        where: { targetId: seller.id },
        include: {
          author: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.order.count({
        where: {
          sellerId: seller.id,
          status: { in: ['COMPLETED', 'RELEASED'] },
        },
      }),
    ]);

    const reviewCount = reviews.length;
    const avgRating =
      reviewCount > 0
        ? Math.round(
            (reviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount) * 10,
          ) / 10
        : seller.reputationScore;

    return {
      data: {
        seller: {
          ...seller,
          completedOrders,
          activeCount: activeListings.length,
          reviewCount,
          avgRating,
          isTrustedSeller: seller.reputationScore >= 4.5 && completedOrders >= 10,
        },
        listings: activeListings,
        reviews,
      },
    };
  }

  async update(userId: number, id: number, dto: UpdateListingDto) {
    const current = await this.prisma.listing.findUnique({
      where: { id },
      include: { category: true, brand: true },
    });
    if (!current) {
      throw new NotFoundException({
        code: 'LISTING_NOT_FOUND',
        message: 'Không tìm thấy tin đăng',
      });
    }
    if (current.sellerId !== userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền chỉnh sửa tin đăng này',
      });
    }

    if (
      current.status === 'RESERVED' &&
      dto.price !== undefined &&
      dto.price !== current.price
    ) {
      throw new ConflictException({
        code: 'LISTING_RESERVED_NO_PRICE_EDIT',
        message: 'Không thể sửa giá khi sản phẩm đang được giữ hàng thanh toán',
      });
    }

    const nextTitle = dto.title ?? current.title;
    const nextDesc = dto.description ?? current.description;
    const forbidden = findForbiddenKeyword(`${nextTitle} ${nextDesc}`);

    const sensitiveChanged =
      dto.images !== undefined ||
      (dto.conditionGrade !== undefined &&
        dto.conditionGrade !== current.conditionGrade);

    let nextStatus = current.status;
    let rejectReason = current.rejectReason;
    if (forbidden) {
      nextStatus = 'REJECTED';
      rejectReason = `Hệ thống tự động từ chối do chứa từ khóa bị cấm: "${forbidden}"`;
    } else if (sensitiveChanged && current.status === 'ACTIVE') {
      nextStatus = 'PENDING_REVIEW';
      rejectReason = null;
    }

    const searchText = buildSearchText([
      nextTitle,
      current.brand?.name,
      current.category.name,
      dto.color ?? current.color,
      dto.material ?? current.material,
    ]);

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.images) {
        await tx.listingImage.deleteMany({ where: { listingId: id } });
      }
      return tx.listing.update({
        where: { id },
        data: {
          title: dto.title?.trim(),
          description: dto.description?.trim(),
          categoryId: dto.categoryId,
          brandId: dto.brandId,
          size: dto.size,
          color: dto.color,
          material: dto.material,
          measurements: dto.measurements as any,
          conditionGrade: dto.conditionGrade as any,
          defectNote: dto.defectNote,
          price: dto.price,
          originalPrice: dto.originalPrice,
          quantity: dto.quantity,
          weightG: dto.weightG,
          lat: dto.lat,
          lng: dto.lng,
          province: dto.province,
          district: dto.district,
          searchText,
          status: nextStatus as any,
          rejectReason,
          images: dto.images
            ? {
                create: dto.images.map((img, idx) => ({
                  url: img.url,
                  position: img.position ?? idx,
                  isDefect: img.isDefect ?? false,
                })),
              }
            : undefined,
        },
        include: { images: { orderBy: { position: 'asc' } } },
      });
    });

    return { data: updated };
  }

  async hide(userId: number, id: number) {
    const current = await this.prisma.listing.findUnique({ where: { id } });
    if (!current) {
      throw new NotFoundException({
        code: 'LISTING_NOT_FOUND',
        message: 'Không tìm thấy tin đăng',
      });
    }
    if (current.sellerId !== userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền ẩn tin đăng này',
      });
    }
    const updated = await this.prisma.listing.update({
      where: { id },
      data: { status: 'HIDDEN' },
    });
    return { data: updated };
  }
}
