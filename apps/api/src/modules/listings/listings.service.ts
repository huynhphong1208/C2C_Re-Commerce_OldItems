import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ConditionGradeDto, CreateListingDto } from './dto/create-listing.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { findForbiddenKeyword } from './forbidden-keywords';
import { buildSearchText, slugifyVietnamese } from './text-utils';

const UNVERIFIED_MAX_ACTIVE = 5;

@Injectable()
export class ListingsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: number, dto: CreateListingDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy người dùng',
      });
    }

    // BR-03: Chưa xác thực SĐT → không được đăng bán
    if (!user.phoneVerified) {
      throw new ForbiddenException({
        code: 'PHONE_NOT_VERIFIED',
        message: 'Vui lòng xác thực số điện thoại trước khi đăng bán',
      });
    }

    // BR-03: Chưa eKYC → tối đa 5 tin đang ACTIVE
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

    // BR-11: Hàng FAIR bắt buộc ghi chú lỗi + ít nhất 1 ảnh lỗi
    if (dto.conditionGrade === ConditionGradeDto.FAIR) {
      const hasDefectImage = dto.images.some((img) => img.isDefect);
      if (!dto.defectNote?.trim() || !hasDefectImage) {
        throw new BadRequestException({
          code: 'FAIR_DEFECT_REQUIRED',
          message: 'Tình trạng Khá (FAIR) bắt buộc mô tả lỗi và gắn nhãn ít nhất 1 ảnh lỗi',
        });
      }
    }

    // BR-14: Nếu có originalPrice và không phải NEW_TAG → price <= originalPrice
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

    // Lọc từ khóa cấm (BR-12)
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

    // Cập nhật slug chuẩn: slugify(title) + '-' + id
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
    if (status) {
      where.status = status;
    }
    const items = await this.prisma.listing.findMany({
      where: where as any,
      include: {
        images: { orderBy: { position: 'asc' }, take: 1 },
        category: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { data: items };
  }

  // Bản khung N1 cho TV3/trang chủ – N2 sẽ mở rộng đầy đủ bộ lọc + facets + pg_trgm
  async findPublic(page = 1, pageSize = 20) {
    const skip = (page - 1) * pageSize;
    const [items, total] = await Promise.all([
      this.prisma.listing.findMany({
        where: { status: 'ACTIVE' },
        include: {
          images: { orderBy: { position: 'asc' } },
          category: { select: { id: true, name: true, slug: true } },
          brand: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      this.prisma.listing.count({ where: { status: 'ACTIVE' } }),
    ]);

    return {
      data: items,
      meta: { page, pageSize, total },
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

    // BR-16: Không sửa giá khi tin đang RESERVED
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

    // Kiểm tra từ khóa cấm nếu đổi title/description
    const nextTitle = dto.title ?? current.title;
    const nextDesc = dto.description ?? current.description;
    const forbidden = findForbiddenKeyword(`${nextTitle} ${nextDesc}`);

    // BR-16: Sửa ảnh hoặc tình trạng → quay về PENDING_REVIEW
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
