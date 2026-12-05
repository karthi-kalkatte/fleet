'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { rows, useResource } from '@/lib/api';
import { ErrorBanner, Skeleton } from '@/components/ui';
import { inr, shortDate } from '@/components/trip-ui';
import { PAYMENT_VIEW, useAutoRefresh } from '@/components/vendor-ui';
import type { PaymentStatus } from '@/components/trip-settlement';

type PaymentRow = {
  id: string;
  tripNumber: string;
  lrNumber: string | null;
  status: string;
  startLocation: string;
  endLocation: string;
  scheduledDate: string | null;
  createdAt: string;
  vehicle: { registrationNumber: string };
  payable: number;
  paid: number;
  balance: number;
  additional: number;
  paymentStatus: PaymentStatus;
};

type Payments = { totals: { payable: number; paid: number; balance: number }; trips: PaymentRow[] };
type Profile = { creditDays: number };

const FILTERS = [
  { value: 'ALL', label: 'All trips' },
  { value: 'OUTSTANDING', label: 'Outstanding' },
  { value: 'PAID', label: 'Fully paid' },
] as const;

function dueBy(date: string | null, creditDays: number) {
  if (!date) return '—';
  const d = new Date(date);
  d.setDate(d.getDate() + creditDays);
  return shortDate(d.toISOString());
}

export default function VendorPaymentsPage() {
  const payments = useResource<Payments>('vendor/payments');
  const profile = useResource<Profile>('vendor/profile');
  useAutoRefresh(payments.reload);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['value']>('ALL');

  const list = useMemo(() => {
    const all = rows<PaymentRow>(payments.data?.trips ?? []);
    if (filter === 'OUTSTANDING') return all.filter((t) => t.balance > 0);
    if (filter === 'PAID') return all.filter((t) => t.balance <= 0 && t.payable > 0);
    return all;
  }, [payments.data, filter]);

  const totals = payments.data?.totals ?? { payable: 0, paid: 0, balance: 0 };
  const openCount = payments.data?.trips.filter((t) => t.balance > 0).length ?? 0;
  const paidCount = payments.data?.trips.filter((t) => t.balance <= 0 && t.payable > 0).length ?? 0;
  const paidPct = totals.payable > 0 ? Math.min(100, Math.round((totals.paid / totals.payable) * 100)) : 0;
  const creditDays = profile.data?.creditDays ?? 30;

  return (
    <div className="page active">
      <div className="page-head">
        <div>
          <div className="eyebrow">Accounts &amp; finance</div>
          <h1>Invoices &amp; payments</h1>
          <p className="sub">View freight statements, payment status and transaction history.</p>
        </div>
        <button
          type="button"
          className="btn secondary"
          onClick={() => window.dispatchEvent(new CustomEvent('ft-vendor-toast', { detail: 'Statement export available in a connected production system' }))}
        >
          ↓ Download statement
        </button>
      </div>

      {payments.error && <div style={{ marginBottom: 20 }}><ErrorBanner message={payments.error} onRetry={payments.reload} /></div>}

      {payments.loading && !payments.data ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : (
        <>
          <div className="grid stats">
            <div className="card stat">
              <div>
                <div className="stat-label">Total invoiced</div>
                <div className="stat-num">{inr(totals.payable)}</div>
                <div className="stat-note" style={{ color: 'var(--muted)' }}>Freight, charges &amp; claims</div>
              </div>
              <div className="stat-icon">▧</div>
            </div>
            <div className="card stat">
              <div>
                <div className="stat-label">Paid</div>
                <div className="stat-num">{inr(totals.paid)}</div>
                <div className="stat-note">{paidPct}% settled</div>
              </div>
              <div className="stat-icon" style={{ background: '#e8f7f1', color: '#14966b' }}>✓</div>
            </div>
            <div className="card stat">
              <div>
                <div className="stat-label">Outstanding</div>
                <div className="stat-num">{inr(totals.balance)}</div>
                <div className="stat-note" style={{ color: 'var(--amber)' }}>{openCount} trips with balance</div>
              </div>
              <div className="stat-icon" style={{ background: '#fff5df', color: '#b7791f' }}>◷</div>
            </div>
            <div className="card stat">
              <div>
                <div className="stat-label">Fully paid trips</div>
                <div className="stat-num">{String(paidCount).padStart(2, '0')}</div>
                <div className="stat-note" style={{ color: 'var(--muted)' }}>Of {payments.data?.trips.length ?? 0} trips</div>
              </div>
              <div className="stat-icon">✔</div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <h3>Invoice register</h3>
              <div style={{ display: 'flex', gap: 7 }}>
                {FILTERS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    className={`filter-chip ${filter === f.value ? 'active' : ''}`}
                    onClick={() => setFilter(f.value)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="table-wrap">
              {list.length === 0 ? (
                <div className="empty">No trips match this filter.</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>LR / Trip</th>
                      <th>Route</th>
                      <th>Trip date</th>
                      <th>Due by</th>
                      <th>Total</th>
                      <th>Received</th>
                      <th>Balance</th>
                      <th>Status</th>
                      <th>Statement</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((t) => {
                      const pay = PAYMENT_VIEW[t.paymentStatus] ?? { label: t.paymentStatus, cls: 'gray' };
                      return (
                        <tr key={t.id}>
                          <td>
                            <span className="table-title">{t.lrNumber ?? t.tripNumber}</span>
                            <div className="muted">{t.vehicle.registrationNumber}</div>
                          </td>
                          <td>
                            <div className="route-line">
                              {t.startLocation} <span className="arrow">→</span> {t.endLocation}
                            </div>
                          </td>
                          <td>{shortDate(t.scheduledDate ?? t.createdAt)}</td>
                          <td>{dueBy(t.scheduledDate, creditDays)}</td>
                          <td>
                            <b>{inr(t.payable)}</b>
                            {t.additional > 0 && <div className="muted">incl. {inr(t.additional)} charges</div>}
                          </td>
                          <td style={{ color: '#14966b', fontWeight: 700 }}>{inr(t.paid)}</td>
                          <td style={{ fontWeight: 700, color: t.balance > 0 ? '#b7791f' : '#14966b' }}>
                            {t.balance > 0 ? inr(t.balance) : 'Settled'}
                          </td>
                          <td><span className={`status ${pay.cls}`}>{pay.label}</span></td>
                          <td>
                            <Link href={`/vendor/trips/${t.id}`} className="btn small secondary">View PDF</Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <p className="footer-note">
            Due-by dates use your {creditDays}-day credit terms from the trip date.
            Payment actions require a connected payment gateway.
          </p>
        </>
      )}
    </div>
  );
}
