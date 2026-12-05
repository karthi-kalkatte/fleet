import { calculateFuelCost } from './fuel-calculations.js';

describe('calculateFuelCost', () => {
  it('calculates the stored purchase amount to two decimal places', () => {
    expect(calculateFuelCost(12.345, 101.25)).toBe('1249.93');
  });
});
