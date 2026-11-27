'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { AdminUser } from '@/lib/server/auth';

type Driver = {
  id: string;
  employeeCode: string;
  licenseNumber: string;
  licenseExpiry: string;
  emergencyContact: string | null;
  address: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  createdAt: string;
  user: {
    id: string;
    name: string;
    phone: string;
    status: string;
  };
};

type DriverForm = {
  name: string;
  phone: string;
  employeeCode: string;
  licenseNumber: string;
  licenseExpiry: string;
  emergencyContact: string;
  address: string;
  status: Driver['status'];
};

const emptyForm: DriverForm = {
  name: '',
  phone: '',
  employeeCode: '',
  licenseNumber: '',
  licenseExpiry: '',
  emergencyContact: '',
  address: '',
  status: 'ACTIVE',
};

const inputClass =
  'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

function statusStyle(status: string) {
  if (status === 'ACTIVE') return 'bg-emerald-50 text-emerald-700';
  if (status === 'INACTIVE') return 'bg-slate-100 text-slate-600';
  return 'bg-red-50 text-red-700';
}

function getErrorMessage(body: unknown): string {
  if (
    body &&
    typeof body === 'object' &&
    'message' in body
  ) {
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

export default function DriversClient({ user }: { user: AdminUser }) {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Driver | null>(null);
  const [form, setForm] = useState<DriverForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadDrivers = useCallback(async () => {
    setError('');

    try {
      const result = await apiRequest('drivers');
      const rows = Array.isArray(result) ? result : result?.data;

      if (!Array.isArray(rows)) {
        throw new Error('Unexpected response from the drivers API.');
      }

      setDrivers(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load drivers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (!cancelled) void loadDrivers();
    });

    return () => {
      cancelled = true;
    };
  }, [loadDrivers]);

  const filteredDrivers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return drivers.filter((driver) => {
      const matchesStatus = filter === 'ALL' || driver.status === filter;

      const matchesSearch =
        !query ||
        [
          driver.user.name,
          driver.user.phone,
          driver.employeeCode,
          driver.licenseNumber,
        ].some((value) => value.toLowerCase().includes(query));

      return matchesStatus && matchesSearch;
    });
  }, [drivers, search, filter]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(driver: Driver) {
    setEditing(driver);
    setForm({
      name: driver.user.name,
      phone: driver.user.phone,
      employeeCode: driver.employeeCode,
      licenseNumber: driver.licenseNumber,
      licenseExpiry: driver.licenseExpiry.slice(0, 10),
      emergencyContact: driver.emergencyContact || '',
      address: driver.address || '',
      status: driver.status,
    });
    setFormError('');
    setModalOpen(true);
  }

  function updateField<K extends keyof DriverForm>(
    field: K,
    value: DriverForm[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function saveDriver(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');

    if (!/^[6-9]\d{9}$/.test(form.phone)) {
      setFormError('Enter a valid 10-digit Indian mobile number.');
      return;
    }

    if (!form.licenseExpiry || form.licenseExpiry < new Date().toISOString().slice(0, 10)) {
      setFormError('Licence expiry must be today or a future date.');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        employeeCode: form.employeeCode.trim(),
        licenseNumber: form.licenseNumber.trim(),
        licenseExpiry: new Date(`${form.licenseExpiry}T00:00:00.000Z`).toISOString(),
        emergencyContact: form.emergencyContact.trim() || undefined,
        address: form.address.trim() || undefined,
        ...(editing ? { status: form.status } : {}),
      };

      if (editing) {
        await apiRequest(`drivers/${editing.id}`, 'PATCH', payload);
      } else {
        await apiRequest('drivers', 'POST', payload);
      }

      setModalOpen(false);
      await loadDrivers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save driver.');
    } finally {
      setSaving(false);
    }
  }

  const activeCount = drivers.filter((driver) => driver.status === 'ACTIVE').length;
  const inactiveCount = drivers.filter((driver) => driver.status === 'INACTIVE').length;
  const suspendedCount = drivers.filter((driver) => driver.status === 'SUSPENDED').length;

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="flex min-h-20 items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8">
        <div>
          <Link href="/dashboard" className="text-xs font-medium text-blue-600 hover:underline">
            ← Dashboard
          </Link>
          <h1 className="mt-1 text-xl font-bold text-slate-900">Drivers</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-slate-500 sm:block">{user.name}</span>
          <button
            onClick={openCreate}
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            + Add driver
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-[1400px] px-5 py-8 sm:px-8">
        <div className="mb-7">
          <h2 className="text-2xl font-bold text-slate-900">Driver management</h2>
          <p className="mt-1 text-sm text-slate-500">
            Manage driver profiles, contact details and licence information.
          </p>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          {[
            ['Total drivers', drivers.length, 'text-slate-900'],
            ['Active', activeCount, 'text-emerald-700'],
            ['Inactive / Suspended', inactiveCount + suspendedCount, 'text-amber-700'],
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
              placeholder="Search name, phone, employee code or licence..."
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
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>

          {error && (
            <div className="m-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
              <button onClick={() => void loadDrivers()} className="ml-2 font-semibold underline">
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">Loading drivers...</div>
          ) : filteredDrivers.length === 0 ? (
            <div className="p-12 text-center">
              <p className="font-semibold text-slate-700">
                {drivers.length === 0 ? 'No drivers added yet' : 'No matching drivers'}
              </p>
              <p className="mt-2 text-sm text-slate-500">
                {drivers.length === 0
                  ? 'Add your first driver to get started.'
                  : 'Try changing your search or status filter.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Driver</th>
                    <th className="px-5 py-4">Employee code</th>
                    <th className="px-5 py-4">Licence number</th>
                    <th className="px-5 py-4">Licence expiry</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDrivers.map((driver) => (
                    <tr key={driver.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-5 py-4">
                        <p className="font-semibold text-slate-900">{driver.user.name}</p>
                        <p className="mt-1 text-xs text-slate-500">{driver.user.phone}</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700">{driver.employeeCode}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700">{driver.licenseNumber}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                        {new Intl.DateTimeFormat('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        }).format(new Date(driver.licenseExpiry))}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(driver.status)}`}>
                          {driver.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <button
                          onClick={() => openEdit(driver)}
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
            Showing {filteredDrivers.length} of {drivers.length} drivers
          </div>
        </div>
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editing ? 'Edit driver' : 'Add driver'}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Enter the driver profile details below.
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

            <form onSubmit={saveDriver} className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Full name *
                  <input required maxLength={100} value={form.name} onChange={(e) => updateField('name', e.target.value)} className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Mobile number *
                  <input required inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} value={form.phone} onChange={(e) => updateField('phone', e.target.value)} className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Employee code *
                  <input required maxLength={50} value={form.employeeCode} onChange={(e) => updateField('employeeCode', e.target.value)} className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Licence number *
                  <input required maxLength={50} value={form.licenseNumber} onChange={(e) => updateField('licenseNumber', e.target.value)} className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Licence expiry *
                  <input required type="date" value={form.licenseExpiry} onChange={(e) => updateField('licenseExpiry', e.target.value)} className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Emergency contact
                  <input maxLength={20} value={form.emergencyContact} onChange={(e) => updateField('emergencyContact', e.target.value)} className={inputClass} />
                </label>
                {editing && (
                  <label className="text-sm font-medium text-slate-700">
                    Driver status
                    <select value={form.status} onChange={(e) => updateField('status', e.target.value as Driver['status'])} className={inputClass}>
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                      <option value="SUSPENDED">Suspended</option>
                    </select>
                  </label>
                )}
                <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                  Address
                  <textarea rows={3} maxLength={500} value={form.address} onChange={(e) => updateField('address', e.target.value)} className={inputClass} />
                </label>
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
                  {saving ? 'Saving...' : editing ? 'Save changes' : 'Create driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
