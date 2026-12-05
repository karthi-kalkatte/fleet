import {
  CompensationBasis,
  DailyWageMethod,
} from '../generated/prisma/client.js';

export function toCents(value: string | number): number {
  const [whole, fraction = ''] = String(value).split('.');
  const cents = `${fraction}00`.slice(0, 2);
  return Number(whole) * 100 + Number(cents);
}

export function fromCents(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = Math.abs(cents % 100)
    .toString()
    .padStart(2, '0');
  return `${whole}.${fraction}`;
}

export function calculateBaseAmountCents({
  basis,
  dailyWageMethod,
  amount,
  fullDays,
  halfDays,
  completedTrips,
}: {
  basis: CompensationBasis;
  dailyWageMethod: DailyWageMethod | null;
  amount: string | number;
  fullDays: number;
  halfDays: number;
  completedTrips: number;
}): number {
  const amountCents = toCents(amount);

  if (basis === CompensationBasis.MONTHLY) return amountCents;
  if (basis === CompensationBasis.YEARLY) return Math.round(amountCents / 12);

  switch (dailyWageMethod) {
    case DailyWageMethod.ATTENDANCE:
      return Math.round(amountCents * (fullDays + halfDays / 2));
    case DailyWageMethod.PER_COMPLETED_TRIP:
      return amountCents * completedTrips;
    case DailyWageMethod.PER_WORKING_DAY:
      return amountCents * (fullDays + halfDays);
    default:
      throw new Error('Daily compensation requires a daily wage method');
  }
}
