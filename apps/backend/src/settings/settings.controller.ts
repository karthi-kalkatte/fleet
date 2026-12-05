import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { OPS_ROLES } from '../common/roles.js';
import { UpdateOrganizationSettingsDto } from './dto/update-organization-settings.dto.js';
import { SettingsService } from './settings.service.js';

/** In-memory multer file (FileInterceptor's default storage). */
interface UploadedLogo {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

@Controller('settings/organization')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @Roles(...OPS_ROLES)
  get() {
    return this.settings.getOrganization();
  }

  @Put()
  @Roles(...OPS_ROLES)
  update(@Body() dto: UpdateOrganizationSettingsDto) {
    return this.settings.updateOrganization(dto);
  }

  @Post('logo')
  @Roles(...OPS_ROLES)
  @UseInterceptors(FileInterceptor('file'))
  uploadLogo(@UploadedFile() file: UploadedLogo | undefined) {
    return this.settings.uploadLogo(file);
  }
}
