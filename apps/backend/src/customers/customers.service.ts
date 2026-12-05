import { Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceStatus } from '../generated/prisma/client.js';
import { money } from '../common/numbering.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto.js';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Outstanding = opening balance + unpaid invoice balance - unallocated payments. */
  private async outstandingByCustomer(): Promise<Map<string, number>> {
    const [invoices, unallocated] = await Promise.all([
      this.prisma.customerInvoice.groupBy({
        by: ['customerId'],
        where: { status: { not: InvoiceStatus.CANCELLED } },
        _sum: { total: true, paidAmount: true },
      }),
      this.prisma.customerPayment.groupBy({
        by: ['customerId'],
        where: { invoiceId: null },
        _sum: { amount: true },
      }),
    ]);

    const result = new Map<string, number>();
    for (const row of invoices) {
      result.set(
        row.customerId,
        money(row._sum.total) - money(row._sum.paidAmount),
      );
    }
    for (const row of unallocated) {
      result.set(
        row.customerId,
        (result.get(row.customerId) ?? 0) - money(row._sum.amount),
      );
    }
    return result;
  }

  async findAll() {
    const [customers, outstanding, bookingCounts] = await Promise.all([
      this.prisma.customer.findMany({ orderBy: { name: 'asc' } }),
      this.outstandingByCustomer(),
      this.prisma.booking.groupBy({
        by: ['customerId'],
        _count: { _all: true },
      }),
    ]);
    const counts = new Map(bookingCounts.map((b) => [b.customerId, b._count._all]));

    return customers.map((customer) => ({
      ...customer,
      bookingCount: counts.get(customer.id) ?? 0,
      outstanding: money(customer.openingBalance) + (outstanding.get(customer.id) ?? 0),
    }));
  }

  async findOne(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        bookings: { orderBy: { scheduledStart: 'desc' }, take: 20 },
        invoices: { orderBy: { issueDate: 'desc' }, take: 20 },
        payments: { orderBy: { paidAt: 'desc' }, take: 20 },
      },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    const outstanding = await this.outstandingByCustomer();
    return {
      ...customer,
      outstanding: money(customer.openingBalance) + (outstanding.get(id) ?? 0),
    };
  }

  create(dto: CreateCustomerDto) {
    return this.prisma.customer.create({ data: dto });
  }

  async update(id: string, dto: UpdateCustomerDto) {
    await this.findOne(id);
    return this.prisma.customer.update({ where: { id }, data: dto });
  }
}
