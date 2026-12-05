'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '@/components/ui';
import BidModal, { type BidTarget } from '../bid-modal';

type OpenRoute = {
  id: string;
  bookingNumber: string;
  pickupLocation: string;
  dropLocation: string;
  material: string | null;
  weightKg: string | null;
  scheduledStart: string;
  scheduledEnd: string | null;
};

async function api<T>(path: string): Promise<T> {
  const res = await fetch(`/api/backend/${path}`, { cache: 'no-store' });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function PartnerRoutesClient() {
  const [routes, setRoutes] = useState<OpenRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bidTarget, setBidTarget] = useState<BidTarget | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      setRoutes(await api<OpenRoute[]>('partner/routes'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load routes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="space-y-6 px-4 py-6 sm:px-7">
      <PageHeader
        eyebrow="Partner"
        title="Available routes"
        description="Open transport requests that do not have a vehicle assigned yet."
      />

      <ErrorBanner message={error} onRetry={load} />
      {notice && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      <Card>
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
          </div>
        ) : routes.length === 0 ? (
          <EmptyState title="No open routes" hint="New requests appear here until a vehicle is assigned." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {routes.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-slate-900">{r.pickupLocation} → {r.dropLocation}</p>
                  <p className="text-xs text-slate-500">
                    {r.bookingNumber} · Starts {formatDate(r.scheduledStart)}
                    {r.scheduledEnd ? ` · Ends ${formatDate(r.scheduledEnd)}` : ''}
                  </p>
                  <p className="text-xs text-slate-500">
                    {[r.material, r.weightKg ? `${Number(r.weightKg).toLocaleString()} kg` : null]
                      .filter(Boolean)
                      .join(' · ') || 'Load details not specified'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBidTarget({ kind: 'route', id: r.id, label: `${r.pickupLocation} → ${r.dropLocation}` })}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                >
                  Bid
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {bidTarget && (
        <BidModal
          target={bidTarget}
          onClose={() => setBidTarget(null)}
          onPlaced={() => {
            setBidTarget(null);
            setNotice('Bid submitted. Track it under My bids.');
          }}
        />
      )}
    </section>
  );
}
