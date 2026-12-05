'use client';

import { useMemo, useState } from 'react';
import {
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Modal,
  PageHeader,
  Pill,
  Skeleton,
  Tabs,
  inputClass,
  primaryButton,
  ghostButton,
} from '@/components/ui';
import { inr, shortDate } from '@/components/trip-ui';
import { rows, useResource } from '@/lib/api';

type RequirementStatus = 'OPEN' | 'AWARDED' | 'CANCELLED';
type BidStatus = 'SUBMITTED' | 'SELECTED' | 'NOT_SELECTED';

type Supplier = { id: string; name: string; vendorCode: string | null };

type Award = {
  id: string;
  freight: string;
  vehicleNumber: string;
  driverName: string | null;
  driverPhone: string | null;
  awardedAt: string;
  supplier: Supplier;
};

type Requirement = {
  id: string;
  requirementNumber: string;
  fromLocation: string;
  toLocation: string;
  vehicleType: string;
  capacity: string;
  loadingDate: string;
  reportingTime: string;
  quantity: number;
  expectedFreight: string | null;
  instructions: string | null;
  reference: string | null;
  status: RequirementStatus;
  createdAt: string;
  _count?: { bids: number };
  award: Award | null;
};

type Bid = {
  id: string;
  amount: string;
  quantity: number;
  vehicleNumber: string | null;
  availability: string;
  note: string | null;
  status: BidStatus;
  createdAt: string;
  supplier: Supplier;
};

type RequirementDetail = Requirement & { bids: Bid[] };

const STATUS_TONE: Record<RequirementStatus, 'green' | 'blue' | 'slate'> = {
  OPEN: 'green',
  AWARDED: 'blue',
  CANCELLED: 'slate',
};

const BID_TONE: Record<BidStatus, 'green' | 'amber' | 'slate'> = {
  SUBMITTED: 'amber',
  SELECTED: 'green',
  NOT_SELECTED: 'slate',
};

const BID_LABEL: Record<BidStatus, string> = {
  SUBMITTED: 'Under review',
  SELECTED: 'Selected',
  NOT_SELECTED: 'Not selected',
};

const VEHICLE_TYPES = ['32 Feet SXL', '24 Feet SXL', '20 Feet', 'Container', 'Trailer', 'Open truck', 'Closed body'];

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api/backend/${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = Array.isArray(data.message) ? data.message.join(', ') : data.message;
    throw new Error(message ?? `Request failed (${res.status})`);
  }
  return data as T;
}

type Tab = 'ALL' | RequirementStatus;

export default function MarketplaceClient() {
  const { data, error, reload } = useResource<unknown>('marketplace/requirements');
  const items = data === undefined ? null : rows<Requirement>(data);
  const [tab, setTab] = useState<Tab>('OPEN');
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const list = items ?? [];
    return {
      ALL: list.length,
      OPEN: list.filter((r) => r.status === 'OPEN').length,
      AWARDED: list.filter((r) => r.status === 'AWARDED').length,
      CANCELLED: list.filter((r) => r.status === 'CANCELLED').length,
    };
  }, [items]);

  const visible = (items ?? []).filter((r) => tab === 'ALL' || r.status === tab);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Supplier marketplace"
        title="Vehicle requirements"
        description="Publish requirements to approved suppliers, compare their bids and award the trip."
        action={
          <button type="button" onClick={() => setCreating(true)} className={primaryButton}>
            + Post requirement
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={reload} />}

      <Card bodyClass="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { value: 'OPEN', label: 'Open for bids', count: counts.OPEN },
              { value: 'AWARDED', label: 'Awarded', count: counts.AWARDED },
              { value: 'CANCELLED', label: 'Cancelled', count: counts.CANCELLED },
              { value: 'ALL', label: 'All', count: counts.ALL },
            ]}
          />
        </div>

        {items === null ? (
          <div className="p-6">
            <Skeleton className="h-48 w-full" />
          </div>
        ) : visible.length === 0 ? (
          <EmptyState title="No requirements here" hint="Post a requirement to invite supplier bids." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50/70 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Requirement</th>
                  <th className="px-5 py-3">Route</th>
                  <th className="px-5 py-3">Vehicle</th>
                  <th className="px-5 py-3">Loading</th>
                  <th className="px-5 py-3">Qty</th>
                  <th className="px-5 py-3">Bids</th>
                  <th className="px-5 py-3">Awarded to</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((r) => (
                  <tr key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer transition hover:bg-blue-50/40">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{r.requirementNumber}</td>
                    <td className="px-5 py-3.5 text-slate-700">{r.fromLocation} → {r.toLocation}</td>
                    <td className="px-5 py-3.5 text-slate-600">{r.vehicleType} · {r.capacity}</td>
                    <td className="px-5 py-3.5 text-slate-600">{shortDate(r.loadingDate)} · {r.reportingTime}</td>
                    <td className="px-5 py-3.5 text-slate-600">{r.quantity}</td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{r._count?.bids ?? 0}</td>
                    <td className="px-5 py-3.5 text-slate-600">{r.award?.supplier.name ?? '—'}</td>
                    <td className="px-5 py-3.5"><Pill tone={STATUS_TONE[r.status]}>{r.status === 'OPEN' ? 'Open' : r.status === 'AWARDED' ? 'Awarded' : 'Cancelled'}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {creating && (
        <CreateRequirementModal
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            setTab('OPEN');
            reload();
          }}
        />
      )}

      {openId && (
        <RequirementModal
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
}

function CreateRequirementModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    fromLocation: '',
    toLocation: '',
    vehicleType: VEHICLE_TYPES[0],
    capacity: '7 MT',
    loadingDate: '',
    reportingTime: '08:00',
    quantity: '1',
    expectedFreight: '',
    instructions: '',
    reference: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call('marketplace/requirements', 'POST', {
        fromLocation: form.fromLocation.trim(),
        toLocation: form.toLocation.trim(),
        vehicleType: form.vehicleType,
        capacity: form.capacity.trim(),
        loadingDate: new Date(`${form.loadingDate}T00:00:00`).toISOString(),
        reportingTime: form.reportingTime,
        quantity: Number(form.quantity),
        ...(form.expectedFreight ? { expectedFreight: Number(form.expectedFreight) } : {}),
        ...(form.instructions.trim() ? { instructions: form.instructions.trim() } : {}),
        ...(form.reference.trim() ? { reference: form.reference.trim() } : {}),
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post requirement');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Post vehicle requirement"
      subtitle="Visible to all approved suppliers once posted."
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostButton}>Cancel</button>
          <button type="submit" form="create-requirement" disabled={busy} className={primaryButton}>
            {busy ? 'Posting…' : 'Post requirement'}
          </button>
        </>
      }
    >
      <form id="create-requirement" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error && <div className="sm:col-span-2"><ErrorBanner message={error} /></div>}
        <Field label="Loading location *"><input required className={inputClass} value={form.fromLocation} onChange={set('fromLocation')} /></Field>
        <Field label="Delivery location *"><input required className={inputClass} value={form.toLocation} onChange={set('toLocation')} /></Field>
        <Field label="Vehicle type *">
          <select className={inputClass} value={form.vehicleType} onChange={set('vehicleType')}>
            {VEHICLE_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Capacity *"><input required className={inputClass} value={form.capacity} onChange={set('capacity')} placeholder="e.g. 7 MT" /></Field>
        <Field label="Loading date *"><input required type="date" className={inputClass} value={form.loadingDate} onChange={set('loadingDate')} /></Field>
        <Field label="Reporting time *"><input required type="time" className={inputClass} value={form.reportingTime} onChange={set('reportingTime')} /></Field>
        <Field label="Vehicles required *"><input required type="number" min={1} max={100} className={inputClass} value={form.quantity} onChange={set('quantity')} /></Field>
        <Field label="Expected freight per vehicle (₹)"><input type="number" min={1} className={inputClass} value={form.expectedFreight} onChange={set('expectedFreight')} /></Field>
        <Field label="LR / trip reference"><input className={inputClass} value={form.reference} onChange={set('reference')} /></Field>
        <div className="sm:col-span-2">
          <Field label="Special instructions">
            <textarea rows={3} className={inputClass} value={form.instructions} onChange={set('instructions')} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

function RequirementModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const resource = useResource<RequirementDetail>(`marketplace/requirements/${id}`);
  const detail = resource.data ?? null;
  const [actionError, setActionError] = useState<string | null>(null);
  const [awarding, setAwarding] = useState<Bid | null>(null);
  const error = actionError ?? resource.error;

  async function cancel() {
    if (!detail || !window.confirm(`Cancel ${detail.requirementNumber}? Suppliers will no longer be able to bid.`)) return;
    try {
      await call(`marketplace/requirements/${id}/cancel`, 'POST');
      onChanged();
      resource.reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not cancel');
    }
  }

  if (!detail) {
    return (
      <Modal title="Requirement" onClose={onClose} wide>
        {error ? <ErrorBanner message={error} /> : <Skeleton className="h-48 w-full" />}
      </Modal>
    );
  }

  const lowest = detail.bids[0]?.amount;
  const isOpen = detail.status === 'OPEN';

  return (
    <>
      <Modal
        title={`${detail.requirementNumber} · ${detail.fromLocation} → ${detail.toLocation}`}
        subtitle={`${detail.vehicleType} · ${detail.capacity} · ${detail.quantity} vehicle(s) · ${shortDate(detail.loadingDate)}, ${detail.reportingTime}`}
        onClose={onClose}
        wide
        footer={
          <>
            {isOpen && (
              <button type="button" onClick={cancel} className={ghostButton}>Cancel requirement</button>
            )}
            <button type="button" onClick={onClose} className={primaryButton}>Close</button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <Pill tone={STATUS_TONE[detail.status]}>{detail.status === 'OPEN' ? 'Open for bids' : detail.status === 'AWARDED' ? 'Awarded' : 'Cancelled'}</Pill>
            <span className="text-sm text-slate-500">
              Expected freight: {detail.expectedFreight ? inr(detail.expectedFreight) : 'not disclosed'} · {detail.bids.length} bid(s)
              {lowest && isOpen ? ` · lowest ${inr(lowest)}` : ''}
            </span>
          </div>
          {detail.instructions && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{detail.instructions}</p>}
          {error && <ErrorBanner message={error} />}

          {detail.award && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm">
              <div className="font-semibold text-emerald-800">Awarded to {detail.award.supplier.name}</div>
              <div className="mt-1 text-slate-600">
                {detail.award.vehicleNumber} · {inr(detail.award.freight)}
                {detail.award.driverName ? ` · Driver ${detail.award.driverName}` : ''}
                {detail.award.driverPhone ? ` (${detail.award.driverPhone})` : ''}
              </div>
            </div>
          )}

          <div>
            <h4 className="mb-2 text-sm font-bold text-slate-900">Supplier bids</h4>
            {detail.bids.length === 0 ? (
              <EmptyState title="No bids yet" hint="Approved suppliers can bid on this requirement." />
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {detail.bids.map((b, i) => (
                  <div key={b.id} className={`flex flex-wrap items-center justify-between gap-3 p-4 ${i === 0 && isOpen ? 'bg-emerald-50/40' : ''}`}>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">{b.supplier.name} <span className="text-xs font-normal text-slate-400">{b.supplier.vendorCode}</span></div>
                      <div className="text-xs text-slate-500">
                        {b.vehicleNumber ?? 'Vehicle not named'} · {b.quantity} vehicle(s) · {b.availability}
                      </div>
                      {b.note && <div className="mt-1 text-xs text-slate-500">“{b.note}”</div>}
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-lg font-extrabold text-slate-900">{inr(b.amount)}</div>
                        <Pill tone={BID_TONE[b.status]}>{BID_LABEL[b.status]}</Pill>
                      </div>
                      {isOpen && b.status === 'SUBMITTED' && (
                        <button type="button" onClick={() => setAwarding(b)} className={primaryButton}>Award</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      {awarding && (
        <AwardModal
          requirement={detail}
          bid={awarding}
          onClose={() => setAwarding(null)}
          onAwarded={() => {
            setAwarding(null);
            onChanged();
            resource.reload();
          }}
        />
      )}
    </>
  );
}

function AwardModal({
  requirement,
  bid,
  onClose,
  onAwarded,
}: {
  requirement: Requirement;
  bid: Bid;
  onClose: () => void;
  onAwarded: () => void;
}) {
  const [vehicleNumber, setVehicleNumber] = useState(bid.vehicleNumber ?? '');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call(`marketplace/requirements/${requirement.id}/award`, 'POST', {
        bidId: bid.id,
        vehicleNumber: vehicleNumber.trim() || undefined,
        driverName: driverName.trim() || undefined,
        driverPhone: driverPhone.trim() || undefined,
      });
      onAwarded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not award this bid');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Award this requirement"
      subtitle="Other bids on this requirement will be marked not selected."
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostButton}>Back</button>
          <button type="submit" form="award-form" disabled={busy} className={primaryButton}>
            {busy ? 'Awarding…' : `Award to ${bid.supplier.name}`}
          </button>
        </>
      }
    >
      <form id="award-form" onSubmit={confirm} className="space-y-4">
        <div className="rounded-xl bg-blue-50 p-4 text-sm">
          <div className="font-semibold text-slate-900">{bid.supplier.name}</div>
          <div className="text-slate-600">Freight {inr(bid.amount)} · {requirement.requirementNumber}</div>
        </div>
        {error && <ErrorBanner message={error} />}
        <Field label="Vehicle number *" hint="Pre-filled from the supplier's bid. Confirm the registration before awarding.">
          <input required className={inputClass} value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Driver name"><input className={inputClass} value={driverName} onChange={(e) => setDriverName(e.target.value)} /></Field>
          <Field label="Driver phone"><input className={inputClass} value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} /></Field>
        </div>
      </form>
    </Modal>
  );
}
