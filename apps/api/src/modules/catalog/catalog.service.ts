import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async getCategoryTree() {
    const parents = await this.prisma.category.findMany({
      where: { parentId: null },
      include: { children: { orderBy: { name: 'asc' } } },
      orderBy: { name: 'asc' },
    });
    return { data: parents };
  }

  async getBrands() {
    const brands = await this.prisma.brand.findMany({
      orderBy: { name: 'asc' },
    });
    return { data: brands };
  }

  async createCategory(dto: CreateCategoryDto) {
    const exists = await this.prisma.category.findUnique({
      where: { slug: dto.slug },
    });
    if (exists) {
      throw new ConflictException({
        code: 'CATEGORY_SLUG_EXISTS',
        message: 'Slug danh mục đã tồn tại',
      });
    }
    const created = await this.prisma.category.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        parentId: dto.parentId ?? null,
        icon: dto.icon ?? null,
        co2PerItemKg: dto.co2PerItemKg ?? 0,
        waterPerItemL: dto.waterPerItemL ?? 0,
      },
    });
    return { data: created };
  }

  async updateCategory(id: number, dto: Partial<CreateCategoryDto>) {
    const current = await this.prisma.category.findUnique({ where: { id } });
    if (!current) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Không tìm thấy danh mục',
      });
    }
    const updated = await this.prisma.category.update({
      where: { id },
      data: dto,
    });
    return { data: updated };
  }

  async deleteCategory(id: number) {
    const current = await this.prisma.category.findUnique({ where: { id } });
    if (!current) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Không tìm thấy danh mục',
      });
    }
    await this.prisma.category.delete({ where: { id } });
    return { data: { deleted: true, id } };
  }
}
