import { BadRequestException, ConflictException } from '@nestjs/common';
import { PaymentMethod, UserRole } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PayrollService } from './payroll.service.js';

describe('PayrollService payments', () => {
  const user = { id: 'finance-user-id', role: UserRole.ACCOUNTANT };
  const dto = {
    amount: 40,
    method: PaymentMethod.UPI,
    reference: 'UPI-0001',
    idempotencyKey: 'payroll-entry-1-payment-1',
  };

  function createService({
    priorPayment = null,
    paid = '50.00',
  }: {
    priorPayment?: Record<string, unknown> | null;
    paid?: string;
  } = {}) {
    const tx = {
      driverPayment: {
        findUnique: jest.fn().mockResolvedValue(priorPayment),
        create: jest.fn().mockResolvedValue({ id: 'payment-id', ...dto }),
      },
      payrollEntry: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'entry-id',
          netAmount: '100.00',
          payrollPeriod: { status: 'LOCKED' },
          compensation: { currency: 'INR' },
          payments: [{ amount: paid }],
        }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const transaction = jest.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    );
    const prisma = {
      $transaction: transaction,
    } as unknown as PrismaService;
    return {
      service: new PayrollService(prisma),
      tx,
    };
  }

  it('rejects a payment greater than the remaining payroll balance', async () => {
    const { service, tx } = createService();

    await expect(
      service.createPayment('entry-id', { ...dto, amount: 50.01 }, user),
    ).rejects.toThrow(BadRequestException);
    expect(tx.driverPayment.create).not.toHaveBeenCalled();
  });

  it('returns the original payment for an identical idempotent retry', async () => {
    const prior = {
      id: 'existing-payment',
      payrollEntryId: 'entry-id',
      amount: '40.00',
      method: PaymentMethod.UPI,
      reference: dto.reference,
    };
    const { service, tx } = createService({ priorPayment: prior });

    await expect(service.createPayment('entry-id', dto, user)).resolves.toBe(
      prior,
    );
    expect(tx.payrollEntry.findUnique).not.toHaveBeenCalled();
    expect(tx.driverPayment.create).not.toHaveBeenCalled();
  });

  it('rejects reuse of an idempotency key for a different payment', async () => {
    const prior = {
      id: 'existing-payment',
      payrollEntryId: 'another-entry',
      amount: '40.00',
      method: PaymentMethod.UPI,
      reference: dto.reference,
    };
    const { service, tx } = createService({ priorPayment: prior });

    await expect(service.createPayment('entry-id', dto, user)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.driverPayment.create).not.toHaveBeenCalled();
  });
});
