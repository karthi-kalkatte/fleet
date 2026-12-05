import { Injectable, NotFoundException } from '@nestjs/common';
import { ConflictException } from '@nestjs/common';
import { InvoiceStatus, UserRole, UserStatus } from '../generated/prisma/client.js';
import { money } from '../common/numbering.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateSupplierDto, UpdateSupplierDto } from './dto/supplier.dto.js';
import { CreateSupplierPortalUserDto } from './dto/supplier-portal-user.dto.js';

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Payable = opening balance + unpaid bill balance - unallocated payments. */
  private async payableBySupplier(): Promise<Map<string, number>> {
    const [bills, unallocated] = await Promise.all([
      this.prisma.supplierBill.groupBy({
        by: ['supplierId'],
        where: { status: { not: InvoiceStatus.CANCELLED } },
        _sum: { total: true, paidAmount: true },
      }),
      this.prisma.supplierPayment.groupBy({
        by: ['supplierId'],
        where: { billId: null },
        _sum: { amount: true },
      }),
    ]);

    const result = new Map<string, number>();
    for (const row of bills) {
      result.set(row.supplierId, money(row._sum.total) - money(row._sum.paidAmount));
    }
    for (const row of unallocated) {
      result.set(
        row.supplierId,
        (result.get(row.supplierId) ?? 0) - money(row._sum.amount),
      );
    }
    return result;
  }

  async findAll() {
    const [suppliers, payable] = await Promise.all([
      this.prisma.supplier.findMany({ orderBy: { name: 'asc' } }),
      this.payableBySupplier(),
    ]);
    return suppliers.map((supplier) => ({
      ...supplier,
      payable: money(supplier.openingBalance) + (payable.get(supplier.id) ?? 0),
    }));
  }

  async findOne(id: string) {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
      include: {
        bills: { orderBy: { billDate: 'desc' }, take: 20 },
        payments: { orderBy: { paidAt: 'desc' }, take: 20 },
      },
    });
    if (!supplier) throw new NotFoundException('Supplier not found');
    const payable = await this.payableBySupplier();
    return {
      ...supplier,
      payable: money(supplier.openingBalance) + (payable.get(id) ?? 0),
    };
  }

  create(dto: CreateSupplierDto) {
    return this.prisma.supplier.create({ data: dto });
  }

  async update(id: string, dto: UpdateSupplierDto) {
    await this.findOne(id);
    return this.prisma.supplier.update({ where: { id }, data: dto });
  }

  async createPortalUser(id: string, dto: CreateSupplierPortalUserDto) {
    const supplier = await this.findOne(id);
    if (supplier.linkedUserId) {
      throw new ConflictException('This vendor already has a portal login');
    }

    const existing = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
    if (existing) {
      throw new ConflictException('This mobile number is already registered');
    }

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: dto.name,
          phone: dto.phone,
          role: UserRole.VENDOR,
          status: UserStatus.ACTIVE,
        },
        select: { id: true, name: true, phone: true, role: true },
      });
      await tx.supplier.update({ where: { id }, data: { linkedUserId: user.id } });
      return user;
    });
  }
}
