'use client';

import { useMemo, useState } from 'react';
import { api, rows, useResource } from '@/lib/api';
import { dateTime, humanize, inr, shortDate, toLocalInput } from '@/lib/format';
import {
  Card, DataTable, EmptyState, ErrorBanner, Field, Modal, PageHeader, Paginator, Pill, Skeleton, StatTile, SvgIcon, Tabs, headerButton,
  Tone, inputClass, primaryButton, ghostButton, usePagination,
} from '@/components/ui';

type Party = { id: string; name: string };
type Booking = {
  id: string;
  bookingNumber: string;
  pickupLocation: string;
  dropLocation: string;
  material: string | null;
  freightAmount: string | number;
  scheduledStart: string;
  scheduledEnd: string | null;
  status: string;
  customer: Party;
  vehicle: { id: string; registrationNumber: string } | null;
  driver: { id: string; user: { name: string } } | null;
  trip: { id: string; tripNumber: string; status: string } | null;
};
type Vehicle = { id: string; registrationNumber: string; make: string | null; model: string | null; status: string };
type Driver = { id: string; status: string; user: { name: string; status: string } };

type Schedule = {
  from: string;
  to: string;
  vehicles: Vehicle[];
  assigned: Booking[];
  unassigned: Booking[];
};

const statusTone: Record<string, Tone> = {
  REQUESTED: 'amber',
  SCHEDULED: 'blue',
  IN_TRANSIT: 'violet',
  DELIVERED: 'green',
  INVOICED: 'green',
  CANCELLED: 'slate',
};

const OPEN = ['REQUESTED', 'SCHEDULED', 'IN_TRANSIT'];

const blankForm = {
  customerId: '',
  pickupLocation: '',
  dropLocation: '',
  material: '',
  weightKg: '',
  freightAmount: '',
  scheduledStart: toLocalInput(new Date()),
  scheduledEnd: '',
  vehicleId: '',
  driverId: '',
  notes: '',
};

export default function BookingsClient() {
  const [view, setView] = useState<'list' | 'schedule'>('list');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const bookings = useResource<Booking[]>('bookings');
  const schedule = useResource<Schedule>(view === 'schedule' ? 'bookings/schedule' : null);
  const customers = useResource<Party[]>('customers');
  const vehicles = useResource<Vehicle[]>('vehicles');
  const drivers = useResource<Driver[]>('drivers');

  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(blankForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [assigning, setAssigning] = useState<Booking | null>(null);
  const [assignForm, setAssignForm] = useState({ vehicleId: '', driverId: '' });
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const all = useMemo(() => rows<Booking>(bookings.data), [bookings.data]);
  const filtered = all.filter((b) => statusFilter === 'ALL' || b.status === statusFilter);
  const bookingPage = usePagination(filtered, 25);
  const open = all.filter((b) => OPEN.includes(b.status));
  const freightOpen = open.reduce((s, b) => s + Number(b.freightAmount), 0);
  const unassignedCount = all.filter((b) => OPEN.includes(b.status) && !b.vehicle).length;

  function set<K extends keyof typeof blankForm>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function createBooking(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      await api('bookings', 'POST', {
        customerId: form.customerId,
        pickupLocation: form.pickupLocation.trim(),
        dropLocation: form.dropLocation.trim(),
        material: form.material.trim() || undefined,
        weightKg: form.weightKg ? Number(form.weightKg) : undefined,
        freightAmount: Number(form.freightAmount || 0),
        scheduledStart: new Date(form.scheduledStart).toISOString(),
        scheduledEnd: form.scheduledEnd ? new Date(form.scheduledEnd).toISOString() : undefined,
        vehicleId: form.vehicleId || undefined,
        driverId: form.driverId || undefined,
        notes: form.notes.trim() || undefined,
      });
      setCreating(false);
      setForm(blankForm);
      reloadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create booking.');
    } finally {
      setSaving(false);
    }
  }

  async function runAction(booking: Booking, path: string, method = 'POST', body?: unknown) {
    setBusyId(booking.id);
    setActionError('');
    try {
      await api(`bookings/${booking.id}${path}`, method, body);
      reloadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function submitAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!assigning) return;
    setFormError('');
    setSaving(true);
    try {
      await api(`bookings/${assigning.id}/assign`, 'POST', assignForm);
      setAssigning(null);
      reloadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not assign.');
    } finally {
      setSaving(false);
    }
  }

  function reloadAll() {
    bookings.reload();
    schedule.reload();
  }

  const activeDrivers = rows<Driver>(drivers.data).filter((d) => d.status === 'ACTIVE' && d.user.status === 'ACTIVE');
  const activeVehicles = rows<Vehicle>(vehicles.data).filter((v) => v.status === 'ACTIVE');

  return (
    <section className="ft-page-enter mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Commercial"
        title="Bookings & schedule"
        description="Take orders, plan which vehicle and driver run each one, then turn it into a trip."
        icon={<SvgIcon paths={["M8 2v4", "M16 2v4", "M3 10h18", "M5 4h14a2 2 0 0 1 2 2v13H3V6a2 2 0 0 1 2-2Z"]} size={24} />}
        action={
          <button onClick={() => { setForm(blankForm); setFormError(''); setCreating(true); }} className={headerButton}>
            + New booking
          </button>
        }
      />

      <ErrorBanner message={bookings.error || schedule.error} onRetry={reloadAll} />
      {actionError && <ErrorBanner message={actionError} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Open bookings"
          value={open.length}
          hint={`${inr(freightOpen)} freight value`}
          icon={<SvgIcon paths={["M8 2v4", "M16 2v4", "M3 10h18", "M5 4h14a2 2 0 0 1 2 2v13H3V6a2 2 0 0 1 2-2Z"]} />}
        />
        <StatTile
          label="Need a vehicle"
          value={unassignedCount}
          tone="amber"
          hint="Open and unassigned"
          icon={<SvgIcon paths={["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"]} />}
        />
        <StatTile
          label="Delivered"
          value={all.filter((b) => b.status === 'DELIVERED' || b.status === 'INVOICED').length}
          tone="green"
          hint="Ready to invoice or invoiced"
          icon={<SvgIcon paths={["M20 6 9 17l-5-5"]} />}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={view}
          onChange={setView}
          options={[
            { value: 'list', label: 'Bookings' },
            { value: 'schedule', label: 'Schedule' },
          ]}
        />
        {view === 'list' && (
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
            <option value="ALL">All statuses</option>
            {Object.keys(statusTone).map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </select>
        )}
      </div>

      {view === 'list' ? (
        <Card className="overflow-hidden" bodyClass="">
          {bookings.loading ? (
            <div className="space-y-3 p-6">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
          ) : filtered.length === 0 ? (
            <EmptyState title="No bookings" hint="Create a booking to plan a trip for a customer." />
          ) : (
            <DataTable head={['Booking', 'Customer', 'Route', 'Schedule', 'Assignment', 'Freight', 'Status', '']}>
              {bookingPage.slice.map((b) => {
                const canAssign = OPEN.includes(b.status) && !b.trip;
                return (
                  <tr key={b.id} onClick={() => { if (canAssign) { setAssigning(b); setAssignForm({ vehicleId: b.vehicle?.id ?? '', driverId: b.driver?.id ?? '' }); setFormError(''); } }} className={`align-top transition hover:bg-slate-50/70 ${canAssign ? 'cursor-pointer' : ''}`}>
                    <td className="px-5 py-4 sm:pl-6">
                      <p className="font-semibold text-slate-900">{b.bookingNumber}</p>
                      {b.material && <p className="mt-0.5 text-xs text-slate-400">{b.material}</p>}
                    </td>
                    <td className="px-5 py-4 text-slate-800">{b.customer.name}</td>
                    <td className="min-w-48 px-5 py-4">
                      <p className="text-slate-700">{b.pickupLocation}</p>
                      <p className="mt-0.5 text-xs text-slate-400">→ {b.dropLocation}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">{dateTime(b.scheduledStart)}</td>
                    <td className="px-5 py-4">
                      {b.vehicle ? (
                        <>
                          <p className="font-medium text-slate-800">{b.vehicle.registrationNumber}</p>
                          <p className="mt-0.5 text-xs text-slate-400">{b.driver?.user.name ?? 'No driver'}</p>
                        </>
                      ) : (
                        <Pill tone="amber">Unassigned</Pill>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-900">{inr(Number(b.freightAmount))}</td>
                    <td className="px-5 py-4"><Pill tone={statusTone[b.status] ?? 'slate'}>{humanize(b.status)}</Pill></td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex flex-col items-end gap-2 whitespace-nowrap text-xs font-semibold">
                        {canAssign && (
                          <button onClick={(e) => { e.stopPropagation(); setAssigning(b); setAssignForm({ vehicleId: b.vehicle?.id ?? '', driverId: b.driver?.id ?? '' }); setFormError(''); }} className="text-blue-700 hover:underline">
                            {b.vehicle ? 'Reassign' : 'Assign'}
                          </button>
                        )}
                        {canAssign && b.vehicle && b.driver && (
                          <button disabled={busyId === b.id} onClick={(e) => { e.stopPropagation(); void runAction(b, '/create-trip'); }} className="text-emerald-700 hover:underline disabled:opacity-50">
                            Create trip
                          </button>
                        )}
                        {b.trip && <span className="text-slate-500">{b.trip.tripNumber}</span>}
                        {OPEN.includes(b.status) && !(b.trip?.status === 'IN_PROGRESS') && (
                          <button disabled={busyId === b.id} onClick={(e) => { e.stopPropagation(); void runAction(b, '/cancel'); }} className="text-rose-600 hover:underline disabled:opacity-50">
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </DataTable>
          )}
          <Paginator page={bookingPage.page} totalPages={bookingPage.totalPages} total={bookingPage.total} pageSize={25} onPage={bookingPage.setPage} />
        </Card>
      ) : (
        <ScheduleView data={schedule.data} loading={schedule.loading} onAssign={(b) => { setAssigning(b); setAssignForm({ vehicleId: b.vehicle?.id ?? '', driverId: b.driver?.id ?? '' }); setFormError(''); }} />
      )}

      {creating && (
        <Modal
          wide
          title="New booking"
          subtitle="Vehicle and driver are optional. Add them now or assign later."
          onClose={() => setCreating(false)}
          footer={
            <>
              <button type="button" onClick={() => setCreating(false)} className={ghostButton}>Cancel</button>
              <button type="submit" form="booking-form" disabled={saving} className={primaryButton}>{saving ? 'Saving…' : 'Create booking'}</button>
            </>
          }
        >
          <form id="booking-form" onSubmit={createBooking} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Customer *" className="sm:col-span-2">
                <select required value={form.customerId} onChange={(e) => set('customerId', e.target.value)} className={inputClass}>
                  <option value="">Select customer…</option>
                  {rows<Party>(customers.data).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Pickup *"><input required value={form.pickupLocation} onChange={(e) => set('pickupLocation', e.target.value)} className={inputClass} /></Field>
              <Field label="Drop *"><input required value={form.dropLocation} onChange={(e) => set('dropLocation', e.target.value)} className={inputClass} /></Field>
              <Field label="Start *">
                <input required type="datetime-local" value={form.scheduledStart} onChange={(e) => set('scheduledStart', e.target.value)} className={inputClass} />
              </Field>
              <Field label="End (optional)">
                <input type="datetime-local" value={form.scheduledEnd} onChange={(e) => set('scheduledEnd', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Freight amount (₹) *">
                <input required type="number" min={0} step="0.01" value={form.freightAmount} onChange={(e) => set('freightAmount', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Material">
                <input value={form.material} onChange={(e) => set('material', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Vehicle">
                <select value={form.vehicleId} onChange={(e) => set('vehicleId', e.target.value)} className={inputClass}>
                  <option value="">Assign later</option>
                  {activeVehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber}</option>)}
                </select>
              </Field>
              <Field label="Driver">
                <select value={form.driverId} onChange={(e) => set('driverId', e.target.value)} className={inputClass}>
                  <option value="">Assign later</option>
                  {activeDrivers.map((d) => <option key={d.id} value={d.id}>{d.user.name}</option>)}
                </select>
              </Field>
            </div>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
          </form>
        </Modal>
      )}

      {assigning && (
        <Modal
          title={`Assign ${assigning.bookingNumber}`}
          subtitle="The system blocks double-booking the vehicle or driver."
          onClose={() => setAssigning(null)}
          footer={
            <>
              <button type="button" onClick={() => setAssigning(null)} className={ghostButton}>Cancel</button>
              <button type="submit" form="assign-form" disabled={saving} className={primaryButton}>{saving ? 'Assigning…' : 'Assign'}</button>
            </>
          }
        >
          <form id="assign-form" onSubmit={submitAssign} className="space-y-5">
            <Field label="Vehicle *">
              <select required value={assignForm.vehicleId} onChange={(e) => setAssignForm((f) => ({ ...f, vehicleId: e.target.value }))} className={inputClass}>
                <option value="">Select vehicle…</option>
                {activeVehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber} {v.make ? `· ${v.make}` : ''}</option>)}
              </select>
            </Field>
            <Field label="Driver *">
              <select required value={assignForm.driverId} onChange={(e) => setAssignForm((f) => ({ ...f, driverId: e.target.value }))} className={inputClass}>
                <option value="">Select driver…</option>
                {activeDrivers.map((d) => <option key={d.id} value={d.id}>{d.user.name}</option>)}
              </select>
            </Field>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
          </form>
        </Modal>
      )}
    </section>
  );
}

function ScheduleView({
  data,
  loading,
  onAssign,
}: {
  data: Schedule | null;
  loading: boolean;
  onAssign: (b: Booking) => void;
}) {
  const days = useMemo(() => {
    if (!data) return [];
    const start = new Date(data.from);
    start.setHours(0, 0, 0, 0);
    const out: Date[] = [];
    for (let d = new Date(start); d <= new Date(data.to); d.setDate(d.getDate() + 1)) out.push(new Date(d));
    return out;
  }, [data]);

  if (loading || !data) return <Skeleton className="h-96" />;

  const dayIndex = (iso: string) => {
    const t = new Date(iso).getTime();
    return days.findIndex((d) => t >= d.getTime() && t < d.getTime() + 86400000);
  };

  const endMs = (b: Booking) =>
    b.scheduledEnd ? new Date(b.scheduledEnd).getTime() : new Date(b.scheduledStart).getTime() + 86400000;

  const colWidth = 44;
  const rowHeight = 56;

  return (
    <Card className="overflow-hidden" bodyClass="">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h3 className="font-bold text-slate-900">Vehicle schedule</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {shortDate(data.from)} – {shortDate(data.to)} · {data.assigned.length} assigned · {data.unassigned.length} waiting for a vehicle
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />Scheduled</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-violet-500" />In transit</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />Delivered</span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div style={{ minWidth: 220 + days.length * colWidth }}>
          <div className="flex border-b border-slate-100 bg-slate-50/80 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <div className="w-[220px] shrink-0 px-5 py-2.5">Vehicle</div>
            {days.map((d) => (
              <div
                key={d.toISOString()}
                style={{ width: colWidth }}
                className={`shrink-0 py-2.5 text-center ${d.toDateString() === new Date().toDateString() ? 'bg-blue-50 text-blue-700' : ''}`}
              >
                <div>{d.toLocaleString('en-IN', { weekday: 'short' })}</div>
                <div className="text-xs font-bold text-slate-600">{d.getDate()}</div>
              </div>
            ))}
          </div>

          {data.vehicles.length === 0 && (
            <EmptyState title="No vehicles" hint="Add vehicles to see them on the schedule." />
          )}

          {data.vehicles.map((vehicle) => {
            const items = data.assigned.filter((b) => b.vehicle?.id === vehicle.id);
            return (
              <div key={vehicle.id} className="flex border-b border-slate-100 last:border-0">
                <div className="flex w-[220px] shrink-0 items-center gap-3 px-5 py-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{vehicle.registrationNumber}</p>
                    <p className="text-xs text-slate-400">{[vehicle.make, vehicle.model].filter(Boolean).join(' ') || 'Vehicle'}</p>
                  </div>
                </div>
                <div className="relative shrink-0" style={{ width: days.length * colWidth, height: rowHeight }}>
                  {days.map((_, i) => (
                    <div key={i} className="absolute inset-y-0 border-l border-slate-100" style={{ left: i * colWidth }} />
                  ))}
                  {items.map((b) => {
                    const startIdx = dayIndex(b.scheduledStart);
                    const endIdx = Math.max(startIdx, Math.floor((endMs(b) - days[0].getTime()) / 86400000));
                    const from = startIdx < 0 ? 0 : startIdx;
                    const to = Math.min(days.length - 1, endIdx);
                    if (to < 0 || from > days.length - 1) return null;
                    const color = b.status === 'DELIVERED' || b.status === 'INVOICED' ? 'bg-emerald-500' : b.status === 'IN_TRANSIT' ? 'bg-violet-500' : 'bg-blue-500';
                    return (
                      <div
                        key={b.id}
                        title={`${b.bookingNumber}: ${b.pickupLocation} → ${b.dropLocation} · ${dateTime(b.scheduledStart)}`}
                        className={`group absolute top-2.5 flex h-9 cursor-default items-center overflow-hidden rounded-lg px-2.5 text-[11px] font-semibold text-white shadow-sm ${color}`}
                        style={{ left: from * colWidth + 3, width: Math.max(colWidth - 6, (to - from + 1) * colWidth - 6) }}
                      >
                        <span className="truncate">{b.customer.name}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {data.unassigned.length > 0 && (
            <div className="border-t border-amber-200 bg-amber-50/60 px-5 py-4">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-800">Waiting for a vehicle</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {data.unassigned.map((b) => (
                  <button key={b.id} onClick={() => onAssign(b)} className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-left text-xs shadow-sm transition hover:border-amber-400">
                    <span className="font-semibold text-slate-900">{b.bookingNumber}</span>
                    <span className="ml-2 text-slate-500">{b.customer.name}</span>
                    <span className="ml-2 text-slate-400">{dateTime(b.scheduledStart)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
