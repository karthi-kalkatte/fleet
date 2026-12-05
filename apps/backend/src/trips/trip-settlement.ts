import { money } from '../common/numbering.js';
import type { Prisma } from '../generated/prisma/client.js';

type SettlementDb = Pick<Prisma.TransactionClient, 'trip'>;

export const settlementSelect = {
  freightCharges: true,
  loadingCharges: true,
  unloadingCharges: true,
  claims: { where: { status: 'APPROVED' }, select: { amount: true } },
  charges: {
    orderBy: { chargedOn: 'asc' },
    select: {
      id: true,
      type: true,
      amount: true,
      description: true,
      chargedOn: true,
      createdAt: true,
      createdBy: { select: { name: true } },
    },
  },
  supplierPayments: {
    orderBy: { paidAt: 'desc' },
    select: { id: true, amount: true, method: true, reference: true, paidAt: true },
  },
} satisfies Prisma.TripSelect;

type SettlementSource = Prisma.TripGetPayload<{ select: typeof settlementSelect }>;

export type PaymentStatus = 'FULLY_PAID' | 'PARTIALLY_PAID' | 'PAYMENT_PENDING';

const round2 = (n: number) => Math.round(n * 100) / 100;

export function settlementOf(trip: SettlementSource) {
  const freight = money(trip.freightCharges);
  const loading = money(trip.loadingCharges);
  const unloading = money(trip.unloadingCharges);
  const claims = round2(trip.claims.reduce((sum, c) => sum + money(c.amount), 0));
  const additional = round2(trip.charges.reduce((sum, c) => sum + money(c.amount), 0));
  const payable = round2(freight + loading + unloading + claims + additional);
  const paid = round2(trip.supplierPayments.reduce((sum, p) => sum + money(p.amount), 0));
  const balance = round2(payable - paid);

  let paymentStatus: PaymentStatus = 'PAYMENT_PENDING';
  if (payable > 0 && balance <= 0) paymentStatus = 'FULLY_PAID';
  else if (paid > 0) paymentStatus = 'PARTIALLY_PAID';

  return {
    freight,
    loading,
    unloading,
    claims,
    additional,
    payable,
    paid,
    balance,
    paymentStatus,
    charges: trip.charges,
    payments: trip.supplierPayments,
  };
}

export async function computeTripSettlement(db: SettlementDb, tripId: string) {
  const trip = await db.trip.findUnique({ where: { id: tripId }, select: settlementSelect });
  return trip ? settlementOf(trip) : null;
}
