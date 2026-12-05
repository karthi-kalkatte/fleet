'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AdminUser } from '@/lib/server/auth';
import {
  DataTable, EmptyState, ErrorBanner, Field, Modal, PageHeader, Paginator, Pill, SearchInput,
  Skeleton, StatTile, SvgIcon, inputClass, primaryButton, ghostButton, headerButton, usePagination,
} from '@/components/ui';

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
  const router = useRouter();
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
  const vehiclePage = usePagination(filteredVehicles, 25);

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
    <section className="ft-page-enter mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Fleet operations"
        title="Vehicle management"
        description="Manage fleet details, availability and driver assignments."
        icon={<SvgIcon paths={["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"]} />}
        action={<button onClick={openCreate} className={headerButton}>+ Add vehicle</button>}
      />

      <ErrorBanner message={error} onRetry={() => void loadData()} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Total vehicles"
          value={vehicles.length}
          hint="Registered in your fleet"
          icon={<SvgIcon paths={["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3", "M16 18a1.5 1.5 0 1 0 0 3"]} />}
        />
        <StatTile
          label="Active"
          value={activeCount}
          tone="green"
          hint="On road and available"
          icon={<SvgIcon paths={["M20 6 9 17l-5-5"]} />}
        />
        <StatTile
          label="Inactive / Maintenance"
          value={inactiveCount + maintenanceCount}
          tone="amber"
          hint={`${maintenanceCount} in maintenance`}
          icon={<SvgIcon paths={["M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 12l-2-2 2.7-3.7Z"]} />}
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
          <div>
            <h2 className="font-bold text-slate-900">Vehicle directory</h2>
            <p className="mt-0.5 text-xs text-slate-400">Search and manage your fleet vehicles</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Registration, make, model, driver…"
              className="w-full sm:w-[300px]"
            />
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="MAINTENANCE">Maintenance</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-6">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : filteredVehicles.length === 0 ? (
          <EmptyState
            title={vehicles.length === 0 ? 'No vehicles added yet' : 'No matching vehicles'}
            hint={vehicles.length === 0 ? 'Add your first vehicle to get started.' : 'Try changing your search or status filter.'}
            action={vehicles.length === 0 ? <button onClick={openCreate} className={primaryButton}>+ Add first vehicle</button> : undefined}
            icon={<SvgIcon paths={["M3 7h12l3 4v7H3z", "M15 7v4h3"]} size={22} />}
          />
        ) : (
          <DataTable head={['Vehicle', 'Year', 'Capacity', 'Odometer', 'Driver', 'Status', '']}>
            {vehiclePage.slice.map((vehicle) => (
              <tr key={vehicle.id} onClick={() => router.push(`/dashboard/vehicles/${vehicle.id}`)} className="cursor-pointer transition hover:bg-blue-50/40">
                <td className="px-5 py-4 sm:pl-6">
                  <p className="font-semibold text-slate-900">{vehicle.registrationNumber}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{[vehicle.make, vehicle.model].filter(Boolean).join(' ') || '—'}</p>
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-slate-700">{vehicle.year || '—'}</td>
                <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                  {vehicle.capacityKg == null ? '—' : `${Number(vehicle.capacityKg).toLocaleString('en-IN')} kg`}
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                  {Number(vehicle.currentOdometer).toLocaleString('en-IN')} km
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                  {vehicle.assignedDriver?.user.name ?? <span className="text-slate-400">Unassigned</span>}
                </td>
                <td className="whitespace-nowrap px-5 py-4">
                  <Pill
                    tone={vehicle.status === 'ACTIVE' ? 'green' : vehicle.status === 'MAINTENANCE' ? 'amber' : 'slate'}
                    dot
                  >
                    {vehicle.status}
                  </Pill>
                </td>
                <td className="px-5 py-4 sm:pr-6 text-right">
                  <div className="flex justify-end gap-2">
                    <button onClick={(e) => { e.stopPropagation(); openEdit(vehicle); }} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
                      Edit
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        )}

        <Paginator page={vehiclePage.page} totalPages={vehiclePage.totalPages} total={vehiclePage.total} pageSize={25} onPage={vehiclePage.setPage} />
      </div>

      {modalOpen && (
        <Modal
          wide
          title={editing ? 'Edit vehicle' : 'Add vehicle'}
          subtitle="Enter vehicle details and optionally assign an active driver."
          onClose={() => setModalOpen(false)}
          icon={<SvgIcon paths={["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3", "M16 18a1.5 1.5 0 1 0 0 3"]} />}
          footer={
            <>
              <button type="button" onClick={() => setModalOpen(false)} className={ghostButton}>Cancel</button>
              <button type="submit" form="vehicle-form" disabled={saving} className={primaryButton}>
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Create vehicle'}
              </button>
            </>
          }
        >
          <form id="vehicle-form" onSubmit={saveVehicle} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Registration number *">
                <input required maxLength={20} value={form.registrationNumber} onChange={(e) => updateField('registrationNumber', e.target.value.toUpperCase())} className={inputClass} placeholder="KA01AB1234" />
              </Field>
              <Field label="Make">
                <input maxLength={80} value={form.make} onChange={(e) => updateField('make', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Model">
                <input maxLength={80} value={form.model} onChange={(e) => updateField('model', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Year">
                <input type="number" min={1900} max={new Date().getFullYear() + 1} step={1} value={form.year} onChange={(e) => updateField('year', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Capacity (kg)">
                <input type="number" min={0} step="any" value={form.capacityKg} onChange={(e) => updateField('capacityKg', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Current odometer (km)">
                <input type="number" min={0} step="any" value={form.currentOdometer} onChange={(e) => updateField('currentOdometer', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Assign driver" className="sm:col-span-2" hint="Only active drivers can be newly assigned.">
                <select value={form.assignedDriverId} onChange={(e) => updateField('assignedDriverId', e.target.value)} className={inputClass}>
                  <option value="">No driver assigned</option>
                  {availableDrivers.map((driver) => (
                    <option key={driver.id} value={driver.id}>{driver.user.name} — {driver.user.phone}</option>
                  ))}
                  {editing?.assignedDriver && !availableDrivers.some((d) => d.id === editing.assignedDriver?.id) && (
                    <option value={editing.assignedDriver.id}>{editing.assignedDriver.user.name} — current assignment</option>
                  )}
                </select>
              </Field>
              {editing && (
                <Field label="Vehicle status" className="sm:col-span-2">
                  <select value={form.status} onChange={(e) => updateField('status', e.target.value as VehicleStatus)} className={inputClass}>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="MAINTENANCE">Maintenance</option>
                  </select>
                </Field>
              )}
            </div>
            <ErrorBanner message={formError} />
          </form>
        </Modal>
      )}
    </section>
  );
}
