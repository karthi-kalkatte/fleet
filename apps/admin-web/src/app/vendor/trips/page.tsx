'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { rows, useResource } from '@/lib/api';
import { ErrorBanner, Skeleton } from '@/components/ui';
import { inr, shortDate } from '@/components/trip-ui';
import { PAYMENT_VIEW, POD_VIEW, STATUS_VIEW, useAutoRefresh } from '@/components/vendor-ui';
import type { VendorTrip } from '../trip-types';

type Tab = 'all' | 'lr' | 'CREATED' | 'IN_PROGRESS' | 'completed' | 'pod';

const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All bookings' },
  { value: 'lr', label: 'Awaiting LR' },
  { value: 'CREATED', label: 'Scheduled' },
  { value: 'IN_PROGRESS', label: 'In transit' },
  { value: 'pod', label: 'POD pending' },
  { value: 'completed', label: 'Completed' },
];

const isOpen = (t: VendorTrip) => t.status !== 'APPROVED' && t.status !== 'CANCELLED';

const TAB_TEST: Record<Tab, (t: VendorTrip) => boolean> = {
  all: () => true,
  lr: (t) => isOpen(t) && (!t.lrNumber || !t.lrDetails),
  CREATED: (t) => t.status === 'CREATED',
  IN_PROGRESS: (t) => t.status === 'IN_PROGRESS',
  pod: (t) => isOpen(t) && t.status !== 'CREATED' && t.podStatus === 'PENDING',
  completed: (t) => t.status === 'COMPLETED' || t.status === 'APPROVED',
};

const DATE_PRESETS = [
  { value: 'ALL', label: 'Any date' },
  { value: 'TODAY', label: 'Today' },
  { value: 'WEEK', label: 'This week' },
  { value: 'MONTH', label: 'This month' },
  { value: 'CUSTOM', label: 'Custom range' },
];

const iso = (d: Date) => d.toISOString().slice(0, 10);

function dateRange(preset: string, from: string, to: string): { from: string; to: string } | null {
  const now = new Date();
  if (preset === 'TODAY') return { from: iso(now), to: iso(now) };
  if (preset === 'WEEK') {
    const start = new Date(now);
    start.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    return { from: iso(start), to: iso(now) };
  }
  if (preset === 'MONTH') return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now) };
  if (preset === 'CUSTOM') return { from, to };
  return null;
}

function BookingsContent() {
  const params = useSearchParams();
  const router = useRouter();
  const initialTab: Tab = params.get('attention') === 'pod' ? 'pod' : params.get('attention') === 'lr' ? 'lr' : 'all';
  const [tab, setTab] = useState<Tab>(initialTab);
  const [search, setSearch] = useState('');
  const [datePreset, setDatePreset] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [lrNo, setLrNo] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [podFilter, setPodFilter] = useState('');
  const [vehicleType, setVehicleType] = useState('');

  const { data, error, loading, reload } = useResource<VendorTrip[]>('vendor/trips');
  useAutoRefresh(reload);
  const all = rows<VendorTrip>(data);

  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.value, all.filter(TAB_TEST[t.value]).length])), [all]);

  const trips = useMemo(() => {
    let list = all.filter(TAB_TEST[tab]);
    if (vehicleType) list = list.filter((t) => t.vehicleType === vehicleType);
    if (paymentFilter) list = list.filter((t) => t.paymentStatus === paymentFilter);
    if (podFilter) list = list.filter((t) => t.podStatus === podFilter);
    if (vehicleNo.trim()) {
      const q = vehicleNo.trim().toLowerCase();
      list = list.filter((t) => t.vehicle.registrationNumber.toLowerCase().includes(q));
    }
    if (lrNo.trim()) {
      const q = lrNo.trim().toLowerCase();
      list = list.filter((t) => (t.lrNumber ?? '').toLowerCase().includes(q));
    }
    const range = dateRange(datePreset, fromDate, toDate);
    if (range) {
      list = list.filter((t) => {
        if (!t.scheduledDate) return false;
        const day = t.scheduledDate.slice(0, 10);
        return (!range.from || day >= range.from) && (!range.to || day <= range.to);
      });
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((t) =>
        `${t.tripNumber} ${t.startLocation} ${t.endLocation} ${t.vehicle.registrationNumber} ${t.lrNumber ?? ''}`.toLowerCase().includes(q),
      );
    }
    return list;
  }, [all, tab, vehicleType, paymentFilter, podFilter, vehicleNo, lrNo, datePreset, fromDate, toDate, search]);

  const filtersActive = datePreset !== 'ALL' || vehicleType || paymentFilter || podFilter || vehicleNo || lrNo || search;

  function clearFilters() {
    setDatePreset('ALL');
    setFromDate('');
    setToDate('');
    setVehicleType('');
    setPaymentFilter('');
    setPodFilter('');
    setVehicleNo('');
    setLrNo('');
    setSearch('');
    if (params.get('attention')) router.replace('/vendor/trips');
  }

  const input = 'w-full rounded-[9px] border border-[#dfe5ed] bg-white px-2.5 py-2 text-[12px] text-slate-800 outline-none focus:border-[#7e9df2]';

  return (
    <div className="page active">
      <div className="page-head">
        <div>
          <div className="eyebrow">Order management</div>
          <h1>My bookings</h1>
          <p className="sub">All bookings assigned to your company by DelMoc, with LR, POD and payment status.</p>
        </div>
        <div className="search-mini" style={{ minWidth: 300, padding: 0 }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search booking, LR, route or vehicle…"
            className="w-full rounded-[9px] border border-[#e7ebf1] bg-white px-3 py-2 text-[13px] outline-none"
          />
        </div>
      </div>

      {error && <div className="mb-5"><ErrorBanner message={error} onRetry={reload} /></div>}

      <div className="card card-pad">
        <div className="tabs">
          {TABS.map((t) => (
            <button key={t.value} type="button" className={`tab ${tab === t.value ? 'active' : ''}`} onClick={() => setTab(t.value)}>
              {t.label} <span className="muted">{counts[t.value] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 14 }}>
          <label className="field"><span className="muted" style={{ fontSize: 11, fontWeight: 700 }}>Date</span>
            <select className={input} value={datePreset} onChange={(e) => setDatePreset(e.target.value)}>
              {DATE_PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
          <label className="field"><span className="muted" style={{ fontSize: 11, fontWeight: 700 }}>Vehicle no.</span>
            <input className={input} value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} placeholder="e.g. KA59" />
          </label>
          <label className="field"><span className="muted" style={{ fontSize: 11, fontWeight: 700 }}>LR no.</span>
            <input className={input} value={lrNo} onChange={(e) => setLrNo(e.target.value)} placeholder="e.g. LR10245" />
          </label>
          <label className="field"><span className="muted" style={{ fontSize: 11, fontWeight: 700 }}>Payment</span>
            <select className={input} value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
              <option value="">Any</option>
              {Object.entries(PAYMENT_VIEW).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <label className="field"><span className="muted" style={{ fontSize: 11, fontWeight: 700 }}>POD</span>
            <select className={input} value={podFilter} onChange={(e) => setPodFilter(e.target.value)}>
              <option value="">Any</option>
              {Object.entries(POD_VIEW).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <label className="field"><span className="muted" style={{ fontSize: 11, fontWeight: 700 }}>Vehicle type</span>
            <select className={input} value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
              <option value="">Any</option>
              {['OPEN', 'CLOSED', 'FLATBED', 'TANKER', 'REFRIGERATED', 'CONTAINER', 'TRAILER', 'OTHER'].map((v) => (
                <option key={v} value={v}>{v.charAt(0) + v.slice(1).toLowerCase()}</option>
              ))}
            </select>
          </label>
        </div>
        {datePreset === 'CUSTOM' && (
          <div className="grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 220px))', gap: 10, marginBottom: 14 }}>
            <input type="date" className={input} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <input type="date" className={input} value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
        )}

        <div className="toolbar">
          <span className="muted">
            Showing {trips.length} of {all.length} bookings · refreshes every minute
          </span>
          {filtersActive && (
            <button type="button" className="btn small soft" onClick={clearFilters}>Clear filters</button>
          )}
        </div>

        <div className="table-wrap" style={{ paddingBottom: 14 }}>
          {loading && !data ? (
            <Skeleton className="h-48 w-full" />
          ) : trips.length === 0 ? (
            <div className="empty">No bookings match these filters.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Booking ID</th>
                  <th>Route</th>
                  <th>Vehicle</th>
                  <th>Pickup date</th>
                  <th>Trip amount</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {trips.map((t) => {
                  const st = STATUS_VIEW[t.status] ?? { label: t.status, cls: 'gray' };
                  const pay = PAYMENT_VIEW[t.paymentStatus] ?? { label: t.paymentStatus, cls: 'gray' };
                  return (
                    <tr key={t.id}>
                      <td>
                        <span className="table-title">{t.lrNumber ?? t.tripNumber}</span>
                        <div className="muted">{t.tripNumber}</div>
                      </td>
                      <td>
                        <div className="route-line">
                          {t.startLocation} <span className="arrow">→</span> {t.endLocation}
                        </div>
                      </td>
                      <td>
                        {t.vehicle.registrationNumber}
                        <div className="muted">{t.vehicleType ? t.vehicleType.charAt(0) + t.vehicleType.slice(1).toLowerCase() : '—'}</div>
                      </td>
                      <td>{shortDate(t.scheduledDate)}</td>
                      <td>
                        <b>{inr(t.payable)}</b>
                        <div className="muted">Balance {inr(t.balance)}</div>
                      </td>
                      <td><span className={`status ${pay.cls}`}>{pay.label}</span></td>
                      <td><span className={`status ${st.cls}`}>{st.label}</span></td>
                      <td>
                        <Link href={`/vendor/trips/${t.id}`} className="btn small secondary">
                          {t.status === 'IN_PROGRESS' ? 'Track' : 'Open'}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VendorTripsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <BookingsContent />
    </Suspense>
  );
}
