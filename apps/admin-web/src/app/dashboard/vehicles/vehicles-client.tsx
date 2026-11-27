'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { AdminUser } from '@/lib/server/auth';

type VehicleStatus = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE';

type DriverOption = {
  id: string;
  status: string;
  user: {
    name: string;
    phone: string;
    status: string;
  };
};

type Vehicle = {
  id: string;
  registrationNumber: string;
  make: string | null;
  model: string | null;
  year: number | null;
  capacityKg: number | string | null;
  currentOdometer: number | string;
  status: VehicleStatus;
  assignedDriverId?: string | null;
  assignedDriver?: {
    id: string;
    user: {
      name: string;
      phone: string;
    };
  } | null;
  createdAt: string;
};

type VehicleForm = {
  registrationNumber: string;
  make: string;
  model: string;
  year: string;
  capacityKg: string;
  currentOdometer: string;
  assignedDriverId: string;
  status: VehicleStatus;
};

const emptyForm: VehicleForm = {
  registrationNumber: '',
  make: '',
  model: '',
  year: '',
  capacityKg: '',
  currentOdometer: '0',
  assignedDriverId: '',
  status: 'ACTIVE',
};

const inputClass =
  'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

function statusStyle(status: string) {
  if (status === 'ACTIVE') return 'bg-emerald-50 text-emerald-700';
  if (status === 'MAINTENANCE') return 'bg-amber-50 text-amber-700';
  return 'bg-slate-100 text-slate-600';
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

export default function VehiclesClient({ user }: { user: AdminUser }) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [form, setForm] = useState<VehicleForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadData = useCallback(async () => {
    setError('');

    try {
      const [vehicleResult, driverResult] = await Promise.all([
        apiRequest('vehicles'),
        apiRequest('drivers'),
      ]);

      setVehicles(unwrapRows<Vehicle>(vehicleResult));
      setDrivers(unwrapRows<DriverOption>(driverResult));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load vehicles.');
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

  const availableDrivers = useMemo(
    () =>
      drivers.filter(
        (driver) =>
          driver.status === 'ACTIVE' && driver.user.status === 'ACTIVE',
      ),
    [drivers],
  );

  const filteredVehicles = useMemo(() => {
    const query = search.trim().toLowerCase();

    return vehicles.filter((vehicle) => {
      const matchesStatus = filter === 'ALL' || vehicle.status === filter;

      const matchesSearch =
        !query ||
        [
          vehicle.registrationNumber,
          vehicle.make || '',
          vehicle.model || '',
          vehicle.assignedDriver?.user.name || '',
        ].some((value) => value.toLowerCase().includes(query));

      return matchesStatus && matchesSearch;
    });
  }, [vehicles, search, filter]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(vehicle: Vehicle) {
    setEditing(vehicle);
    setForm({
      registrationNumber: vehicle.registrationNumber,
      make: vehicle.make || '',
      model: vehicle.model || '',
      year: vehicle.year == null ? '' : String(vehicle.year),
      capacityKg: vehicle.capacityKg == null ? '' : String(vehicle.capacityKg),
      currentOdometer: String(vehicle.currentOdometer ?? 0),
      assignedDriverId: vehicle.assignedDriver?.id || vehicle.assignedDriverId || '',
      status: vehicle.status,
    });
    setFormError('');
    setModalOpen(true);
  }

  function updateField<K extends keyof VehicleForm>(
    field: K,
    value: VehicleForm[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function saveVehicle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');

    const registrationNumber = form.registrationNumber.trim().toUpperCase();

    if (!registrationNumber) {
      setFormError('Registration number is required.');
      return;
    }

    const year = form.year.trim() ? Number(form.year) : undefined;
    const capacityKg = form.capacityKg.trim()
      ? Number(form.capacityKg)
      : undefined;
    const currentOdometer = form.currentOdometer.trim()
      ? Number(form.currentOdometer)
      : 0;

    if (
      year !== undefined &&
      (!Number.isInteger(year) ||
        year < 1900 ||
        year > new Date().getFullYear() + 1)
    ) {
      setFormError('Enter a valid vehicle year.');
      return;
    }

    if (
      (capacityKg !== undefined &&
        (!Number.isFinite(capacityKg) || capacityKg < 0)) ||
      !Number.isFinite(currentOdometer) ||
      currentOdometer < 0
    ) {
      setFormError('Capacity and odometer must be valid non-negative numbers.');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        registrationNumber,
        make: form.make.trim() || undefined,
        model: form.model.trim() || undefined,
        year,
        capacityKg,
        currentOdometer,
        assignedDriverId: form.assignedDriverId || null,
        ...(editing ? { status: form.status } : {}),
      };

      if (editing) {
        await apiRequest(`vehicles/${editing.id}`, 'PATCH', payload);
      } else {
        await apiRequest('vehicles', 'POST', payload);
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save vehicle.');
    } finally {
      setSaving(false);
    }
  }

  const activeCount = vehicles.filter((vehicle) => vehicle.status === 'ACTIVE').length;
  const inactiveCount = vehicles.filter((vehicle) => vehicle.status === 'INACTIVE').length;
  const maintenanceCount = vehicles.filter((vehicle) => vehicle.status === 'MAINTENANCE').length;

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="flex min-h-20 items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8">
        <div>
          <Link href="/dashboard" className="text-xs font-medium text-blue-600 hover:underline">
            ← Dashboard
          </Link>
          <h1 className="mt-1 text-xl font-bold text-slate-900">Vehicles</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-slate-500 sm:block">{user.name}</span>
          <button
            onClick={openCreate}
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            + Add vehicle
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-[1400px] px-5 py-8 sm:px-8">
        <div className="mb-7">
          <h2 className="text-2xl font-bold text-slate-900">Vehicle management</h2>
          <p className="mt-1 text-sm text-slate-500">
            Manage fleet details, availability and driver assignments.
          </p>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          {[
            ['Total vehicles', vehicles.length, 'text-slate-900'],
            ['Active', activeCount, 'text-emerald-700'],
            ['Inactive / Maintenance', inactiveCount + maintenanceCount, 'text-amber-700'],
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
              placeholder="Search registration, make, model or driver..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 sm:max-w-md"
            />
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="MAINTENANCE">Maintenance</option>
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
            <div className="p-12 text-center text-sm text-slate-500">Loading vehicles...</div>
          ) : filteredVehicles.length === 0 ? (
            <div className="p-12 text-center">
              <p className="font-semibold text-slate-700">
                {vehicles.length === 0 ? 'No vehicles added yet' : 'No matching vehicles'}
              </p>
              <p className="mt-2 text-sm text-slate-500">
                {vehicles.length === 0
                  ? 'Add your first vehicle to get started.'
                  : 'Try changing your search or status filter.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Vehicle</th>
                    <th className="px-5 py-4">Year</th>
                    <th className="px-5 py-4">Capacity</th>
                    <th className="px-5 py-4">Odometer</th>
                    <th className="px-5 py-4">Assigned driver</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredVehicles.map((vehicle) => (
                    <tr key={vehicle.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-5 py-4">
                        <p className="font-semibold text-slate-900">{vehicle.registrationNumber}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {[vehicle.make, vehicle.model].filter(Boolean).join(' ') || '—'}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700">{vehicle.year || '—'}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                        {vehicle.capacityKg == null ? '—' : `${Number(vehicle.capacityKg).toLocaleString('en-IN')} kg`}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                        {Number(vehicle.currentOdometer).toLocaleString('en-IN')} km
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                        {vehicle.assignedDriver?.user.name || 'Unassigned'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(vehicle.status)}`}>
                          {vehicle.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <button
                          onClick={() => openEdit(vehicle)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-t border-slate-100 px-5 py-4 text-xs text-slate-400">
            Showing {filteredVehicles.length} of {vehicles.length} vehicles
          </div>
        </div>
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editing ? 'Edit vehicle' : 'Add vehicle'}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Enter vehicle details and optionally assign an active driver.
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

            <form onSubmit={saveVehicle} className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Registration number *
                  <input
                    required
                    maxLength={20}
                    value={form.registrationNumber}
                    onChange={(e) => updateField('registrationNumber', e.target.value.toUpperCase())}
                    className={inputClass}
                    placeholder="KA01AB1234"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Make
                  <input maxLength={80} value={form.make} onChange={(e) => updateField('make', e.target.value)} className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Model
                  <input maxLength={80} value={form.model} onChange={(e) => updateField('model', e.target.value)} className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Year
                  <input type="number" min={1900} max={new Date().getFullYear() + 1} step={1} value={form.year} onChange={(e) => updateField('year', e.target.value)} className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Capacity (kg)
                  <input type="number" min={0} step="any" value={form.capacityKg} onChange={(e) => updateField('capacityKg', e.target.value)} className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Current odometer (km)
                  <input type="number" min={0} step="any" value={form.currentOdometer} onChange={(e) => updateField('currentOdometer', e.target.value)} className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                  Assign driver
                  <select
                    value={form.assignedDriverId}
                    onChange={(e) => updateField('assignedDriverId', e.target.value)}
                    className={inputClass}
                  >
                    <option value="">No driver assigned</option>
                    {availableDrivers.map((driver) => (
                      <option key={driver.id} value={driver.id}>
                        {driver.user.name} — {driver.user.phone}
                      </option>
                    ))}
                    {editing?.assignedDriver &&
                      !availableDrivers.some((driver) => driver.id === editing.assignedDriver?.id) && (
                        <option value={editing.assignedDriver.id}>
                          {editing.assignedDriver.user.name} — current assignment
                        </option>
                      )}
                  </select>
                  <span className="mt-1 block text-xs font-normal text-slate-400">
                    Only active drivers can be newly assigned.
                  </span>
                </label>
                {editing && (
                  <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                    Vehicle status
                    <select
                      value={form.status}
                      onChange={(e) => updateField('status', e.target.value as VehicleStatus)}
                      className={inputClass}
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                      <option value="MAINTENANCE">Maintenance</option>
                    </select>
                  </label>
                )}
              </div>

              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {formError}
                </div>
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
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editing ? 'Save changes' : 'Create vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
