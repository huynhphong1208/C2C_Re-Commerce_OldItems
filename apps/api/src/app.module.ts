import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { CsrfGuard, JwtAuthGuard, RolesGuard } from './common';
import { ContractsModule } from './contracts/contracts.module';
import { PrismaModule } from './prisma/prisma.module';

// TV1 modules
import { AuditInterceptor } from './modules/audit/audit.interceptor';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { CartModule } from './modules/cart/cart.module';
import { CheckoutModule } from './modules/checkout/checkout.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { OrdersModule } from './modules/orders/orders.module';
import { EscrowModule } from './modules/escrow/escrow.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { ShippingModule } from './modules/shipping/shipping.module';
import { DisputesModule } from './modules/disputes/disputes.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { AuditModule } from './modules/audit/audit.module';

// TV2 modules
import { CatalogModule } from './modules/catalog/catalog.module';
import { ListingsModule } from './modules/listings/listings.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { ModerationModule } from './modules/moderation/moderation.module';
import { GeoModule } from './modules/geo/geo.module';
import { RecycleModule } from './modules/recycle/recycle.module';
import { OffersModule } from './modules/offers/offers.module';
import { ChatModule } from './modules/chat/chat.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { RecommendModule } from './modules/recommend/recommend.module';

// TV3 modules
import { TrackingModule } from './modules/tracking/tracking.module';
import { VouchersModule } from './modules/vouchers/vouchers.module';
import { CampaignsModule } from './modules/campaigns/campaigns.module';
import { ReferralsModule } from './modules/referrals/referrals.module';
import { GreenPointsModule } from './modules/green-points/green-points.module';
import { MailModule } from './modules/mail/mail.module';
import { BlogModule } from './modules/blog/blog.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { SeoModule } from './modules/seo/seo.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    JwtModule.register({ global: true }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    PrismaModule,
    ContractsModule,
    // TV1
    AuthModule,
    UsersModule,
    CartModule,
    CheckoutModule,
    PaymentsModule,
    OrdersModule,
    EscrowModule,
    LedgerModule,
    ShippingModule,
    DisputesModule,
    WalletModule,
    DocumentsModule,
    AuditModule,
    // TV2
    CatalogModule,
    ListingsModule,
    UploadsModule,
    ModerationModule,
    GeoModule,
    RecycleModule,
    OffersModule,
    ChatModule,
    NotificationsModule,
    ReviewsModule,
    RecommendModule,
    // TV3
    TrackingModule,
    VouchersModule,
    CampaignsModule,
    ReferralsModule,
    GreenPointsModule,
    MailModule,
    BlogModule,
    AnalyticsModule,
    SeoModule,
  ],
  controllers: [AppController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}
