'use client';

import { useState } from 'react';
import { api, useResource } from '@/lib/api';
import { ErrorBanner, Field, Pill, Skeleton, inputClass, primaryButton, type Tone } from '@/components/ui';
import { dateTime, inr, shortDate } from '@/components/trip-ui';

export type PaymentStatus = 'FULLY_PAID' | 'PARTIALLY_PAID' | 'PAYMENT_PENDING';

export const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; tone: Tone }> = {
  FULLY_PAID: { label: 'Fully paid', tone: 'green' },
  PARTIALLY_PAID: { label: 'Partially paid', tone: 'amber' },
  PAYMENT_PENDING: { label: 'Payment pending', tone: 'red' },
};

export type Settlement = {
  freight: number;
  loading: number;
  unloading: number;
  claims: number;
  additional: number;
  payable: number;
  paid: number;
  balance: number;
  paymentStatus: PaymentStatus;
  charges: {
    id: string;
    type: string;
    amount: string | number;
    description: string | null;
    chargedOn: string;
    createdAt: string;
    createdBy: { name: string } | null;
  }[];
  payments: { id: string; amount: string | number; method: string; reference: string | null; paidAt: string }[];
};

const METHODS = [
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CASH', label: 'Cash' },
  { value: 'OTHER', label: 'Other' },
];

const CHARGE_TYPES = [
  { value: 'LOADING', label: 'Loading' },
  { value: 'UNLOADING', label: 'Unloading' },
  { value: 'HAMALI', label: 'Hamali' },
  { value: 'OTHER', label: 'Other approved expense' },
];

const todayIso = () => new Date().toISOString().slice(0, 10);

export default function TripSettlement({
  basePath,
  tripId,
  vendorId,
  canRecordPayment,
  canAddCharges = false,
  onChanged,
}: {
  basePath: 'trips' | 'vendor/trips';
  tripId: string;
  vendorId?: string | null;
  canRecordPayment: boolean;
  canAddCharges?: boolean;
  onChanged?: () => void;
}) {
  const { data, error, loading, reload } = useResource<Settlement>(`${basePath}/${tripId}/settlement`);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [formNote, setFormNote] = useState('');

  const [chargeType, setChargeType] = useState('UNLOADING');
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeDate, setChargeDate] = useState(todayIso());
  const [chargeDesc, setChargeDesc] = useState('');
  const [chargeSaving, setChargeSaving] = useState(false);
  const [chargeError, setChargeError] = useState('');
  const [chargeNote, setChargeNote] = useState('');

  if (loading && !data) return <Skeleton className="h-48 w-full" />;
  if (error) return <ErrorBanner message={error} onRetry={reload} />;
  if (!data) return null;

  const pct = data.payable > 0 ? Math.min(100, Math.round((data.paid / data.payable) * 100)) : 0;
  const settled = data.payable > 0 && data.balance <= 0;
  const status = PAYMENT_STATUS_META[data.paymentStatus] ?? PAYMENT_STATUS_META.PAYMENT_PENDING;

  async function recordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!vendorId) return;
    const value = Number(amount || data!.balance);
    if (!Number.isFinite(value) || value <= 0) {
      setFormError('Enter a payment amount.');
      return;
    }
    setSaving(true);
    setFormError('');
    setFormNote('');
    try {
      await api('billing/payments/supplier', 'POST', {
        supplierId: vendorId,
        tripId,
        amount: value,
        method,
        reference: reference.trim() || undefined,
      });
      setAmount('');
      setReference('');
      setFormNote('Payment recorded.');
      reload();
      onChanged?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not record payment.');
    } finally {
      setSaving(false);
    }
  }

  async function addCharge(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(chargeAmount);
    if (!Number.isFinite(value) || value <= 0) {
      setChargeError('Enter a charge amount greater than zero.');
      return;
    }
    setChargeSaving(true);
    setChargeError('');
    setChargeNote('');
    try {
      await api(`trips/${tripId}/charges`, 'POST', {
        type: chargeType,
        amount: value,
        description: chargeDesc.trim() || undefined,
        chargedOn: chargeDate ? new Date(chargeDate).toISOString() : undefined,
      });
      setChargeAmount('');
      setChargeDesc('');
      setChargeNote('Charge added to the trip.');
      reload();
      onChanged?.();
    } catch (err) {
      setChargeError(err instanceof Error ? err.message : 'Could not add charge.');
    } finally {
      setChargeSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Balance pending</p>
              <Pill tone={status.tone} dot>{status.label}</Pill>
            </div>
            <p className={`mt-1 text-3xl font-bold tracking-tight ${settled ? 'text-emerald-600' : 'text-slate-900'}`}>
              {settled ? 'Settled' : inr(data.balance)}
            </p>
          </div>
          <div className="text-right text-sm text-slate-500">
            <p>Total trip amount <span className="font-semibold text-slate-800">{inr(data.payable)}</span></p>
            <p>Received <span className="font-semibold text-emerald-700">{inr(data.paid)}</span></p>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-indigo-700 transition-all" style={{ width: `${pct}%` }} />
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-sm sm:grid-cols-5">
          <div className="flex justify-between sm:block"><dt className="text-slate-500">Freight</dt><dd className="font-medium tabular-nums">{inr(data.freight)}</dd></div>
          <div className="flex justify-between sm:block"><dt className="text-slate-500">Loading</dt><dd className="font-medium tabular-nums">{inr(data.loading)}</dd></div>
          <div className="flex justify-between sm:block"><dt className="text-slate-500">Unloading</dt><dd className="font-medium tabular-nums">{inr(data.unloading)}</dd></div>
          <div className="flex justify-between sm:block"><dt className="text-slate-500">Additional</dt><dd className="font-medium tabular-nums">{inr(data.additional)}</dd></div>
          <div className="flex justify-between sm:block"><dt className="text-slate-500">Approved claims</dt><dd className="font-medium tabular-nums">{inr(data.claims)}</dd></div>
        </dl>
      </div>

      {data.charges.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Additional charges</p>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {data.charges.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-slate-800">
                    {c.type.charAt(0) + c.type.slice(1).toLowerCase()}
                    {c.description ? ` · ${c.description}` : ''}
                  </p>
                  <p className="text-xs text-slate-400">
                    Charge date {shortDate(c.chargedOn)} · added {dateTime(c.createdAt)}
                    {c.createdBy ? ` by ${c.createdBy.name}` : ''}
                  </p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums text-slate-900">{inr(c.amount)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.payments.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Payments received</p>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {data.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-slate-800">{p.method.replaceAll('_', ' ').toLowerCase()}{p.reference ? ` · ${p.reference}` : ''}</p>
                  <p className="text-xs text-slate-400">{dateTime(p.paidAt)}</p>
                </div>
                <p className="font-semibold tabular-nums text-emerald-700">{inr(p.amount)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {canAddCharges && (
        <form onSubmit={addCharge} className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:grid-cols-6">
          <div className="sm:col-span-6">
            <p className="text-sm font-semibold text-slate-800">Add additional charge</p>
            <p className="text-xs text-slate-500">Adds to the trip amount and the vendor balance. Each entry is recorded in the trip ledger.</p>
          </div>
          <Field label="Type" className="sm:col-span-2">
            <select value={chargeType} onChange={(e) => setChargeType(e.target.value)} className={inputClass}>
              {CHARGE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </Field>
          <Field label="Amount (₹)" className="sm:col-span-2">
            <input type="number" min="1" step="0.01" value={chargeAmount} onChange={(e) => setChargeAmount(e.target.value)} className={inputClass} placeholder="500" />
          </Field>
          <Field label="Charge date" className="sm:col-span-2">
            <input type="date" value={chargeDate} onChange={(e) => setChargeDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Description" className="sm:col-span-5">
            <input maxLength={500} value={chargeDesc} onChange={(e) => setChargeDesc(e.target.value)} className={inputClass} placeholder="e.g. Unloading at consignee, 2 labourers" />
          </Field>
          <div className="flex items-end sm:col-span-1">
            <button type="submit" disabled={chargeSaving} className={`${primaryButton} w-full`}>{chargeSaving ? 'Adding…' : 'Add charge'}</button>
          </div>
          {chargeError && <p className="text-sm text-red-600 sm:col-span-6">{chargeError}</p>}
          {chargeNote && <p className="text-sm text-emerald-600 sm:col-span-6">{chargeNote}</p>}
        </form>
      )}

      {canRecordPayment && vendorId && !settled && (
        <form onSubmit={recordPayment} className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:grid-cols-4">
          <div className="sm:col-span-4">
            <p className="text-sm font-semibold text-slate-800">Record payment to vendor</p>
          </div>
          <Field label={`Amount (max ${inr(data.balance)})`}>
            <input type="number" min="0.01" step="0.01" max={data.balance} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(data.balance)} className={inputClass} />
          </Field>
          <Field label="Method">
            <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputClass}>
              {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </Field>
          <Field label="Reference">
            <input maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} className={inputClass} placeholder="UTR / cheque no." />
          </Field>
          <div className="flex items-end">
            <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>{saving ? 'Saving…' : 'Record payment'}</button>
          </div>
          {formError && <p className="text-sm text-red-600 sm:col-span-4">{formError}</p>}
          {formNote && <p className="text-sm text-emerald-600 sm:col-span-4">{formNote}</p>}
        </form>
      )}
    </div>
  );
}
