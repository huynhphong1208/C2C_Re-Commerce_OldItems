import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '@reloop/shared';
import { Audit, AuthUser, CurrentUser, Public, Roles } from '../../common';
import { PrismaService } from '../../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { MockShippingWebhookDto } from './dto/mock-webhook.dto';
import { ShippingService } from './shipping.service';

@Controller('shipping')
export class ShippingController {
  constructor(
    private readonly shippingService: ShippingService,
    private readonly prisma: PrismaService,
    private readonly ordersService: OrdersService,
  ) {}

  @Public()
  @Get('estimate')
  async estimate(
    @Query('listingId') listingIdRaw: string,
    @Query('lat') latRaw: string,
    @Query('lng') lngRaw: string,
  ) {
    const listingId = Number(listingIdRaw);
    const lat = Number(latRaw);
    const lng = Number(lngRaw);

    if (
      !Number.isInteger(listingId) ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    ) {
      throw new BadRequestException({
        code: 'INVALID_SHIPPING_QUERY',
        message: 'Thiếu hoặc sai tham số listingId, lat, lng',
      });
    }

    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true, lat: true, lng: true, weightG: true, province: true },
    });

    if (!listing) {
      throw new NotFoundException({
        code: 'LISTING_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm',
      });
    }

    return {
      listingId: listing.id,
      fromProvince: listing.province,
      ...this.shippingService.quote(
        { lat: listing.lat, lng: listing.lng },
        { lat, lng },
        listing.weightG,
      ),
    };
  }

  @Roles(Role.ADMIN)
  @Audit('SHIPPING_MOCK_WEBHOOK')
  @Post('mock-webhook')
  mockWebhook(
    @CurrentUser() user: AuthUser,
    @Body() dto: MockShippingWebhookDto,
  ) {
    return this.ordersService.markDeliveredByTracking(
      dto.trackingCode,
      user.id,
    );
  }
}

