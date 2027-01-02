import { Controller, Get, Query } from '@nestjs/common';
import { Role } from '@reloop/shared';
import { Roles } from '../../common';
import { AnalyticsFilterDto } from './analytics.filters';
import { AnalyticsService } from './analytics.service';

@Roles(Role.ADMIN)
@Controller('admin/analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('meta')
  meta() {
    return this.analyticsService.meta();
  }

  @Get('kpis')
  kpis(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.kpis(query);
  }

  @Get('revenue-series')
  revenueSeries(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.revenueSeries(query);
  }

  @Get('geo')
  geo(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.geo(query);
  }

  @Get('category-tree')
  categoryTree(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.categoryTree(query);
  }

  @Get('funnel')
  funnel(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.funnel(query);
  }

  @Get('utm')
  utm(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.utm(query);
  }

  @Get('escrow-flow')
  escrowFlow(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.escrowFlow(query);
  }

  @Get('escrow-balance')
  escrowBalance(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.escrowBalance(query);
  }

  @Get('sla')
  sla(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.sla(query);
  }

  @Get('seller-risk')
  sellerRisk(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.sellerRisk(query);
  }

  @Get('security/payments')
  securityPayments(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.securityPayments(query);
  }

  @Get('security/logins')
  securityLogins(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.securityLogins(query);
  }

  @Get('security/cancellations')
  securityCancellations(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.securityCancellations(query);
  }

  @Get('security/referral-fraud')
  securityReferralFraud(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.securityReferralFraud(query);
  }

  @Get('drill/orders')
  drillOrders(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.drillOrders(query);
  }

  @Get('drill/products')
  drillProducts(@Query() query: AnalyticsFilterDto) {
    return this.analyticsService.drillProducts(query);
  }
}
