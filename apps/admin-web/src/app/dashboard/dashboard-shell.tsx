'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AdminUser } from '@/lib/server/auth';

type Driver = {
  id: string;
  status: string;
  user: { name: string; phone: string; status: string };
};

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
  driver: { user: { name: string } };
  vehicle: { registrationNumber: string };
};

type Expense = {
  id: string;
  amount: number | string;
  currency: string;
  status: string;
  category: string;
  description?: string | null;
  createdAt: string;
  trip: { tripNumber: string };
  submittedBy: { name: string };
};

type DashboardData = {
  drivers: Driver[];
  vehicles: Vehicle[];
  trips: Trip[];
  expenses: Expense[];
  errors: string[];
};

const emptyData: DashboardData = {
  drivers: [],
  vehicles: [],
  trips: [],
  expenses: [],
  errors: [],
};

function formatCurrency(amount: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function statusClass(status: string) {
  switch (status) {
    case 'ACTIVE':
    case 'COMPLETED':
    case 'APPROVED':
      return 'bg-emerald-50 text-emerald-700';
    case 'IN_PROGRESS':
      return 'bg-blue-50 text-blue-700';
    case 'CREATED':
    case 'PENDING':
      return 'bg-amber-50 text-amber-700';
    case 'CANCELLED':
    case 'INACTIVE':
    case 'REJECTED':
      return 'bg-red-50 text-red-700';
    default:
      return 'bg-slate-100 text-slate-600';
  }
}

function Status({ value }: { value: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(value)}`}>
      {value.replaceAll('_', ' ')}
    </span>
  );
}

async function loadResource<T>(path: string): Promise<T> {
  const response = await fetch(`/api/backend/${path}`, {
    method: 'GET',
    cache: 'no-store',
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || `Request failed (${response.status})`);
  }

  const result = await response.json();
  return (Array.isArray(result) ? result : result.data) as T;
}

function MetricCard({
  title,
  value,
  description,
  icon,
  accent,
}: {
  title: string;
  value: string | number;
  description: string;
  icon: string;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl ${accent}`}>
          {icon}
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">{description}</p>
    </div>
  );
}

export default function DashboardShell({ user }: { user: AdminUser }) {
  const [data, setData] = useState<DashboardData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const isManager = user.role === 'SUPER_ADMIN' || user.role === 'MANAGER';
  const isAccountant = user.role === 'ACCOUNTANT';

  const loadDashboard = useCallback(async () => {
    setLoading(true);

    setLoadError('');

    const requests: Promise<void>[] = [];

    const collect = async <T,>(
      path: string,
      assign: (value: T) => void,
      label: string,
    ) => {
      try {
        const result = await loadResource<T>(path);
        assign(result);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        setData((current) => ({
          ...current,
          errors: [...current.errors, `${label}: ${message}`],
        }));
      }
    };

    setData(emptyData);

    if (isManager) {
      requests.push(
        collect<Driver[]>('drivers', (drivers) =>
          setData((current) => ({ ...current, drivers })), 'Drivers'),
        collect<Vehicle[]>('vehicles', (vehicles) =>
          setData((current) => ({ ...current, vehicles })), 'Vehicles'),
        collect<Trip[]>('trips', (trips) =>
          setData((current) => ({ ...current, trips })), 'Trips'),
      );
    }

    if (isManager || isAccountant) {
      requests.push(
        collect<Expense[]>('expenses', (expenses) =>
          setData((current) => ({ ...current, expenses })), 'Expenses'),
      );
    }

    await Promise.all(requests);

    setLoading(false);
  }, [isManager, isAccountant]);

  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadDashboard();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [loadDashboard]);


  const activeDrivers = data.drivers.filter(
    (driver) => driver.status === 'ACTIVE' && driver.user.status === 'ACTIVE',
  ).length;

  const activeVehicles = data.vehicles.filter(
    (vehicle) => vehicle.status === 'ACTIVE',
  ).length;

  const maintenanceVehicles = data.vehicles.filter(
    (vehicle) => vehicle.status === 'MAINTENANCE',
  ).length;

  const activeTrips = data.trips.filter(
    (trip) => trip.status === 'IN_PROGRESS',
  ).length;

  const createdTrips = data.trips.filter(
    (trip) => trip.status === 'CREATED',
  ).length;

  const completedTrips = data.trips.filter(
    (trip) => trip.status === 'COMPLETED',
  ).length;

  const pendingExpenses = data.expenses.filter(
    (expense) => expense.status === 'PENDING',
  );

  const pendingTotal = pendingExpenses.reduce(
    (total, expense) => total + Number(expense.amount),
    0,
  );

  const recentTrips = [...data.trips]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6);

  const recentExpenses = [...pendingExpenses]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5);

  return (
        <section className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-blue-700">Overview</p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
                Welcome, {user.name}
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                Here&apos;s what&apos;s happening across your fleet.
              </p>
            </div>
            <p className="text-xs text-slate-400">Live data from FleetTrack API</p>
          </div>

          {data.errors.length > 0 && (
            <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm font-semibold text-amber-900">
                Some dashboard data could not be loaded
              </p>
              {data.errors.map((error) => (
                <p key={error} className="mt-1 text-sm text-amber-800">{error}</p>
              ))}
              <button
                onClick={() => void loadDashboard()}
                className="mt-3 text-sm font-semibold text-amber-900 underline"
              >
                Try again
              </button>
            </div>
          )}

          {loadError && (
            <p className="mt-4 text-sm text-red-600">{loadError}</p>
          )}

          {loading ? (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="h-36 animate-pulse rounded-2xl bg-slate-200" />
              ))}
            </div>
          ) : (
            <>
              <div className={`mt-8 grid gap-5 sm:grid-cols-2 ${isManager ? 'xl:grid-cols-4' : 'xl:grid-cols-2'}`}>
                {isManager && (
                  <>
                    <MetricCard
                      title="Total drivers"
                      value={data.drivers.length}
                      description={`${activeDrivers} active drivers`}
                      icon="♙"
                      accent="bg-blue-50 text-blue-700"
                    />
                    <MetricCard
                      title="Total vehicles"
                      value={data.vehicles.length}
                      description={`${activeVehicles} active · ${maintenanceVehicles} in maintenance`}
                      icon="▰"
                      accent="bg-violet-50 text-violet-700"
                    />
                    <MetricCard
                      title="Active trips"
                      value={activeTrips}
                      description={`${createdTrips} awaiting start`}
                      icon="⇢"
                      accent="bg-emerald-50 text-emerald-700"
                    />
                  </>
                )}
                <MetricCard
                  title="Pending expenses"
                  value={pendingExpenses.length}
                  description={`${formatCurrency(pendingTotal)} awaiting review`}
                  icon="₹"
                  accent="bg-amber-50 text-amber-700"
                />
              </div>

              {isManager && (
                <div className="mt-8 grid gap-6 xl:grid-cols-3">
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 xl:col-span-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="font-bold text-slate-900">Trip overview</h2>
                        <p className="mt-1 text-sm text-slate-500">Current trip status breakdown</p>
                      </div>
                      <span className="text-sm font-semibold text-slate-500">
                        {data.trips.length} total
                      </span>
                    </div>
                    <div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-4">
                      {[
                        ['In progress', activeTrips, 'bg-blue-500'],
                        ['Created', createdTrips, 'bg-amber-500'],
                        ['Completed', completedTrips, 'bg-emerald-500'],
                        ['Cancelled', data.trips.filter((trip) => trip.status === 'CANCELLED').length, 'bg-red-400'],
                      ].map(([label, count, color]) => (
                        <div key={String(label)} className="rounded-xl bg-slate-50 p-4">
                          <div className={`mb-3 h-1.5 w-10 rounded-full ${color}`} />
                          <p className="text-2xl font-bold text-slate-900">{count}</p>
                          <p className="mt-1 text-xs text-slate-500">{label}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-6">
                    <h2 className="font-bold text-slate-900">Fleet availability</h2>
                    <p className="mt-1 text-sm text-slate-500">Vehicle status</p>
                    <div className="mt-6 space-y-5">
                      {[
                        ['Active', activeVehicles, 'bg-emerald-500'],
                        ['Inactive', data.vehicles.filter((vehicle) => vehicle.status === 'INACTIVE').length, 'bg-slate-400'],
                        ['Maintenance', maintenanceVehicles, 'bg-amber-500'],
                      ].map(([label, count, color]) => (
                        <div key={String(label)}>
                          <div className="mb-2 flex justify-between text-sm">
                            <span className="text-slate-600">{label}</span>
                            <span className="font-semibold text-slate-900">{count}</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${color}`}
                              style={{
                                width: `${data.vehicles.length ? Number(count) / data.vehicles.length * 100 : 0}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className={`mt-8 grid gap-6 ${isManager ? 'xl:grid-cols-3' : ''}`}>
                {isManager && (
                  <div className="rounded-2xl border border-slate-200 bg-white xl:col-span-2">
                    <div className="flex items-center justify-between border-b border-slate-100 p-6">
                      <div>
                        <h2 className="font-bold text-slate-900">Recent trips</h2>
                        <p className="mt-1 text-sm text-slate-500">Latest trip activity</p>
                      </div>
                      <span className="text-xs font-medium text-slate-400">Latest 6</span>
                    </div>
                    {recentTrips.length === 0 ? (
                      <div className="p-10 text-center text-sm text-slate-500">
                        No trips have been created yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-6 py-3 font-semibold">Trip</th>
                              <th className="px-6 py-3 font-semibold">Driver / Vehicle</th>
                              <th className="px-6 py-3 font-semibold">Route</th>
                              <th className="px-6 py-3 font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {recentTrips.map((trip) => (
                              <tr key={trip.id}>
                                <td className="whitespace-nowrap px-6 py-4">
                                  <p className="font-semibold text-slate-900">{trip.tripNumber}</p>
                                  <p className="mt-1 text-xs text-slate-400">{formatDate(trip.createdAt)}</p>
                                </td>
                                <td className="whitespace-nowrap px-6 py-4">
                                  <p className="font-medium text-slate-800">{trip.driver.user.name}</p>
                                  <p className="mt-1 text-xs text-slate-500">{trip.vehicle.registrationNumber}</p>
                                </td>
                                <td className="min-w-40 px-6 py-4">
                                  <p className="text-slate-700">{trip.startLocation}</p>
                                  <p className="mt-1 text-xs text-slate-400">to {trip.endLocation}</p>
                                </td>
                                <td className="whitespace-nowrap px-6 py-4">
                                  <Status value={trip.status} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-100 p-6">
                    <h2 className="font-bold text-slate-900">Expense review</h2>
                    <p className="mt-1 text-sm text-slate-500">Expenses awaiting approval</p>
                  </div>
                  {recentExpenses.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      No pending expenses.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {recentExpenses.map((expense) => (
                        <div key={expense.id} className="p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-slate-900">{expense.submittedBy.name}</p>
                              <p className="mt-1 text-xs text-slate-500">
                                {expense.trip.tripNumber} · {expense.category.replaceAll('_', ' ')}
                              </p>
                            </div>
                            <p className="whitespace-nowrap text-sm font-bold text-slate-900">
                              {formatCurrency(Number(expense.amount), expense.currency)}
                            </p>
                          </div>
                          <div className="mt-3 flex items-center justify-between">
                            <p className="text-xs text-slate-400">{formatDate(expense.createdAt)}</p>
                            <Status value={expense.status} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="border-t border-slate-100 p-5">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Pending total</span>
                      <span className="font-bold text-slate-900">{formatCurrency(pendingTotal)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <p className="mt-8 text-center text-xs text-slate-400">
                FleetTrack · Operational data is loaded from your connected backend.
              </p>
            </>
          )}
    </section>
  );
}
