import { settlementOf } from './trip-settlement.js';

describe('settlementOf', () => {
  it('adds freight, charges, approved claims and additional charges, then subtracts payments', () => {
    const result = settlementOf({
      freightCharges: '20000.00',
      loadingCharges: '500.50',
      unloadingCharges: null,
      claims: [{ amount: '1500.00' }, { amount: '250.25' }],
      charges: [{ id: 'c1', type: 'UNLOADING', amount: '500.00', description: null, chargedOn: new Date(), createdAt: new Date(), createdBy: { name: 'Admin' } }],
      supplierPayments: [
        { id: 'p1', amount: '10000.00', method: 'UPI', reference: null, paidAt: new Date() },
      ],
    } as never);

    expect(result.additional).toBe(500);
    expect(result.payable).toBe(22750.75);
    expect(result.paid).toBe(10000);
    expect(result.balance).toBe(12750.75);
    expect(result.paymentStatus).toBe('PARTIALLY_PAID');
  });

  it('reports a zero balance and fully paid status when settled', () => {
    const result = settlementOf({
      freightCharges: '1000',
      loadingCharges: null,
      unloadingCharges: null,
      claims: [],
      charges: [],
      supplierPayments: [{ id: 'p1', amount: '1000', method: 'CASH', reference: null, paidAt: new Date() }],
    } as never);

    expect(result.balance).toBe(0);
    expect(result.paymentStatus).toBe('FULLY_PAID');
  });

  it('reports payment pending when nothing has been paid', () => {
    const result = settlementOf({
      freightCharges: '1000',
      loadingCharges: null,
      unloadingCharges: null,
      claims: [],
      charges: [],
      supplierPayments: [],
    } as never);

    expect(result.paymentStatus).toBe('PAYMENT_PENDING');
  });
});
