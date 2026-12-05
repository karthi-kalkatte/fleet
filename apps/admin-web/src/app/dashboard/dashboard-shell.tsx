'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminUser } from '@/lib/server/auth';
import { AreaChart, BarList, Donut, chartColors } from '@/components/charts';
import { Card, EmptyState, ErrorBanner, PageHeader, Pill, Skeleton, SvgIcon, Tone, headerButton } from '@/components/ui';

const DAYS = 14;

function bucketByDay<T>(
  items: T[],
  getDate: (item: T) => string | null | undefined,
  getValue: (item: T) => number = () => 1,
) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (DAYS - 1));

  const buckets = Array.from({ length: DAYS }, (_, i) => {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    return {
      key: day.toDateString(),
      label: new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(day),
      value: 0,
    };
  });

  for (const item of items) {
    const raw = getDate(item);
    if (!raw) continue;
    const bucket = buckets.find((b) => b.key === new Date(raw).toDateString());
    if (bucket) bucket.value += getValue(item);
  }

  return buckets.map(({ label, value }) => ({ label, value }));
}

type Driver = { id: string; status: string; user: { name: string; phone: string; status: string } };
type Vehicle = {
  id: string;
  registrationNumber: string;
  make?: string | null;
  model?: string | null;
  status: string;
  currentOdometer: number;
  assignedDriver?: { user: { name: string } } | null;
};
type Trip = {
  id: string;
  tripNumber: string;
  status: string;
  startLocation: string;
  endLocation: string;
  createdAt: string;
  startedAt?: string | null;
  startOdometer?: number | string | null;
  endOdometer?: number | string | null;
  totalDistanceKm?: number | string | null;
  driver: { id?: string; user: { name: string } };
  vehicle: { registrationNumber: string };
};

type FuelEntry = {
  status: string;
  volumeLiters: number | string;
  trip: { id: string };
};
type Expense = {
  id: string;
  amount: number | string;
  currency: string;
  status: string;
  category: string;
  createdAt: string;
  trip: { tripNumber: string };
  submittedBy: { name: string };
};

type DashboardData = {
  drivers: Driver[];
  vehicles: Vehicle[];
  trips: Trip[];
  expenses: Expense[];
  fuel: FuelEntry[];
  errors: string[];
};

const emptyData: DashboardData = { drivers: [], vehicles: [], trips: [], expenses: [], fuel: [], errors: [] };

const QUICK_ACTIONS: { href: string; label: string; tile: string; paths: string[] }[] = [
  { href: '/dashboard/trips', label: 'Trips', tile: 'from-blue-500 to-indigo-600', paths: ['M3 7h12l3 4v7H3z', 'M15 7v4h3', 'M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z', 'M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z'] },
  { href: '/dashboard/bookings', label: 'Bookings', tile: 'from-violet-500 to-purple-600', paths: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v13H3V6a2 2 0 0 1 2-2Z'] },
  { href: '/dashboard/expenses', label: 'Expenses', tile: 'from-amber-400 to-orange-500', paths: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M9 13h6', 'M9 17h4'] },
  { href: '/dashboard/fuel', label: 'Fuel', tile: 'from-orange-400 to-red-500', paths: ['M3 22V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17', 'M3 22h12', 'M15 10h2a2 2 0 0 1 2 2v5a1 1 0 0 0 2 0V7l-3-3'] },
  { href: '/dashboard/billing', label: 'Billing', tile: 'from-emerald-500 to-teal-600', paths: ['M4 4h16v13H4z', 'M4 9h16', 'M8 14h3', 'M4 20l2-2 2 2 2-2 2 2 2-2 2 2 2-2 2 2'] },
  { href: '/dashboard/vehicles', label: 'Vehicles', tile: 'from-sky-500 to-cyan-600', paths: ['M1 3h15v13H1z', 'M16 8h4l3 3v5h-7V8z', 'M5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', 'M18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'] },
];

const tripTone: Record<string, Tone> = {
  CREATED: 'amber',
  IN_PROGRESS: 'blue',
  COMPLETED: 'green',
  CANCELLED: 'red',
};

const tripLabel: Record<string, string> = {
  CREATED: 'Scheduled',
  IN_PROGRESS: 'On trip',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

function formatCurrency(amount: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
}

async function loadResource<T>(path: string): Promise<T> {
  const response = await fetch(`/api/backend/${path}`, { method: 'GET', cache: 'no-store' });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || `Request failed (${response.status})`);
  }
  const result = await response.json();
  return (Array.isArray(result) ? result : result.data) as T;
}

function AttentionRow({ href, tone, count, label, hint }: { href: string; tone: Tone; count: number; label: string; hint: string }) {
  const iconTone: Record<Tone, string> = {
    green: 'bg-emerald-50 text-emerald-700',
    blue: 'bg-blue-50 text-blue-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-700',
    slate: 'bg-slate-100 text-slate-600',
    violet: 'bg-violet-50 text-violet-700',
    orange: 'bg-orange-50 text-orange-700',
  };
  return (
    <Link href={href} className="group flex items-center gap-4 px-5 py-4 transition hover:bg-slate-50/70">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold ${iconTone[tone]}`}>{count}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-900">{label}</p>
        <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
      </div>
      <span className="text-xs font-semibold text-blue-600 opacity-0 transition group-hover:opacity-100">Open →</span>
    </Link>
  );
}

function KpiTile({
  label,
  value,
  note,
  noteColor = 'opacity-75',
  gradient,
  icon,
}: {
  label: string;
  value: string | number;
  note?: string;
  noteColor?: string;
  gradient: string;
  icon: string[];
}) {
  return (
    <div className={`relative overflow-hidden rounded-2xl p-5 text-white shadow-lg ${gradient}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest opacity-75">{label}</p>
          <p className="mt-2 text-3xl font-black tracking-tight">{value}</p>
          {note && <p className={`mt-1.5 text-xs font-semibold ${noteColor}`}>{note}</p>}
        </div>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icon.map((p, i) => <path key={i} d={p} />)}
          </svg>
        </div>
      </div>
      <div className="pointer-events-none absolute -bottom-4 -right-4 h-24 w-24 rounded-full bg-white/[0.07]" />
      <div className="pointer-events-none absolute -bottom-10 -right-10 h-36 w-36 rounded-full bg-white/[0.04]" />
    </div>
  );
}

export default function DashboardShell({ user }: { user: AdminUser }) {
  const [data, setData] = useState<DashboardData>(emptyData);
  const [loading, setLoading] = useState(true);

  const isManager = user.role === 'SUPER_ADMIN' || user.role === 'MANAGER';
  const isAccountant = user.role === 'ACCOUNTANT';

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setData(emptyData);

    const requests: Promise<void>[] = [];
    const collect = async <T,>(path: string, assign: (value: T) => void, label: string) => {
      try {
        assign(await loadResource<T>(path));
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        setData((current) => ({ ...current, errors: [...current.errors, `${label}: ${message}`] }));
      }
    };

    if (isManager) {
      requests.push(
        collect<Driver[]>('drivers', (drivers) => setData((c) => ({ ...c, drivers })), 'Drivers'),
        collect<Vehicle[]>('vehicles', (vehicles) => setData((c) => ({ ...c, vehicles })), 'Vehicles'),
        collect<Trip[]>('trips', (trips) => setData((c) => ({ ...c, trips })), 'Trips'),
        collect<FuelEntry[]>('fuel/entries', (fuel) => setData((c) => ({ ...c, fuel })), 'Fuel'),
      );
    }
    if (isManager || isAccountant) {
      requests.push(
        collect<Expense[]>('expenses', (expenses) => setData((c) => ({ ...c, expenses })), 'Expenses'),
      );
    }

    await Promise.all(requests);
    setLoading(false);
  }, [isManager, isAccountant]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadDashboard();
    });
    return () => { cancelled = true; };
  }, [loadDashboard]);

  const stats = useMemo(() => {
    const count = <T,>(items: T[], pred: (item: T) => boolean) => items.filter(pred).length;
    const pendingExpenses = data.expenses.filter((e) => e.status === 'PENDING');
    const pendingTotal = pendingExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
    const recentTrips = [...data.trips]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const liveTrips = recentTrips.filter((t) => t.status === 'IN_PROGRESS');

    return {
      activeDrivers: count(data.drivers, (d) => d.status === 'ACTIVE' && d.user.status === 'ACTIVE'),
      activeVehicles: count(data.vehicles, (v) => v.status === 'ACTIVE'),
      maintenanceVehicles: count(data.vehicles, (v) => v.status === 'MAINTENANCE'),
      inactiveVehicles: count(data.vehicles, (v) => v.status === 'INACTIVE'),
      liveTripCount: liveTrips.length,
      createdTrips: count(data.trips, (t) => t.status === 'CREATED'),
      completedTrips: count(data.trips, (t) => t.status === 'COMPLETED'),
      cancelledTrips: count(data.trips, (t) => t.status === 'CANCELLED'),
      pendingExpenses,
      pendingTotal,
      recentTrips,
      liveTrips,
    };
  }, [data]);

  const tripPerformance = useMemo(() => {
    const total = data.trips.length;
    const cancelled = stats.cancelledTrips;
    const completed = stats.completedTrips;
    const dispatched = total - stats.createdTrips - cancelled;
    const rate = dispatched > 0 ? Math.round((completed / dispatched) * 100) : null;
    const rows = [
      { label: 'Completed', value: completed, color: 'bg-emerald-500' },
      { label: 'On trip', value: stats.liveTripCount, color: 'bg-blue-500' },
      { label: 'Scheduled', value: stats.createdTrips, color: 'bg-amber-400' },
      { label: 'Cancelled', value: cancelled, color: 'bg-red-500' },
    ];
    return { total, rate, rows };
  }, [data.trips, stats]);

  const driverPerformance = useMemo(() => {
    const litresByTrip = new Map<string, number>();
    for (const f of data.fuel) {
      if (f.status !== 'APPROVED') continue;
      litresByTrip.set(f.trip.id, (litresByTrip.get(f.trip.id) ?? 0) + Number(f.volumeLiters));
    }

    const byDriver = new Map<string, {
      name: string; completed: number; live: number; total: number;
      kmplSum: number; measured: number;
    }>();
    for (const t of data.trips) {
      const key = t.driver.id ?? t.driver.user.name;
      const row = byDriver.get(key) ?? { name: t.driver.user.name, completed: 0, live: 0, total: 0, kmplSum: 0, measured: 0 };
      row.total += 1;
      if (t.status === 'COMPLETED') row.completed += 1;
      if (t.status === 'IN_PROGRESS') row.live += 1;

      const litres = litresByTrip.get(t.id) ?? 0;
      const distance = t.totalDistanceKm != null
        ? Number(t.totalDistanceKm)
        : t.endOdometer != null && t.startOdometer != null
          ? Number(t.endOdometer) - Number(t.startOdometer)
          : 0;
      if (litres > 0 && distance > 0) {
        row.kmplSum += distance / litres;
        row.measured += 1;
      }
      byDriver.set(key, row);
    }

    return [...byDriver.values()]
      .map((d) => ({ ...d, kmpl: d.measured > 0 ? d.kmplSum / d.measured : null }))
      .sort((a, b) => (b.kmpl ?? -1) - (a.kmpl ?? -1) || b.completed - a.completed)
      .slice(0, 5);
  }, [data.trips, data.fuel]);

  const expenseByCategory = useMemo(() => {
    const totals = data.expenses.reduce<Record<string, number>>((acc, e) => {
      const key = e.category.replaceAll('_', ' ').toLowerCase();
      acc[key] = (acc[key] ?? 0) + Number(e.amount);
      return acc;
    }, {});
    return Object.entries(totals)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [data.expenses]);

  const tripsPerDay = bucketByDay(data.trips, (t) => t.createdAt);
  const tripsLast14 = tripsPerDay.reduce((sum, d) => sum + d.value, 0);

  const vehicleSlices = [
    { label: 'Active', value: stats.activeVehicles, color: '#10b981' },
    { label: 'Maintenance', value: stats.maintenanceVehicles, color: '#f59e0b' },
    { label: 'Inactive', value: stats.inactiveVehicles, color: '#94a3b8' },
  ];

  const attentionCount = (isManager ? stats.maintenanceVehicles + stats.createdTrips : 0) + stats.pendingExpenses.length;
  const [todayLabel, setTodayLabel] = useState('Today');
  useEffect(() => {
    setTodayLabel(new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()));
  }, []);

  return (
    <section className="ft-page-enter mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow={todayLabel}
        title={`Hello, ${user.name.split(' ')[0]} 👋`}
        description="Live status of trips, vehicles and expense approvals across your fleet."
        icon={<SvgIcon paths={['M3 7h12l3 4v7H3z', 'M15 7v4h3', 'M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z', 'M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z']} size={24} />}
        action={
          isManager ? (
            <Link href="/dashboard/trips" className={headerButton}>+ Add trip</Link>
          ) : undefined
        }
      />

      {data.errors.length > 0 && (
        <ErrorBanner
          message={`Some data could not be loaded. ${data.errors.join(' · ')}`}
          onRetry={() => void loadDashboard()}
        />
      )}

      {/* KPI tiles */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
      ) : (
        <>
          {isManager && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiTile
                label="Active drivers"
                value={String(stats.activeDrivers).padStart(2, '0')}
                note={`${data.drivers.length} total registered`}
                gradient="bg-gradient-to-br from-blue-600 to-blue-800"
                icon={['M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M20 8v6', 'M23 11h-6']}
              />
              <KpiTile
                label="Fleet vehicles"
                value={String(data.vehicles.length).padStart(2, '0')}
                note={`${stats.activeVehicles} active · ${stats.maintenanceVehicles} in maintenance`}
                noteColor={stats.maintenanceVehicles > 0 ? 'text-amber-200' : 'opacity-75'}
                gradient="bg-gradient-to-br from-indigo-600 to-violet-700"
                icon={['M3 7h12l3 4v7H3z', 'M15 7v4h3', 'M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z', 'M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z']}
              />
              <KpiTile
                label="Live trips"
                value={String(stats.liveTripCount).padStart(2, '0')}
                note={`${stats.createdTrips} scheduled · ${stats.completedTrips} completed`}
                gradient="bg-gradient-to-br from-emerald-500 to-teal-700"
                icon={['M4 17V5', 'M4 5l5 5-5 5', 'M4 10h13a3 3 0 0 1 0 6h-2', 'M17 13l3 3-3 3']}
              />
              <KpiTile
                label="Pending expenses"
                value={String(stats.pendingExpenses.length).padStart(2, '0')}
                note={stats.pendingExpenses.length > 0 ? `${formatCurrency(stats.pendingTotal)} to approve` : 'All caught up'}
                noteColor={stats.pendingExpenses.length > 0 ? 'text-amber-200' : 'opacity-75'}
                gradient={stats.pendingExpenses.length > 0 ? 'bg-gradient-to-br from-amber-500 to-orange-600' : 'bg-gradient-to-br from-slate-500 to-slate-700'}
                icon={['M4 4h16v16H4z', 'M8 9h8', 'M8 13h5', 'M8 17h3']}
              />
            </div>
          )}

          {/* Quick navigation tiles */}
          {isManager && (
            <div>
              <p className="mb-3 text-[11px] font-bold uppercase tracking-widest text-slate-400">Quick navigation</p>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {QUICK_ACTIONS.map((action) => (
                  <Link
                    key={action.href}
                    href={action.href}
                    className="group flex flex-col items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3 py-4 text-center shadow-sm transition hover:-translate-y-1 hover:border-slate-300 hover:shadow-md"
                  >
                    <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${action.tile} shadow-sm transition group-hover:scale-110`}>
                      <SvgIcon paths={action.paths} size={22} className="text-white" />
                    </span>
                    <span className="text-xs font-semibold text-slate-700">{action.label}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Main content */}
          {isManager && (
            <div className="grid items-start gap-5 xl:grid-cols-5">
              {/* Left column — 3/5 */}
              <div className="grid gap-5 xl:col-span-3">
                {/* Trips table */}
                <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                        <SvgIcon paths={['M4 17V5', 'M4 5l5 5-5 5', 'M4 10h13a3 3 0 0 1 0 6h-2', 'M17 13l3 3-3 3']} size={17} />
                      </div>
                      <div>
                        <p className="font-bold text-slate-900">Trips</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {stats.liveTrips.length > 0 ? `${stats.liveTrips.length} currently on the road` : 'Most recent trips'}
                        </p>
                      </div>
                    </div>
                    <Link href="/dashboard/trips" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100">View all →</Link>
                  </div>
                  {stats.recentTrips.length === 0 ? (
                    <EmptyState title="No trips yet" hint="Trips you create will appear here." />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-100 bg-slate-50/80 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                          <tr>
                            <th className="px-5 py-3 sm:pl-6">Trip #</th>
                            <th className="px-5 py-3">Route</th>
                            <th className="px-5 py-3">Driver · Vehicle</th>
                            <th className="px-5 py-3 sm:pr-6">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(stats.liveTrips.length > 0 ? stats.liveTrips : stats.recentTrips).slice(0, 6).map((trip) => (
                            <tr key={trip.id} className="transition hover:bg-blue-50/30">
                              <td className="whitespace-nowrap px-5 py-3.5 sm:pl-6">
                                <p className="font-bold text-slate-900">{trip.tripNumber}</p>
                                <p className="mt-0.5 text-[11px] text-slate-400">{formatDate(trip.startedAt ?? trip.createdAt)}</p>
                              </td>
                              <td className="px-5 py-3.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-800">{trip.startLocation}</span>
                                  <svg width="18" height="8" viewBox="0 0 28 8" fill="none" className="shrink-0 text-slate-300" aria-hidden="true">
                                    <path d="M1 4h24m-4-3 4 3-4 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                  </svg>
                                  <span className="font-semibold text-slate-800">{trip.endLocation}</span>
                                </div>
                              </td>
                              <td className="px-5 py-3.5">
                                <p className="font-medium text-slate-800">{trip.driver.user.name}</p>
                                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">{trip.vehicle.registrationNumber}</p>
                              </td>
                              <td className="px-5 py-3.5 sm:pr-6">
                                <Pill tone={tripTone[trip.status] ?? 'slate'} dot>{tripLabel[trip.status] ?? trip.status}</Pill>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Needs attention */}
                <Card title="Needs attention" description="Items that need an action today" bodyClass="">
                  {attentionCount === 0 ? (
                    <div className="flex items-center gap-4 px-5 py-6">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                        <SvgIcon paths={['M20 6 9 17l-5-5']} />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">All clear</p>
                        <p className="mt-0.5 text-xs text-slate-500">Nothing is waiting on you right now.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {stats.pendingExpenses.length > 0 && (
                        <AttentionRow href="/dashboard/expenses" tone="amber" count={stats.pendingExpenses.length}
                          label="Expenses to approve" hint={`${formatCurrency(stats.pendingTotal)} pending total`} />
                      )}
                      {stats.createdTrips > 0 && (
                        <AttentionRow href="/dashboard/trips" tone="blue" count={stats.createdTrips}
                          label="Trips to start" hint="Scheduled but not yet departed" />
                      )}
                      {stats.maintenanceVehicles > 0 && (
                        <AttentionRow href="/dashboard/vehicles" tone="red" count={stats.maintenanceVehicles}
                          label="Vehicles in maintenance" hint="Unavailable for new trips" />
                      )}
                    </div>
                  )}
                </Card>

                {/* Trips over time */}
                <Card
                  title="Trips created"
                  description={`${tripsLast14} trips in the last ${DAYS} days`}
                  action={<Link href="/dashboard/trips" className="text-xs font-semibold text-blue-600 hover:underline">All trips →</Link>}
                >
                  <AreaChart title={`Trips created per day, last ${DAYS} days`} data={tripsPerDay} color={chartColors.blue} height={190} />
                </Card>
              </div>

              {/* Right column — 2/5 */}
              <div className="grid gap-5 xl:col-span-2">
                {/* Fleet status donut */}
                <Card title="Fleet status" description={`${data.vehicles.length} vehicles total`}>
                  <Donut slices={vehicleSlices} centerLabel="Vehicles" size={136} />
                  <div className="mt-4 grid grid-cols-3 divide-x divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/60">
                    {vehicleSlices.map((s) => (
                      <div key={s.label} className="px-3 py-2.5 text-center">
                        <p className="text-lg font-black text-slate-900">{s.value}</p>
                        <p className="text-[10px] font-semibold text-slate-500">{s.label}</p>
                        <div className="mx-auto mt-1 h-1 w-6 rounded-full" style={{ background: s.color }} />
                      </div>
                    ))}
                  </div>
                </Card>

                {/* Trip performance */}
                <Card title="Trip performance" description={`${tripPerformance.total} total trips`}>
                  <div className="flex items-center gap-3 rounded-xl bg-gradient-to-br from-emerald-50 to-teal-50 px-4 py-3.5 ring-1 ring-emerald-100">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white">
                      <SvgIcon paths={['M20 6 9 17l-5-5']} size={20} />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-700">Completion rate</p>
                      <p className="text-2xl font-black text-emerald-700">{tripPerformance.rate == null ? '—' : `${tripPerformance.rate}%`}</p>
                      <p className="text-[11px] text-emerald-600/70">of trips that departed</p>
                    </div>
                  </div>
                  <ul className="mt-4 space-y-3">
                    {tripPerformance.rows.map((row) => {
                      const pct = tripPerformance.total > 0 ? Math.round((row.value / tripPerformance.total) * 100) : 0;
                      return (
                        <li key={row.label}>
                          <div className="mb-1.5 flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700">{row.label}</span>
                            <span className="font-bold text-slate-900">{row.value} <span className="font-normal text-slate-400">({pct}%)</span></span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                            <div className={`h-full rounded-full transition-all duration-700 ${row.color}`} style={{ width: `${pct}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Card>

                {/* Driver leaderboard */}
                <Card title="Driver leaderboard" description="Ranked by km / litre efficiency">
                  {driverPerformance.length === 0 ? (
                    <EmptyState title="No driver activity yet" hint="Drivers appear here once they have trips." />
                  ) : (
                    <ul className="-mx-5 -my-4 divide-y divide-slate-100">
                      {driverPerformance.map((d, i) => {
                        const maxKmpl = Math.max(...driverPerformance.map((x) => x.kmpl ?? 0), 1);
                        const width = d.kmpl == null ? 0 : (d.kmpl / maxKmpl) * 100;
                        const medals = ['bg-amber-100 text-amber-700', 'bg-slate-100 text-slate-500', 'bg-orange-50 text-orange-600'];
                        return (
                          <li key={d.name} className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50/60">
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${medals[i] ?? 'bg-slate-50 text-slate-400'}`}>{i + 1}</span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="truncate text-sm font-semibold text-slate-900">{d.name}</p>
                                <p className="whitespace-nowrap text-xs font-bold text-slate-900">
                                  {d.kmpl == null ? '—' : `${d.kmpl.toFixed(1)} km/L`}
                                </p>
                              </div>
                              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                                <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-700" style={{ width: `${width}%` }} />
                              </div>
                              <p className="mt-1 text-[10px] text-slate-400">
                                {d.completed} done · {d.live} on road · {d.measured} measured
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Card>

                {/* Spend by category */}
                <Card
                  title="Spend by category"
                  description="All recorded expenses"
                  action={<Link href="/dashboard/expenses" className="text-xs font-semibold text-blue-600 hover:underline">Review →</Link>}
                >
                  {expenseByCategory.length === 0 ? (
                    <EmptyState title="No expenses yet" hint="Approved and pending expenses appear here." />
                  ) : (
                    <BarList items={expenseByCategory} color={chartColors.orange} format={(v) => formatCurrency(v)} />
                  )}
                </Card>
              </div>
            </div>
          )}

          {/* Expenses section for manager — pending review */}
          {isManager && stats.pendingExpenses.length > 0 && (
            <Card
              title="Expenses awaiting review"
              description={`${stats.pendingExpenses.length} pending · ${formatCurrency(stats.pendingTotal)}`}
              action={<Link href="/dashboard/expenses" className="text-xs font-semibold text-blue-600 hover:underline">Review all →</Link>}
            >
              <ul className="-mx-5 -my-4 divide-y divide-slate-100">
                {stats.pendingExpenses.slice(0, 5).map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-4 px-5 py-3 transition hover:bg-slate-50/60">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                        <SvgIcon paths={['M4 4h16v16H4z', 'M8 9h8', 'M8 13h5']} size={15} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{e.submittedBy.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{e.trip.tripNumber} · {e.category.replaceAll('_', ' ').toLowerCase()} · {formatDate(e.createdAt)}</p>
                      </div>
                    </div>
                    <p className="whitespace-nowrap rounded-lg bg-amber-50 px-2.5 py-1 text-sm font-bold text-amber-800">{formatCurrency(Number(e.amount), e.currency)}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Accountant view */}
          {!isManager && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card title="Needs attention" description="Items waiting on you" bodyClass="">
                {stats.pendingExpenses.length === 0 ? (
                  <div className="flex items-center gap-4 px-5 py-6">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                      <SvgIcon paths={['M20 6 9 17l-5-5']} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">All clear</p>
                      <p className="mt-0.5 text-xs text-slate-500">Nothing is waiting on you right now.</p>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    <AttentionRow href="/dashboard/expenses" tone="amber" count={stats.pendingExpenses.length}
                      label="Expenses to approve" hint={`${formatCurrency(stats.pendingTotal)} pending total`} />
                  </div>
                )}
              </Card>
              <Card
                title="Expenses awaiting review"
                description="Submitted by drivers"
                action={<Link href="/dashboard/expenses" className="text-xs font-semibold text-blue-600 hover:underline">Review →</Link>}
              >
                {stats.pendingExpenses.length === 0 ? (
                  <EmptyState title="All caught up" hint="There are no pending expenses to review." />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {stats.pendingExpenses.slice(0, 6).map((e) => (
                      <li key={e.id} className="flex items-center justify-between gap-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{e.submittedBy.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{e.trip.tripNumber} · {e.category.replaceAll('_', ' ').toLowerCase()} · {formatDate(e.createdAt)}</p>
                        </div>
                        <p className="whitespace-nowrap text-sm font-bold text-slate-900">{formatCurrency(Number(e.amount), e.currency)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </section>
  );
}
