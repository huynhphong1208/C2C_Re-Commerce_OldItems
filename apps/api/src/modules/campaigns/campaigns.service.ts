import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CampaignType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  BuildUtmLinkDto,
  CreateCampaignDto,
  UpdateCampaignDto,
} from './dto/campaign.dto';

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async getActiveFlashSale() {
    const now = new Date();
    const campaign = await this.prisma.campaign.findFirst({
      where: {
        type: CampaignType.FLASH_SALE,
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gte: now },
      },
      include: {
        vouchers: {
          where: {
            isActive: true,
            startsAt: { lte: now },
            endsAt: { gte: now },
          },
          orderBy: { value: 'desc' },
        },
      },
      orderBy: { endsAt: 'asc' },
    });

    if (!campaign) return null;

    return {
      ...campaign,
      vouchers: campaign.vouchers.filter((v) => v.usedCount < v.usageLimit),
    };
  }

  async getBySlug(slug: string) {
    const now = new Date();
    const campaign = await this.prisma.campaign.findUnique({
      where: { slug },
      include: {
        vouchers: {
          where: {
            isActive: true,
            endsAt: { gte: now },
          },
          orderBy: { value: 'desc' },
        },
      },
    });

    if (!campaign || !campaign.isActive) {
      throw new NotFoundException({
        code: 'CAMPAIGN_NOT_FOUND',
        message: 'Không tìm thấy chiến dịch',
      });
    }

    return campaign;
  }

  async findAll() {
    return this.prisma.campaign.findMany({
      include: {
        _count: { select: { vouchers: true } },
      },
      orderBy: { startsAt: 'desc' },
    });
  }

  async create(dto: CreateCampaignDto) {
    const slug = dto.slug.trim().toLowerCase();
    const existing = await this.prisma.campaign.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException({
        code: 'CAMPAIGN_SLUG_EXISTS',
        message: 'Slug chiến dịch đã tồn tại',
      });
    }
    if (new Date(dto.startsAt) >= new Date(dto.endsAt)) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: 'Thời gian bắt đầu phải nhỏ hơn thời gian kết thúc',
      });
    }

    return this.prisma.campaign.create({
      data: {
        name: dto.name.trim(),
        slug,
        type: dto.type,
        utmSource: dto.utmSource.trim().toLowerCase(),
        utmMedium: dto.utmMedium.trim().toLowerCase(),
        utmCampaign: dto.utmCampaign.trim().toLowerCase(),
        heroTitle: dto.heroTitle.trim(),
        heroImage: dto.heroImage?.trim() || null,
        content: dto.content ?? null,
        startsAt: new Date(dto.startsAt),
        endsAt: new Date(dto.endsAt),
        isActive: dto.isActive ?? true,
      },
    });
  }

  async update(id: number, dto: UpdateCampaignDto) {
    const existing = await this.prisma.campaign.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'CAMPAIGN_NOT_FOUND',
        message: 'Không tìm thấy chiến dịch',
      });
    }

    const startsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;
    if (startsAt >= endsAt) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: 'Thời gian bắt đầu phải nhỏ hơn thời gian kết thúc',
      });
    }

    return this.prisma.campaign.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.utmSource !== undefined
          ? { utmSource: dto.utmSource.trim().toLowerCase() }
          : {}),
        ...(dto.utmMedium !== undefined
          ? { utmMedium: dto.utmMedium.trim().toLowerCase() }
          : {}),
        ...(dto.utmCampaign !== undefined
          ? { utmCampaign: dto.utmCampaign.trim().toLowerCase() }
          : {}),
        ...(dto.heroTitle !== undefined ? { heroTitle: dto.heroTitle.trim() } : {}),
        ...(dto.heroImage !== undefined ? { heroImage: dto.heroImage.trim() || null } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
        ...(dto.startsAt !== undefined ? { startsAt } : {}),
        ...(dto.endsAt !== undefined ? { endsAt } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async remove(id: number) {
    const existing = await this.prisma.campaign.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'CAMPAIGN_NOT_FOUND',
        message: 'Không tìm thấy chiến dịch',
      });
    }
    await this.prisma.voucher.updateMany({
      where: { campaignId: id },
      data: { campaignId: null },
    });
    await this.prisma.campaign.delete({ where: { id } });
    return { deleted: true, id };
  }

  buildUtmLink(dto: BuildUtmLinkDto) {
    const base =
      this.configService.get<string>('WEB_URL') || 'http://localhost:3000';
    const path = dto.path.startsWith('/') ? dto.path : `/${dto.path}`;
    const url = new URL(path, base);
    url.searchParams.set('utm_source', dto.utmSource.trim().toLowerCase());
    url.searchParams.set('utm_medium', dto.utmMedium.trim().toLowerCase());
    url.searchParams.set('utm_campaign', dto.utmCampaign.trim().toLowerCase());
    if (dto.utmContent?.trim()) {
      url.searchParams.set('utm_content', dto.utmContent.trim().toLowerCase());
    }
    return { url: url.toString() };
  }
}

