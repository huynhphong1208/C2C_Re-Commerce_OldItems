import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Role } from '@reloop/shared';
import { Audit, Public, Roles } from '../../common';
import { CampaignsService } from './campaigns.service';
import {
  BuildUtmLinkDto,
  CreateCampaignDto,
  UpdateCampaignDto,
} from './dto/campaign.dto';

@Controller()
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Public()
  @Get('campaigns/active-flash-sale')
  getActiveFlashSale() {
    return this.campaignsService.getActiveFlashSale();
  }

  @Public()
  @Get('campaigns/:slug')
  getBySlug(@Param('slug') slug: string) {
    return this.campaignsService.getBySlug(slug);
  }

  @Roles(Role.ADMIN)
  @Get('admin/campaigns')
  findAll() {
    return this.campaignsService.findAll();
  }

  @Roles(Role.ADMIN)
  @Audit('CREATE_CAMPAIGN', 'Campaign')
  @Post('admin/campaigns')
  create(@Body() dto: CreateCampaignDto) {
    return this.campaignsService.create(dto);
  }

  @Roles(Role.ADMIN)
  @Audit('UPDATE_CAMPAIGN', 'Campaign')
  @Patch('admin/campaigns/:id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCampaignDto,
  ) {
    return this.campaignsService.update(id, dto);
  }

  @Roles(Role.ADMIN)
  @Audit('DELETE_CAMPAIGN', 'Campaign')
  @Delete('admin/campaigns/:id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.campaignsService.remove(id);
  }

  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @Post('admin/campaigns/utm-link')
  buildUtmLink(@Body() dto: BuildUtmLinkDto) {
    return this.campaignsService.buildUtmLink(dto);
  }
}

