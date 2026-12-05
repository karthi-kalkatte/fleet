import {
  CompensationBasis,
  DailyWageMethod,
} from '../generated/prisma/client.js';
import { calculateBaseAmountCents } from './payroll-calculations.js';

describe('calculateBaseAmountCents', () => {
  it('pays half-day attendance at half the daily rate', () => {
    expect(
      calculateBaseAmountCents({
        basis: CompensationBasis.DAILY,
        dailyWageMethod: DailyWageMethod.ATTENDANCE,
        amount: '1000.00',
        fullDays: 2,
        halfDays: 1,
        completedTrips: 8,
      }),
    ).toBe(250000);
  });

  it('uses completed trips for per-trip daily wages', () => {
    expect(
      calculateBaseAmountCents({
        basis: CompensationBasis.DAILY,
        dailyWageMethod: DailyWageMethod.PER_COMPLETED_TRIP,
        amount: '250.50',
        fullDays: 10,
        halfDays: 0,
        completedTrips: 3,
      }),
    ).toBe(75150);
  });

  it('allocates yearly compensation evenly across a monthly payroll period', () => {
    expect(
      calculateBaseAmountCents({
        basis: CompensationBasis.YEARLY,
        dailyWageMethod: null,
        amount: '120000.00',
        fullDays: 0,
        halfDays: 0,
        completedTrips: 0,
      }),
    ).toBe(1000000);
  });
});
