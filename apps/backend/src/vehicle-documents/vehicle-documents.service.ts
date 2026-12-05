import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateVehicleDocumentDto,
  UpdateVehicleDocumentDto,
} from './dto/vehicle-document.dto.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const include = {
  vehicle: { select: { id: true, registrationNumber: true, make: true, model: true } },
};

@Injectable()
export class VehicleDocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Adds a computed `daysToExpiry` so the UI can colour-code urgency. */
  private withExpiry<T extends { expiryDate: Date }>(doc: T) {
    return {
      ...doc,
      daysToExpiry: Math.ceil((doc.expiryDate.getTime() - Date.now()) / DAY_MS),
    };
  }

  async findAll(vehicleId?: string) {
    const docs = await this.prisma.vehicleDocument.findMany({
      where: vehicleId ? { vehicleId } : undefined,
      include,
      orderBy: { expiryDate: 'asc' },
    });
    return docs.map((d) => this.withExpiry(d));
  }

  async create(dto: CreateVehicleDocumentDto) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: dto.vehicleId },
      select: { id: true },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    return this.withExpiry(
      await this.prisma.vehicleDocument.create({ data: dto, include }),
    );
  }

  async update(id: string, dto: UpdateVehicleDocumentDto) {
    const existing = await this.prisma.vehicleDocument.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Document not found');
    return this.withExpiry(
      await this.prisma.vehicleDocument.update({ where: { id }, data: dto, include }),
    );
  }

  async remove(id: string) {
    const existing = await this.prisma.vehicleDocument.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Document not found');
    await this.prisma.vehicleDocument.delete({ where: { id } });
    return { deleted: true };
  }
}
