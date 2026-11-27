'use client';

import { useCallback, useEffect, useState } from 'react';

type CountAmount = {
  count: number;
  amount: number | string;
};

type ReportsData = {
  filters: {
    from: string | null;
    to: string | null;
  };
  trips: {
    total: number;
    created: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    completedDistanceKm: number | string;
  };
  expenses: {
    totalCount: number;
    totalAmount: number | string;
    pending: CountAmount;
    approved: CountAmount;
    rejected: CountAmount;
    byCategory: {
      category: string;
      count: number;
      amount: number | string;
    }[];
  };
  drivers: {
    total: number;
    active: number;
    completedTripPerformance: {
      driverId: string;
      name: string;
      employeeCode: string | null;
      completedTrips: number;
      distanceKm: number | string;
    }[];
  };
  vehicles: {
    total: number;
    active: number;
    completedTripUtilization: {
      vehicleId: string;
      registrationNumber: string;
      make: string | null;
      model: string | null;
      completedTrips: number;
      distanceKm: number | string;
    }[];
  };
};

const currency = (value: number | string) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value));

const number = (value: number | string) =>
  new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
  }).format(Number(value));

function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-2 text-xs text-slate-500">{detail}</p>
    </div>
  );
}

export default function ReportsClient() {
  const [report, setReport] = useState<ReportsData | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);

      const query = params.toString();
      const response = await fetch(
        `/api/backend/reports/summary${query ? `?${query}` : ''}`,
        { cache: 'no-store' },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || 'Unable to load reports',
        );
      }

      setReport(result as ReportsData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load reports',
      );
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (!cancelled) void loadReport();
    });

    return () => {
      cancelled = true;
    };
  }, [loadReport]);

  function resetFilters() {
    setFrom('');
    setTo('');
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <section className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-700">
              FleetTrack analytics
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              Reports
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Fleet operations, trip performance and expense analysis.
            </p>
          </div>

          <button
            onClick={() => void loadReport()}
            disabled={loading}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? 'Refreshing...' : '↻ Refresh'}
          </button>
        </div>

        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-end gap-4">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                From date
              </span>
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(event) => setFrom(event.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                To date
              </span>
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => setTo(event.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
              />
            </label>

            <button
              onClick={() => void loadReport()}
              disabled={loading}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Apply filters
            </button>

            <button
              onClick={resetFilters}
              disabled={loading || (!from && !to)}
              className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              Clear dates
            </button>
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Trip and expense activity is filtered by creation date. Driver
            and vehicle totals show current fleet counts.
          </p>
        </div>

        {error && (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
            <button
              onClick={() => void loadReport()}
              className="ml-3 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {loading && !report ? (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-36 animate-pulse rounded-2xl bg-slate-200"
              />
            ))}
          </div>
        ) : report ? (
          <>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              <Metric
                label="Total trips"
                value={report.trips.total}
                detail={`${report.trips.completed} completed`}
              />
              <Metric
                label="Distance completed"
                value={`${number(report.trips.completedDistanceKm)} km`}
                detail="Based on completed trips"
              />
              <Metric
                label="Total expenses"
                value={currency(report.expenses.totalAmount)}
                detail={`${report.expenses.totalCount} submitted expenses`}
              />
              <Metric
                label="Active fleet"
                value={`${report.drivers.active} drivers`}
                detail={`${report.vehicles.active} active vehicles`}
              />
            </div>

            <div className="mt-8 grid gap-6 xl:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="font-bold text-slate-900">Trip status</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Trip breakdown for the selected period
                </p>

                <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {[
                    ['Created', report.trips.created],
                    ['In progress', report.trips.inProgress],
                    ['Completed', report.trips.completed],
                    ['Cancelled', report.trips.cancelled],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-xl bg-slate-50 p-4">
                      <p className="text-2xl font-bold text-slate-900">
                        {value}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{label}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="font-bold text-slate-900">Expense status</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Submitted amounts by review status
                </p>

                <div className="mt-6 space-y-4">
                  {[
                    { label: 'Pending', value: report.expenses.pending },
                    { label: 'Approved', value: report.expenses.approved },
                    { label: 'Rejected', value: report.expenses.rejected },
                  ].map(({ label, value }) => (
                    <div
                      key={label}
                      className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3 last:border-0"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {label}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {value.count} expenses
                        </p>
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {currency(value.amount)}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <section className="mt-8 rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 p-6">
                <h2 className="font-bold text-slate-900">
                  Expenses by category
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Spending distribution by expense type
                </p>
              </div>

              {report.expenses.byCategory.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No expenses found for this period.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-6 py-3 font-semibold">Category</th>
                        <th className="px-6 py-3 font-semibold">Count</th>
                        <th className="px-6 py-3 text-right font-semibold">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.expenses.byCategory.map((item) => (
                        <tr key={item.category}>
                          <td className="px-6 py-4 font-semibold text-slate-800">
                            {item.category.replaceAll('_', ' ')}
                          </td>
                          <td className="px-6 py-4 text-slate-600">
                            {item.count}
                          </td>
                          <td className="px-6 py-4 text-right font-semibold text-slate-900">
                            {currency(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <div className="mt-8 grid gap-6 xl:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white">
                <div className="border-b border-slate-100 p-6">
                  <h2 className="font-bold text-slate-900">
                    Driver performance
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Completed trips and distance by driver
                  </p>
                </div>

                {report.drivers.completedTripPerformance.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    No completed trips found.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-5 py-3 font-semibold">Driver</th>
                          <th className="px-5 py-3 font-semibold">Trips</th>
                          <th className="px-5 py-3 text-right font-semibold">Distance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.drivers.completedTripPerformance.map((driver) => (
                          <tr key={driver.driverId}>
                            <td className="px-5 py-4">
                              <p className="font-semibold text-slate-800">
                                {driver.name}
                              </p>
                              <p className="mt-1 text-xs text-slate-400">
                                {driver.employeeCode || '—'}
                              </p>
                            </td>
                            <td className="px-5 py-4 text-slate-600">
                              {driver.completedTrips}
                            </td>
                            <td className="px-5 py-4 text-right font-semibold text-slate-800">
                              {number(driver.distanceKm)} km
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white">
                <div className="border-b border-slate-100 p-6">
                  <h2 className="font-bold text-slate-900">
                    Vehicle utilization
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Completed trips and distance by vehicle
                  </p>
                </div>

                {report.vehicles.completedTripUtilization.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    No completed trips found.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-5 py-3 font-semibold">Vehicle</th>
                          <th className="px-5 py-3 font-semibold">Trips</th>
                          <th className="px-5 py-3 text-right font-semibold">Distance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.vehicles.completedTripUtilization.map((vehicle) => (
                          <tr key={vehicle.vehicleId}>
                            <td className="px-5 py-4">
                              <p className="font-semibold text-slate-800">
                                {vehicle.registrationNumber}
                              </p>
                              <p className="mt-1 text-xs text-slate-400">
                                {[vehicle.make, vehicle.model].filter(Boolean).join(' ') || '—'}
                              </p>
                            </td>
                            <td className="px-5 py-4 text-slate-600">
                              {vehicle.completedTrips}
                            </td>
                            <td className="px-5 py-4 text-right font-semibold text-slate-800">
                              {number(vehicle.distanceKm)} km
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          </>
        ) : !error ? (
          <p className="mt-8 text-center text-sm text-slate-500">
            No report data available.
          </p>
        ) : null}

        <p className="mt-8 text-center text-xs text-slate-400">
          FleetTrack · Reports are generated from backend operational data.
        </p>
      </section>
    </main>
  );
}
