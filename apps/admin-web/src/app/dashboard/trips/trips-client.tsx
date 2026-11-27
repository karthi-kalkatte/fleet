'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { AdminUser } from '@/lib/server/auth';

type TripStatus = 'CREATED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

type Driver = {
  id: string;
  status: string;
  user: {
    id: string;
    name: string;
    phone: string;
    status: string;
  };
};

type Vehicle = {
  id: string;
  registrationNumber: string;
  make?: string | null;
  model?: string | null;
  currentOdometer: number | string;
  status?: string;
};

type Trip = {
  id: string;
  tripNumber: string;
  status: TripStatus;
  startLocation: string;
  endLocation: string;
  startOdometer: number | string;
  endOdometer?: number | string | null;
  totalDistanceKm?: number | string | null;
  notes?: string | null;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  driver: {
    id?: string;
    user: { name: string; phone?: string };
  };
  vehicle: {
    id?: string;
    registrationNumber: string;
  };
  createdBy?: { name: string };
};

type TripForm = {
  driverId: string;
  vehicleId: string;
  startLocation: string;
  endLocation: string;
  startOdometer: string;
  notes: string;
};

const emptyForm: TripForm = {
  driverId: '',
  vehicleId: '',
  startLocation: '',
  endLocation: '',
  startOdometer: '',
  notes: '',
};

const inputClass =
  'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

function statusStyle(status: string) {
  switch (status) {
    case 'COMPLETED':
      return 'bg-emerald-50 text-emerald-700';
    case 'IN_PROGRESS':
      return 'bg-blue-50 text-blue-700';
    case 'CREATED':
      return 'bg-amber-50 text-amber-700';
    case 'CANCELLED':
      return 'bg-red-50 text-red-700';
    default:
      return 'bg-slate-100 text-slate-600';
  }
}

function formatDate(value?: string | null) {
  if (!value) return '—';

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatNumber(value?: number | string | null) {
  if (value == null) return '—';
  return Number(value).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  });
}

function getErrorMessage(body: unknown): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const message = (body as { message: unknown }).message;
    return Array.isArray(message) ? message.join(', ') : String(message);
  }

  return 'Something went wrong. Please try again.';
}

async function apiRequest(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(`/api/backend/${path}`, {
    method,
    cache: 'no-store',
    ...(body !== undefined
      ? {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getErrorMessage(result));
  }

  return result;
}

function unwrapRows<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];

  if (
    result &&
    typeof result === 'object' &&
    'data' in result &&
    Array.isArray((result as { data: unknown }).data)
  ) {
    return (result as { data: T[] }).data;
  }

  throw new Error('Unexpected response from the API.');
}

export default function TripsClient({ user }: { user: AdminUser }) {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);
  const [form, setForm] = useState<TripForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadData = useCallback(async () => {
    setError('');

    try {
      const [tripResult, driverResult, vehicleResult] = await Promise.all([
        apiRequest('trips'),
        apiRequest('drivers'),
        apiRequest('vehicles/available'),
      ]);

      setTrips(unwrapRows<Trip>(tripResult));
      setDrivers(unwrapRows<Driver>(driverResult));
      setVehicles(unwrapRows<Vehicle>(vehicleResult));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load trips.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (!cancelled) void loadData();
    });

    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const activeTripDriverIds = useMemo(
    () =>
      new Set(
        trips
          .filter(
            (trip) =>
              trip.status === 'CREATED' || trip.status === 'IN_PROGRESS',
          )
          .map((trip) => trip.driver.id)
          .filter((id): id is string => Boolean(id)),
      ),
    [trips],
  );

  const availableDrivers = useMemo(
    () =>
      drivers.filter(
        (driver) =>
          driver.status === 'ACTIVE' &&
          driver.user.status === 'ACTIVE' &&
          !activeTripDriverIds.has(driver.id),
      ),
    [drivers, activeTripDriverIds],
  );

  const filteredTrips = useMemo(() => {
    const query = search.trim().toLowerCase();

    return trips.filter((trip) => {
      const matchesStatus = filter === 'ALL' || trip.status === filter;

      const matchesSearch =
        !query ||
        [
          trip.tripNumber,
          trip.driver.user.name,
          trip.driver.user.phone || '',
          trip.vehicle.registrationNumber,
          trip.startLocation,
          trip.endLocation,
        ].some((value) => value.toLowerCase().includes(query));

      return matchesStatus && matchesSearch;
    });
  }, [trips, search, filter]);

  function openCreate() {
    setForm(emptyForm);
    setFormError('');
    setSelectedTrip(null);
    setModalOpen(true);
  }

  function updateField<K extends keyof TripForm>(
    field: K,
    value: TripForm[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function selectVehicle(vehicleId: string) {
    const vehicle = vehicles.find((item) => item.id === vehicleId);

    setForm((current) => ({
      ...current,
      vehicleId,
      startOdometer: vehicle ? String(vehicle.currentOdometer) : '',
    }));
  }

  async function createTrip(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');

    const startOdometer = Number(form.startOdometer);

    if (!form.driverId || !form.vehicleId) {
      setFormError('Select both a driver and a vehicle.');
      return;
    }

    if (
      !Number.isFinite(startOdometer) ||
      startOdometer < 0
    ) {
      setFormError('Enter a valid starting odometer.');
      return;
    }

    const vehicle = vehicles.find((item) => item.id === form.vehicleId);

    if (
      vehicle &&
      startOdometer < Number(vehicle.currentOdometer)
    ) {
      setFormError(
        `Starting odometer cannot be lower than the vehicle odometer (${formatNumber(vehicle.currentOdometer)} km).`,
      );
      return;
    }

    setSaving(true);

    try {
      await apiRequest('trips', 'POST', {
        driverId: form.driverId,
        vehicleId: form.vehicleId,
        startLocation: form.startLocation.trim(),
        endLocation: form.endLocation.trim(),
        startOdometer,
        ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
      });

      setModalOpen(false);
      setForm(emptyForm);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create trip.');
    } finally {
      setSaving(false);
    }
  }

  const createdCount = trips.filter((trip) => trip.status === 'CREATED').length;
  const inProgressCount = trips.filter((trip) => trip.status === 'IN_PROGRESS').length;
  const completedCount = trips.filter((trip) => trip.status === 'COMPLETED').length;
  const cancelledCount = trips.filter((trip) => trip.status === 'CANCELLED').length;

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="flex min-h-20 items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8">
        <div>
          <Link
            href="/dashboard"
            className="text-xs font-medium text-blue-600 hover:underline"
          >
            ← Dashboard
          </Link>
          <h1 className="mt-1 text-xl font-bold text-slate-900">Trips</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-slate-500 sm:block">{user.name}</span>
          <button
            onClick={openCreate}
            disabled={availableDrivers.length === 0 || vehicles.length === 0}
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            + Create trip
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8">
        <div className="mb-7">
          <h2 className="text-2xl font-bold text-slate-900">Trip management</h2>
          <p className="mt-1 text-sm text-slate-500">
            Create trips, monitor progress and review completed journeys.
          </p>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[
            ['Total trips', trips.length, 'text-slate-900'],
            ['Created', createdCount, 'text-amber-700'],
            ['In progress', inProgressCount, 'text-blue-700'],
            ['Completed', completedCount, 'text-emerald-700'],
            ['Cancelled', cancelledCount, 'text-red-700'],
          ].map(([label, value, color]) => (
            <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">{label}</p>
              <p className={`mt-2 text-3xl font-bold ${color}`}>{value}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search trip, driver, vehicle or route..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 sm:max-w-md"
            />
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
            >
              <option value="ALL">All statuses</option>
              <option value="CREATED">Created</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          {error && (
            <div className="m-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
              <button onClick={() => void loadData()} className="ml-2 font-semibold underline">
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">Loading trips...</div>
          ) : filteredTrips.length === 0 ? (
            <div className="p-12 text-center">
              <p className="font-semibold text-slate-700">
                {trips.length === 0 ? 'No trips created yet' : 'No matching trips'}
              </p>
              <p className="mt-2 text-sm text-slate-500">
                {trips.length === 0
                  ? 'Create your first trip to get started.'
                  : 'Try changing your search or status filter.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Trip</th>
                    <th className="px-5 py-4">Driver</th>
                    <th className="px-5 py-4">Vehicle</th>
                    <th className="px-5 py-4">Route</th>
                    <th className="px-5 py-4">Distance</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTrips.map((trip) => (
                    <tr key={trip.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-5 py-4">
                        <p className="font-semibold text-slate-900">{trip.tripNumber}</p>
                        <p className="mt-1 text-xs text-slate-400">{formatDate(trip.createdAt)}</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <p className="font-medium text-slate-800">{trip.driver.user.name}</p>
                        <p className="mt-1 text-xs text-slate-500">{trip.driver.user.phone || '—'}</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                        {trip.vehicle.registrationNumber}
                      </td>
                      <td className="min-w-48 px-5 py-4">
                        <p className="text-slate-700">{trip.startLocation}</p>
                        <p className="mt-1 text-xs text-slate-400">to {trip.endLocation}</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                        {trip.totalDistanceKm == null
                          ? '—'
                          : `${formatNumber(trip.totalDistanceKm)} km`}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(trip.status)}`}>
                          {trip.status.replaceAll('_', ' ')}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <button
                          onClick={() => setSelectedTrip(trip)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-t border-slate-100 px-5 py-4 text-xs text-slate-400">
            Showing {filteredTrips.length} of {trips.length} trips
          </div>
        </div>
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Create trip</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Assign an active driver and available vehicle.
                </p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <form onSubmit={createTrip} className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Driver *
                  <select
                    required
                    value={form.driverId}
                    onChange={(event) => updateField('driverId', event.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select active driver</option>
                    {availableDrivers.map((driver) => (
                      <option key={driver.id} value={driver.id}>
                        {driver.user.name} — {driver.user.phone}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-sm font-medium text-slate-700">
                  Vehicle *
                  <select
                    required
                    value={form.vehicleId}
                    onChange={(event) => selectVehicle(event.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select available vehicle</option>
                    {vehicles.map((vehicle) => (
                      <option key={vehicle.id} value={vehicle.id}>
                        {vehicle.registrationNumber}
                        {vehicle.make || vehicle.model
                          ? ` — ${[vehicle.make, vehicle.model].filter(Boolean).join(' ')}`
                          : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-sm font-medium text-slate-700">
                  Start location *
                  <input
                    required
                    maxLength={200}
                    value={form.startLocation}
                    onChange={(event) => updateField('startLocation', event.target.value)}
                    className={inputClass}
                    placeholder="e.g. Bengaluru"
                  />
                </label>

                <label className="text-sm font-medium text-slate-700">
                  Destination *
                  <input
                    required
                    maxLength={200}
                    value={form.endLocation}
                    onChange={(event) => updateField('endLocation', event.target.value)}
                    className={inputClass}
                    placeholder="e.g. Chennai"
                  />
                </label>

                <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                  Starting odometer (km) *
                  <input
                    required
                    type="number"
                    min={0}
                    step="any"
                    value={form.startOdometer}
                    onChange={(event) => updateField('startOdometer', event.target.value)}
                    className={inputClass}
                    placeholder="Select a vehicle to load its current odometer"
                  />
                  <span className="mt-1 block text-xs font-normal text-slate-400">
                    Must not be lower than the selected vehicle&apos;s current odometer.
                  </span>
                </label>

                <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                  Notes
                  <textarea
                    maxLength={2000}
                    rows={3}
                    value={form.notes}
                    onChange={(event) => updateField('notes', event.target.value)}
                    className={inputClass}
                    placeholder="Optional trip instructions or notes"
                  />
                </label>
              </div>

              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {formError}
                </div>
              )}

              {availableDrivers.length === 0 && (
                <p className="text-xs text-amber-700">
                  No eligible drivers available. Drivers must be active and not have an existing created or in-progress trip.
                </p>
              )}

              {vehicles.length === 0 && (
                <p className="text-xs text-amber-700">
                  No available vehicles. Vehicles must be active and not assigned to an active trip.
                </p>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || availableDrivers.length === 0 || vehicles.length === 0}
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Creating...' : 'Create trip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedTrip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{selectedTrip.tripNumber}</h2>
                <span className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(selectedTrip.status)}`}>
                  {selectedTrip.status.replaceAll('_', ' ')}
                </span>
              </div>
              <button
                onClick={() => setSelectedTrip(null)}
                className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="grid gap-5 p-5 sm:grid-cols-2">
              {[
                ['Driver', selectedTrip.driver.user.name],
                ['Driver phone', selectedTrip.driver.user.phone || '—'],
                ['Vehicle', selectedTrip.vehicle.registrationNumber],
                ['Start location', selectedTrip.startLocation],
                ['Destination', selectedTrip.endLocation],
                ['Starting odometer', `${formatNumber(selectedTrip.startOdometer)} km`],
                ['Ending odometer', selectedTrip.endOdometer == null ? '—' : `${formatNumber(selectedTrip.endOdometer)} km`],
                ['Total distance', selectedTrip.totalDistanceKm == null ? '—' : `${formatNumber(selectedTrip.totalDistanceKm)} km`],
                ['Created', formatDate(selectedTrip.createdAt)],
                ['Started', formatDate(selectedTrip.startedAt)],
                ['Completed', formatDate(selectedTrip.completedAt)],
                ['Created by', selectedTrip.createdBy?.name || '—'],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">{value}</p>
                </div>
              ))}
              {selectedTrip.notes && (
                <div className="sm:col-span-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{selectedTrip.notes}</p>
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-100 p-5">
              <button
                onClick={() => setSelectedTrip(null)}
                className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
