'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { rows, useResource } from '@/lib/api';
import { ErrorBanner, Skeleton } from '@/components/ui';
import { inr, shortDate } from '@/components/trip-ui';
import { STATUS_VIEW, progressOf, useAutoRefresh } from '@/components/vendor-ui';
import type { VendorTrip } from './trip-types';

type Summary = {
  totalTrips: number;
  activeTrips: number;
  completedTrips: number;
  lrPending: number;
  podPending: number;
  balanceDue: number;
};

function clientGreetingAndDate() {
  const now = new Date();
  const h = now.getHours();
  const greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const date = now.toLocaleDateString('en-US', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  return `${greet}|${date}`;
}

function ftToast(msg: string) {
  window.dispatchEvent(new CustomEvent('ft-vendor-toast', { detail: msg }));
}

export default function VendorDashboard() {
  const greetingAndDate = useSyncExternalStore(() => () => {}, clientGreetingAndDate, () => '');
  const [greeting, dateLabel] = greetingAndDate ? greetingAndDate.split('|') : ['Good morning', ''];

  const summary = useResource<Summary>('vendor/summary');
  const trips = useResource<VendorTrip[]>('vendor/trips');
  const profile = useResource<{ name: string; vendorCode: string | null }>('vendor/profile');

  useAutoRefresh(() => { summary.reload(); trips.reload(); });

  const all = rows<VendorTrip>(trips.data);
  const recent = all.slice(0, 3);
  const active = all.filter((t) => t.status === 'CREATED' || t.status === 'IN_PROGRESS');
  const firstName = (profile.data?.name ?? 'there').split(' ')[0];
  const s = summary.data;

  return (
    <div className="page active">
      <div className="page-head">
        <div>
          <div className="eyebrow">{dateLabel}</div>
          <h1>{greeting}, {firstName} 👋</h1>
          <p className="sub">Here&apos;s what&apos;s happening with your transportation today.</p>
        </div>
        <Link href="/vendor/vehicles" className="btn primary">＋ Book a vehicle</Link>
      </div>

      {(summary.error ?? trips.error) && (
        <div style={{ marginBottom: 20 }}>
          <ErrorBanner message={(summary.error ?? trips.error)!} onRetry={() => { summary.reload(); trips.reload(); }} />
        </div>
      )}

      {summary.loading && !s ? (
        <div className="grid stats">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        </div>
      ) : (
        <div className="grid stats">
          <div className="card stat">
            <div>
              <div className="stat-label">Total bookings</div>
              <div className="stat-num">{String(s?.totalTrips ?? 0).padStart(2, '0')}</div>
              <div className="stat-note">{s?.completedTrips ?? 0} completed</div>
            </div>
            <div className="stat-icon">▤</div>
          </div>
          <div className="card stat">
            <div>
              <div className="stat-label">Active shipments</div>
              <div className="stat-num">{String(s?.activeTrips ?? 0).padStart(2, '0')}</div>
              <div className="stat-note" style={{ color: 'var(--blue)' }}>In progress or scheduled</div>
            </div>
            <div className="stat-icon" style={{ fontSize: 20 }}>🚚</div>
          </div>
          <div className="card stat">
            <div>
              <div className="stat-label">Pending actions</div>
              <div className="stat-num">{String((s?.lrPending ?? 0) + (s?.podPending ?? 0)).padStart(2, '0')}</div>
              <div className="stat-note" style={{ color: 'var(--amber)' }}>
                {s?.lrPending ?? 0} LR · {s?.podPending ?? 0} POD
              </div>
            </div>
            <div className="stat-icon" style={{ background: '#fff5df', color: '#b7791f' }}>◷</div>
          </div>
          <div className="card stat">
            <div>
              <div className="stat-label">Balance due to you</div>
              <div className="stat-num">{inr(s?.balanceDue ?? 0)}</div>
              <div className="stat-note" style={{ color: 'var(--muted)' }}>Freight receivable</div>
            </div>
            <div className="stat-icon" style={{ background: '#e9f7f1', color: '#15966c' }}>₹</div>
          </div>
        </div>
      )}

      <div className="grid dash-grid">
        <div className="card">
          <div className="card-head">
            <h3>Recent bookings</h3>
            <Link href="/vendor/trips" className="btn small soft">View all →</Link>
          </div>
          <div className="card-body" style={{ paddingTop: 5 }}>
            {trips.loading && !trips.data ? (
              <Skeleton className="h-32 w-full" />
            ) : recent.length === 0 ? (
              <div className="empty" style={{ padding: '24px 0' }}>No bookings yet.</div>
            ) : (
              recent.map((t) => {
                const st = STATUS_VIEW[t.status] ?? { label: t.status, cls: 'gray' };
                return (
                  <div key={t.id} className="booking-row">
                    <div>
                      <div className="booking-id">{t.lrNumber ?? t.tripNumber}</div>
                      <div className="muted">{shortDate(t.scheduledDate)}</div>
                    </div>
                    <div>
                      <div className="route">{t.startLocation} <span className="muted">→</span> {t.endLocation}</div>
                      <div className="muted">{t.vehicle.registrationNumber}</div>
                    </div>
                    <div>
                      <b>{inr(t.payable)}</b>
                      <div className="muted">Freight total</div>
                    </div>
                    <div>
                      <span className={`status ${st.cls}`}>{st.label}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h3>Quick actions</h3></div>
          <div className="card-body">
            <div className="quick-grid">
              <Link href="/vendor/vehicles" className="quick">
                <div className="qico">🚛</div>
                <b>Find vehicles</b>
                <small>Explore available fleet</small>
              </Link>
              <button
                type="button"
                className="quick"
                onClick={() => ftToast('Contact your DelMoc operations team to request a vehicle')}
              >
                <div className="qico">＋</div>
                <b>Request a vehicle</b>
                <small>Tell us what you need</small>
              </button>
              <Link href="/vendor/tracking" className="quick">
                <div className="qico">⌖</div>
                <b>Track shipment</b>
                <small>Follow active trips</small>
              </Link>
              <Link href="/vendor/payments" className="quick">
                <div className="qico">₹</div>
                <b>View invoices</b>
                <small>Payments and dues</small>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {active.length > 0 && (
        <div className="card" style={{ marginTop: 18 }}>
          <div className="card-head">
            <h3>Active shipments</h3>
            <Link href="/vendor/tracking" className="btn small secondary">Open tracking</Link>
          </div>
          <div className="card-body">
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {active.slice(0, 4).map((t) => {
                const st = STATUS_VIEW[t.status] ?? { label: t.status, cls: 'gray' };
                const prog = progressOf(t);
                return (
                  <div key={t.id} className="trip-summary" style={{ margin: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <b>{t.lrNumber ?? t.tripNumber}</b>
                      <span className={`status ${st.cls}`}>{st.label}</span>
                    </div>
                    <div style={{ fontSize: 17, fontWeight: 750, margin: '12px 0 3px' }}>
                      {t.startLocation} → {t.endLocation}
                    </div>
                    <div className="muted">
                      {t.vehicle.registrationNumber} · Driver: {t.driver.user.name}
                    </div>
                    <div className="bar" style={{ margin: '15px 0 7px' }}>
                      <span style={{ width: `${prog}%` }} />
                    </div>
                    <div className="muted">{prog}% journey completed</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
