import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { S3StorageService } from '../storage/s3-storage.service.js';
import { UpdateOrganizationSettingsDto } from './dto/update-organization-settings.dto.js';

const SINGLETON_ID = 1;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const LOGO_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3StorageService,
  ) {}

  private async getRow() {
    return this.prisma.organizationSettings.upsert({
      where: { id: SINGLETON_ID },
      create: { id: SINGLETON_ID },
      update: {},
    });
  }

  private async toResponse(row: Awaited<ReturnType<SettingsService['getRow']>>) {
    return {
      name: row.name ?? '',
      tagline: row.tagline ?? '',
      logoUrl: row.logoKey ? await this.storage.createObjectDownloadUrl(row.logoKey) : '',
      targetFuelEfficiency: row.targetFuelEfficiency.toFixed(2),
      targetMileageLabel: row.targetMileageLabel,
    };
  }

  async getOrganization() {
    return this.toResponse(await this.getRow());
  }

  async updateOrganization(dto: UpdateOrganizationSettingsDto) {
    const row = await this.prisma.organizationSettings.upsert({
      where: { id: SINGLETON_ID },
      create: {
        id: SINGLETON_ID,
        name: dto.name?.trim() || null,
        tagline: dto.tagline?.trim() || null,
        targetFuelEfficiency: dto.targetFuelEfficiency ?? 5.8,
        targetMileageLabel: dto.targetMileageLabel?.trim() || 'KM/L',
      },
      update: {
        ...(dto.name !== undefined && { name: dto.name?.trim() || null }),
        ...(dto.tagline !== undefined && { tagline: dto.tagline?.trim() || null }),
        ...(dto.targetFuelEfficiency !== undefined && {
          targetFuelEfficiency: dto.targetFuelEfficiency,
        }),
        ...(dto.targetMileageLabel !== undefined && {
          targetMileageLabel: dto.targetMileageLabel.trim() || 'KM/L',
        }),
      },
    });
    return this.toResponse(row);
  }

  async uploadLogo(file: { buffer: Buffer; mimetype: string; size: number } | undefined) {
    if (!file) throw new BadRequestException('Logo file is required');
    const ext = LOGO_TYPES[file.mimetype];
    if (!ext) throw new BadRequestException('Logo must be a JPEG, PNG or WebP image');
    if (file.size > MAX_LOGO_BYTES) throw new BadRequestException('Logo must be 2 MB or smaller');

    const key = `organization/logo-${randomUUID()}.${ext}`;
    await this.storage.putObject(key, file.buffer, file.mimetype);
    await this.prisma.organizationSettings.upsert({
      where: { id: SINGLETON_ID },
      create: { id: SINGLETON_ID, logoKey: key },
      update: { logoKey: key },
    });

    return { url: await this.storage.createObjectDownloadUrl(key) };
  }
}
