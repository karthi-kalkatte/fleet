import { fromCents, toCents } from '../payroll/payroll-calculations.js';

export function calculateFuelCost(
  volumeLiters: number,
  unitPrice: number,
): string {
  const milliLiters = Math.round(volumeLiters * 1000);
  const unitPriceCents = toCents(unitPrice);
  const totalCents = Math.round((milliLiters * unitPriceCents) / 1000);
  return fromCents(totalCents);
}
