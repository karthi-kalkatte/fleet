'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, EmptyState, ErrorBanner, Modal, PageHeader, Skeleton, SvgIcon, dangerButton, inputClass, primaryButton } from '@/components/ui';

type BidStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';
type AdminBid = {
  id: string;
  amount: string;
  note: string | null;
  status: BidStatus;
  rejectionNote: string | null;
  createdAt: string;
  partner: { id: string; name: string; phone: string };
  vehicle: { id: string; registrationNumber: string } | null;
  booking: { id: string; bookingNumber: string; pickupLocation: string; dropLocation: string } | null;
};

const filters: { value: BidStatus | 'ALL'; label: string }[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'ALL', label: 'All' },
];

const statusStyles: Record<BidStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-700',
  ACCEPTED: 'bg-emerald-50 text-emerald-700',
  REJECTED: 'bg-slate-100 text-slate-600',
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/backend/${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    throw new Error(message ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

function targetLabel(bid: AdminBid) {
  if (bid.vehicle) return `Vehicle ${bid.vehicle.registrationNumber}`;
  if (bid.booking) return `Route ${bid.booking.pickupLocation} → ${bid.booking.dropLocation}`;
  return 'Unknown target';
}

export default function BidsClient() {
  const [filter, setFilter] = useState<BidStatus | 'ALL'>('PENDING');
  const [bids, setBids] = useState<AdminBid[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rejecting, setRejecting] = useState<AdminBid | null>(null);
  const [rejectionNote, setRejectionNote] = useState('');
  const [accepting, setAccepting] = useState<AdminBid | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = filter === 'ALL' ? '' : `?status=${filter}`;
      setBids(await api<AdminBid[]>(`bids${query}`));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bids');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { void load(); }, [load]);

  async function review(bid: AdminBid, status: 'ACCEPTED' | 'REJECTED', note?: string) {
    setBusy(true);
    setError('');
    try {
      await api(`bids/${bid.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, rejectionNote: note || undefined }),
      });
      setAccepting(null);
      setRejecting(null);
      setRejectionNote('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update bid');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ft-page-enter mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Commercial"
        title="Partner bids"
        description="Review partner bids on vehicles and routes. Accepting a bid shares the assigned driver's contact details with the partner."
        icon={<SvgIcon paths={['M12 2v20', 'M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6']} size={24} />}
      />

      <ErrorBanner message={error} onRetry={load} />

      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setFilter(f.value)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              filter === f.value ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <Card>
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
          </div>
        ) : bids.length === 0 ? (
          <EmptyState title="No bids here" hint="Partner bids appear here as they are placed." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {bids.map((bid) => (
              <li key={bid.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold text-slate-900">{targetLabel(bid)}</p>
                  <p className="text-xs text-slate-500">
                    {bid.partner.name} · {bid.partner.phone} · Bid ₹{Number(bid.amount).toLocaleString('en-IN')}
                  </p>
                  {bid.note && <p className="text-xs italic text-slate-500">“{bid.note}”</p>}
                  {bid.rejectionNote && <p className="text-xs text-slate-500">Reason: {bid.rejectionNote}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[bid.status]}`}>
                    {bid.status.charAt(0) + bid.status.slice(1).toLowerCase()}
                  </span>
                  {bid.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setRejecting(bid)}
                        className="rounded-lg px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => setAccepting(bid)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                      >
                        Accept
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {accepting && (
        <Modal
          onClose={() => setAccepting(null)}
          title="Accept bid"
          footer={
            <button type="button" disabled={busy} onClick={() => review(accepting, 'ACCEPTED')} className={primaryButton}>
              {busy ? 'Accepting…' : 'Accept bid'}
            </button>
          }
        >
          <p className="text-sm text-slate-600">
            Accept {accepting.partner.name}&apos;s bid of ₹{Number(accepting.amount).toLocaleString('en-IN')} on{' '}
            <span className="font-semibold text-slate-900">{targetLabel(accepting)}</span>? Other pending bids on this item will be rejected,
            and the partner will then see the assigned driver&apos;s contact details.
          </p>
        </Modal>
      )}

      {rejecting && (
        <Modal
          onClose={() => { setRejecting(null); setRejectionNote(''); }}
          title="Reject bid"
          footer={
            <button type="button" disabled={busy} onClick={() => review(rejecting, 'REJECTED', rejectionNote.trim())} className={dangerButton}>
              {busy ? 'Rejecting…' : 'Reject bid'}
            </button>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-slate-600">Optionally tell {rejecting.partner.name} why.</p>
            <textarea
              className={inputClass}
              rows={3}
              maxLength={500}
              value={rejectionNote}
              onChange={(e) => setRejectionNote(e.target.value)}
              placeholder="e.g. Rate is above the agreed range"
            />
          </div>
        </Modal>
      )}
    </section>
  );
}
