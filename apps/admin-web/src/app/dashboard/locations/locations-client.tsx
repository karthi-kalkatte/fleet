'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Card, EmptyState, ErrorBanner, Modal, PageHeader, SearchInput, Skeleton, SvgIcon, dangerButton, headerButton, inputClass, primaryButton } from '@/components/ui';

type Location = { id: string; name: string; createdAt: string };
type VehicleRef = { id: string; registrationNumber: string; make: string | null; model: string | null; status: string };
type RouteRef = { id: string; bookingNumber: string; pickupLocation: string; dropLocation: string; scheduledStart: string; status: string };
type Assignments = { vehicles: VehicleRef[]; routes: RouteRef[] };
type Unassigned = { vehicles: VehicleRef[]; routes: RouteRef[] };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/backend/${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

function vehicleLabel(v: VehicleRef) {
  return [v.registrationNumber, v.make, v.model].filter(Boolean).join(' · ');
}

function routeLabel(r: RouteRef) {
  return `${r.bookingNumber} · ${r.pickupLocation} → ${r.dropLocation}`;
}

function LocationPanel({ locationId }: { locationId: string }) {
  const [data, setData] = useState<Assignments | null>(null);
  const [error, setError] = useState('');
  const [picker, setPicker] = useState<'vehicle' | 'route' | null>(null);
  const [options, setOptions] = useState<Unassigned | null>(null);
  const [selected, setSelected] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api<Assignments>(`locations/${locationId}/assignments`));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load assignments');
    }
  }, [locationId]);

  useEffect(() => { void load(); }, [load]);

  async function openPicker(kind: 'vehicle' | 'route') {
    setPicker(kind);
    setSelected('');
    setError('');
    try {
      setOptions(await api<Unassigned>('locations/unassigned'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load options');
    }
  }

  async function assign(e: React.FormEvent) {
    e.preventDefault();
    if (!picker || !selected) return;
    setSaving(true);
    setError('');
    try {
      await api(`locations/${locationId}/${picker === 'vehicle' ? 'vehicles' : 'routes'}`, {
        method: 'POST',
        body: JSON.stringify(picker === 'vehicle' ? { vehicleId: selected } : { bookingId: selected }),
      });
      setPicker(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign');
    } finally {
      setSaving(false);
    }
  }

  async function unassign(kind: 'vehicles' | 'routes', id: string) {
    setError('');
    try {
      await api(`locations/${locationId}/${kind}/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unassign');
    }
  }

  const pickerOptions = picker === 'vehicle' ? options?.vehicles ?? [] : options?.routes ?? [];

  return (
    <div className="space-y-4 bg-slate-50/60 px-5 py-4">
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!data ? (
        <Skeleton className="h-16 rounded-lg" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Vehicles here</p>
              <button type="button" onClick={() => openPicker('vehicle')} className="text-xs font-semibold text-blue-600 hover:underline">
                + Assign vehicle
              </button>
            </div>
            {data.vehicles.length === 0 ? (
              <p className="text-sm text-slate-400">No vehicles assigned.</p>
            ) : (
              <ul className="space-y-1.5">
                {data.vehicles.map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-slate-200">
                    <span className="truncate text-slate-700">{vehicleLabel(v)}</span>
                    <button type="button" onClick={() => unassign('vehicles', v.id)} className="shrink-0 text-xs font-medium text-red-600 hover:underline">
                      Unassign
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Routes from here</p>
              <button type="button" onClick={() => openPicker('route')} className="text-xs font-semibold text-blue-600 hover:underline">
                + Assign route
              </button>
            </div>
            {data.routes.length === 0 ? (
              <p className="text-sm text-slate-400">No routes assigned.</p>
            ) : (
              <ul className="space-y-1.5">
                {data.routes.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-slate-200">
                    <span className="truncate text-slate-700">{routeLabel(r)}</span>
                    <button type="button" onClick={() => unassign('routes', r.id)} className="shrink-0 text-xs font-medium text-red-600 hover:underline">
                      Unassign
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {picker && (
        <Modal
          onClose={() => setPicker(null)}
          title={picker === 'vehicle' ? 'Assign vehicle' : 'Assign route'}
          footer={
            <button type="submit" form="assign-form" disabled={saving || !selected} className={primaryButton}>
              {saving ? 'Assigning…' : 'Assign'}
            </button>
          }
        >
          <form id="assign-form" onSubmit={assign} className="space-y-3">
            {!options ? (
              <Skeleton className="h-10 rounded-lg" />
            ) : pickerOptions.length === 0 ? (
              <p className="text-sm text-slate-500">
                {picker === 'vehicle' ? 'Every vehicle already has a location.' : 'No unassigned requested routes.'}
              </p>
            ) : (
              <select className={inputClass} value={selected} onChange={(e) => setSelected(e.target.value)} required>
                <option value="" disabled>
                  Choose {picker === 'vehicle' ? 'a vehicle' : 'a route'}
                </option>
                {pickerOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {'registrationNumber' in o ? vehicleLabel(o as VehicleRef) : routeLabel(o as RouteRef)}
                  </option>
                ))}
              </select>
            )}
          </form>
        </Modal>
      )}
    </div>
  );
}

export default function LocationsClient() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Location | null>(null);
  const [deleting, setDeleting] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setLocations(await api<Location[]>('locations'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load locations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (addOpen) setTimeout(() => inputRef.current?.focus(), 80); }, [addOpen]);

  const filtered = locations.filter((l) =>
    !search.trim() || l.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const name = addName.trim();
    if (!name) return;
    setAdding(true);
    setAddError('');
    try {
      const loc = await api<Location>('locations', {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
      setLocations((prev) => [...prev, loc].sort((a, b) => a.name.localeCompare(b.name)));
      setAddName('');
      setAddOpen(false);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to add location');
    } finally {
      setAdding(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`locations/${deleteTarget.id}`, { method: 'DELETE' });
      setLocations((prev) => prev.filter((l) => l.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete location');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="ft-page-enter mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Settings"
        title="Locations"
        description="Hubs and depots. Assign vehicles and routes to a location so partners and dispatchers can see what is available there."
        icon={<SvgIcon paths={['M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z', 'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z']} size={24} />}
        action={
          <button type="button" onClick={() => setAddOpen(true)} className={headerButton}>
            + Add location
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={load} />

      <Card>
        <div className="p-4">
          <SearchInput value={search} onChange={setSearch} placeholder="Search locations…" className="w-full" />
        </div>

        {loading ? (
          <div className="space-y-3 p-4 pt-0">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title={search ? 'No matching locations' : 'No locations yet'}
            hint={search ? 'Try a different search.' : 'Add locations so drivers can quickly pick them when starting a trip.'}
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {filtered.map((loc) => {
              const expanded = expandedId === loc.id;
              return (
                <li key={loc.id}>
                  <div className="flex items-center justify-between gap-3 px-5 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : loc.id)}
                      aria-expanded={expanded}
                      className="flex min-w-0 items-center gap-3 text-left"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
                        <SvgIcon paths={['M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z', 'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z']} size={15} />
                      </span>
                      <span className="truncate font-medium text-slate-800">{loc.name}</span>
                      <span className="text-xs text-slate-400">{expanded ? 'Hide' : 'Manage'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(loc)}
                      className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 transition"
                    >
                      Remove
                    </button>
                  </div>
                  {expanded && <LocationPanel locationId={loc.id} />}
                </li>
              );
            })}
          </ul>
        )}

        <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
          {locations.length} location{locations.length !== 1 ? 's' : ''} total
        </div>
      </Card>

      {addOpen && (
        <Modal
          onClose={() => { setAddOpen(false); setAddName(''); setAddError(''); }}
          title="Add location"
          footer={
            <button type="submit" form="add-location-form" disabled={adding} className={primaryButton}>
              {adding ? 'Adding…' : 'Add location'}
            </button>
          }
        >
          <form id="add-location-form" onSubmit={handleAdd} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Location name</label>
              <input
                ref={inputRef}
                className={inputClass}
                placeholder="e.g. Mumbai Port, Delhi Depot"
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                required
              />
              <p className="mt-1.5 text-xs text-slate-500">Use clear, recognisable names drivers will understand.</p>
            </div>
            {addError && <p className="text-sm text-red-600">{addError}</p>}
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <Modal
          onClose={() => setDeleteTarget(null)}
          title="Remove location"
          footer={
            <button type="button" onClick={handleDelete} disabled={deleting} className={dangerButton}>
              {deleting ? 'Removing…' : 'Remove'}
            </button>
          }
        >
          <p className="text-sm text-slate-600">
            Remove <span className="font-semibold text-slate-900">{deleteTarget.name}</span>?
            Its vehicles and routes will become unassigned, but they are not deleted.
          </p>
        </Modal>
      )}
    </section>
  );
}
