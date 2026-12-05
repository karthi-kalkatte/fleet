'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '@/components/ui';
import BidModal, { type BidTarget } from '../bid-modal';

type AvailableVehicle = {
  id: string;
  registrationNumber: string;
  make: string | null;
  model: string | null;
  year: number | null;
  capacityKg: string | null;
  location: { id: string; name: string } | null;
};

async function api<T>(path: string): Promise<T> {
  const res = await fetch(`/api/backend/${path}`, { cache: 'no-store' });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export default function PartnerVehiclesClient() {
  const [vehicles, setVehicles] = useState<AvailableVehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bidTarget, setBidTarget] = useState<BidTarget | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      setVehicles(await api<AvailableVehicle[]>('partner/vehicles'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load vehicles');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="space-y-6 px-4 py-6 sm:px-7">
      <PageHeader
        eyebrow="Partner"
        title="Available vehicles"
        description="Vehicles that are free to take on work right now. Place a bid on any of them."
      />

      <ErrorBanner message={error} onRetry={load} />
      {notice && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      <Card>
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
          </div>
        ) : vehicles.length === 0 ? (
          <EmptyState title="No vehicles available" hint="Vehicles appear here when they are idle and active." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {vehicles.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{v.registrationNumber}</p>
                  <p className="text-xs text-slate-500">
                    {[v.make, v.model, v.year].filter(Boolean).join(' ') || 'Vehicle details not recorded'}
                    {v.location ? ` · ${v.location.name}` : ''}
                  </p>
                  <p className="text-xs text-slate-500">
                    {v.capacityKg ? `Capacity ${Number(v.capacityKg).toLocaleString()} kg` : 'Capacity not recorded'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBidTarget({ kind: 'vehicle', id: v.id, label: v.registrationNumber })}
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
