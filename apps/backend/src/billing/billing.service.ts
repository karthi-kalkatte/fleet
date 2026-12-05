import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, InvoiceStatus } from '../generated/prisma/client.js';
import type { AuthUser } from '../common/roles.js';
import { createWithNumber, money } from '../common/numbering.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { computeTripSettlement } from '../trips/trip-settlement.js';
import {
  BillingQueryDto,
  CreateBillDto,
  CreateCustomerPaymentDto,
  CreateInvoiceDto,
  CreateSupplierPaymentDto,
} from './dto/billing.dto.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function statusFor(total: number, paid: number): InvoiceStatus {
  if (paid <= 0) return InvoiceStatus.UNPAID;
  return paid + 0.004 >= total ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;
}

function taxes(subtotal: number, taxPercent = 0) {
  const taxAmount = money((subtotal * taxPercent) / 100);
  return { taxAmount, total: money(subtotal + taxAmount) };
}

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  /* ---------------- Customer invoices ---------------- */

  listInvoices(query: BillingQueryDto) {
    return this.prisma.customerInvoice.findMany({
      where: {
        ...(query.status && { status: query.status }),
        ...(query.partyId && { customerId: query.partyId }),
      },
      include: {
        customer: { select: { id: true, name: true } },
        booking: { select: { id: true, bookingNumber: true } },
      },
      orderBy: { issueDate: 'desc' },
      take: 500,
    });
  }

  async createInvoice(dto: CreateInvoiceDto, user: AuthUser) {
    const booking = dto.bookingId
      ? await this.prisma.booking.findUnique({ where: { id: dto.bookingId } })
      : null;
    if (dto.bookingId && !booking) throw new NotFoundException('Booking not found');
    if (booking?.status === BookingStatus.CANCELLED) {
      throw new ConflictException('Cannot invoice a cancelled booking');
    }
    if (booking) {
      const existing = await this.prisma.customerInvoice.findFirst({
        where: { bookingId: booking.id, status: { not: InvoiceStatus.CANCELLED } },
        select: { invoiceNumber: true },
      });
      if (existing) {
        throw new ConflictException(`Booking is already invoiced (${existing.invoiceNumber})`);
      }
    }

    const customerId = booking?.customerId ?? dto.customerId;
    if (!customerId) throw new BadRequestException('customerId or bookingId is required');
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) throw new NotFoundException('Customer not found');

    const subtotal = dto.subtotal ?? (booking ? money(booking.freightAmount) : 0);
    if (subtotal <= 0) throw new BadRequestException('Invoice amount must be greater than zero');

    const taxPercent = dto.taxPercent ?? 0;
    const { taxAmount, total } = taxes(subtotal, taxPercent);
    const issueDate = new Date();
    const dueDate = dto.dueDate ?? new Date(issueDate.getTime() + customer.creditDays * DAY_MS);

    return createWithNumber(
      'INV',
      async (like) =>
        (
          await this.prisma.customerInvoice.findFirst({
            where: { invoiceNumber: { startsWith: like } },
            orderBy: { invoiceNumber: 'desc' },
            select: { invoiceNumber: true },
          })
        )?.invoiceNumber ?? null,
      (invoiceNumber) =>
        this.prisma.$transaction(async (tx) => {
          const invoice = await tx.customerInvoice.create({
            data: {
              invoiceNumber,
              customerId,
              bookingId: booking?.id,
              createdById: user.id,
              issueDate,
              dueDate,
              subtotal,
              taxPercent,
              taxAmount,
              total,
              notes: dto.notes,
            },
          });
          if (booking) {
            await tx.booking.update({
              where: { id: booking.id },
              data: { status: BookingStatus.INVOICED },
            });
          }
          return invoice;
        }),
    );
  }

  async cancelInvoice(id: string) {
    const invoice = await this.prisma.customerInvoice.findUnique({ where: { id } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === InvoiceStatus.CANCELLED) return invoice;
    if (money(invoice.paidAmount) > 0) {
      throw new ConflictException('Invoices with payments cannot be cancelled');
    }
    return this.prisma.customerInvoice.update({
      where: { id },
      data: { status: InvoiceStatus.CANCELLED },
    });
  }

  /* ---------------- Supplier bills ---------------- */

  listBills(query: BillingQueryDto) {
    return this.prisma.supplierBill.findMany({
      where: {
        ...(query.status && { status: query.status }),
        ...(query.partyId && { supplierId: query.partyId }),
      },
      include: { supplier: { select: { id: true, name: true } } },
      orderBy: { billDate: 'desc' },
      take: 500,
    });
  }

  async createBill(dto: CreateBillDto, user: AuthUser) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id: dto.supplierId } });
    if (!supplier) throw new NotFoundException('Supplier not found');
    const taxPercent = dto.taxPercent ?? 0;
    const { taxAmount, total } = taxes(dto.subtotal, taxPercent);

    try {
      return await this.prisma.supplierBill.create({
        data: {
          supplierId: dto.supplierId,
          billNumber: dto.billNumber.trim(),
          createdById: user.id,
          billDate: dto.billDate ?? new Date(),
          dueDate: dto.dueDate,
          subtotal: dto.subtotal,
          taxPercent,
          taxAmount,
          total,
          description: dto.description,
        },
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException('This supplier already has a bill with that number');
      }
      throw error;
    }
  }

  async cancelBill(id: string) {
    const bill = await this.prisma.supplierBill.findUnique({ where: { id } });
    if (!bill) throw new NotFoundException('Bill not found');
    if (bill.status === InvoiceStatus.CANCELLED) return bill;
    if (money(bill.paidAmount) > 0) {
      throw new ConflictException('Bills with payments cannot be cancelled');
    }
    return this.prisma.supplierBill.update({
      where: { id },
      data: { status: InvoiceStatus.CANCELLED },
    });
  }

  /* ---------------- Payments ---------------- */

  listCustomerPayments() {
    return this.prisma.customerPayment.findMany({
      include: {
        customer: { select: { id: true, name: true } },
        invoice: { select: { id: true, invoiceNumber: true } },
      },
      orderBy: { paidAt: 'desc' },
      take: 500,
    });
  }

  listSupplierPayments() {
    return this.prisma.supplierPayment.findMany({
      include: {
        supplier: { select: { id: true, name: true } },
        bill: { select: { id: true, billNumber: true } },
      },
      orderBy: { paidAt: 'desc' },
      take: 500,
    });
  }

  recordCustomerPayment(dto: CreateCustomerPaymentDto, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.invoiceId) {
        const invoice = await tx.customerInvoice.findUnique({ where: { id: dto.invoiceId } });
        if (!invoice || invoice.customerId !== dto.customerId) {
          throw new NotFoundException('Invoice not found for this customer');
        }
        if (invoice.status === InvoiceStatus.CANCELLED) {
          throw new ConflictException('Invoice is cancelled');
        }
        const balance = money(invoice.total) - money(invoice.paidAmount);
        if (dto.amount > balance + 0.004) {
          throw new BadRequestException(`Payment exceeds the invoice balance (${balance.toFixed(2)})`);
        }
        const paid = money(money(invoice.paidAmount) + dto.amount);
        await tx.customerInvoice.update({
          where: { id: invoice.id },
          data: { paidAmount: paid, status: statusFor(money(invoice.total), paid) },
        });
      } else {
        const exists = await tx.customer.findUnique({
          where: { id: dto.customerId },
          select: { id: true },
        });
        if (!exists) throw new NotFoundException('Customer not found');
      }

      return tx.customerPayment.create({
        data: { ...dto, paidAt: dto.paidAt ?? new Date(), createdById: user.id },
      });
    });
  }

  recordSupplierPayment(dto: CreateSupplierPaymentDto, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.billId) {
        const bill = await tx.supplierBill.findUnique({ where: { id: dto.billId } });
        if (!bill || bill.supplierId !== dto.supplierId) {
          throw new NotFoundException('Bill not found for this supplier');
        }
        if (bill.status === InvoiceStatus.CANCELLED) {
          throw new ConflictException('Bill is cancelled');
        }
        const balance = money(bill.total) - money(bill.paidAmount);
        if (dto.amount > balance + 0.004) {
          throw new BadRequestException(`Payment exceeds the bill balance (${balance.toFixed(2)})`);
        }
        const paid = money(money(bill.paidAmount) + dto.amount);
        await tx.supplierBill.update({
          where: { id: bill.id },
          data: { paidAmount: paid, status: statusFor(money(bill.total), paid) },
        });
      } else {
        const exists = await tx.supplier.findUnique({
          where: { id: dto.supplierId },
          select: { id: true },
        });
        if (!exists) throw new NotFoundException('Supplier not found');
      }

      if (dto.tripId) {
        const trip = await tx.trip.findUnique({
          where: { id: dto.tripId },
          select: { vendorId: true },
        });
        if (!trip || trip.vendorId !== dto.supplierId) {
          throw new NotFoundException('Trip not found for this vendor');
        }
        const settlement = await computeTripSettlement(tx, dto.tripId);
        if (settlement && dto.amount > settlement.balance + 0.004) {
          throw new BadRequestException(
            `Payment exceeds the trip balance (${settlement.balance.toFixed(2)})`,
          );
        }
      }

      const payment = await tx.supplierPayment.create({
        data: { ...dto, paidAt: dto.paidAt ?? new Date(), createdById: user.id },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: 'VENDOR_PAYMENT_RECORDED',
          entityType: 'SupplierPayment',
          entityId: payment.id,
          metadata: { supplierId: dto.supplierId, tripId: dto.tripId ?? null, amount: dto.amount, method: dto.method },
        },
      });
      return payment;
    });
  }

  /* ---------------- Summary ---------------- */

  async summary() {
    const now = Date.now();
    const open = { status: { in: [InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID] } };
    const [invoices, bills, since] = await Promise.all([
      this.prisma.customerInvoice.findMany({
        where: open,
        select: { total: true, paidAmount: true, dueDate: true },
      }),
      this.prisma.supplierBill.findMany({
        where: open,
        select: { total: true, paidAmount: true, dueDate: true },
      }),
      Promise.resolve(new Date(now - 180 * DAY_MS)),
    ]);

    const buckets = [
      { label: 'Not due', min: -Infinity, max: 0, amount: 0 },
      { label: '1–30 days', min: 1, max: 30, amount: 0 },
      { label: '31–60 days', min: 31, max: 60, amount: 0 },
      { label: '61–90 days', min: 61, max: 90, amount: 0 },
      { label: '90+ days', min: 91, max: Infinity, amount: 0 },
    ];

    let receivable = 0;
    let overdue = 0;
    for (const invoice of invoices) {
      const balance = money(invoice.total) - money(invoice.paidAmount);
      const daysLate = Math.floor((now - invoice.dueDate.getTime()) / DAY_MS);
      receivable += balance;
      if (daysLate > 0) overdue += balance;
      const bucket = buckets.find((b) => daysLate >= b.min && daysLate <= b.max);
      if (bucket) bucket.amount += balance;
    }
    const payable = bills.reduce(
      (sum, bill) => sum + money(bill.total) - money(bill.paidAmount),
      0,
    );

    const [billed, collected] = await Promise.all([
      this.prisma.customerInvoice.findMany({
        where: { issueDate: { gte: since }, status: { not: InvoiceStatus.CANCELLED } },
        select: { issueDate: true, total: true },
      }),
      this.prisma.customerPayment.findMany({
        where: { paidAt: { gte: since } },
        select: { paidAt: true, amount: true },
      }),
    ]);

    const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - (5 - i));
      return {
        key: monthKey(d),
        label: d.toLocaleString('en-IN', { month: 'short' }),
        billed: 0,
        collected: 0,
      };
    });
    for (const row of billed) {
      const m = months.find((x) => x.key === monthKey(row.issueDate));
      if (m) m.billed += money(row.total);
    }
    for (const row of collected) {
      const m = months.find((x) => x.key === monthKey(row.paidAt));
      if (m) m.collected += money(row.amount);
    }

    return {
      receivable: money(receivable),
      overdue: money(overdue),
      payable: money(payable),
      aging: buckets.map(({ label, amount }) => ({ label, amount: money(amount) })),
      months: months.map(({ label, billed: b, collected: c }) => ({
        label,
        billed: money(b),
        collected: money(c),
      })),
    };
  }
}
