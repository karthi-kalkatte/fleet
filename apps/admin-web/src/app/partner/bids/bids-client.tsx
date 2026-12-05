'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, EmptyState, ErrorBanner, PageHeader, Skeleton } from '@/components/ui';

type PartnerBid = {
  id: string;
  amount: string;
  note: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  rejectionNote: string | null;
  createdAt: string;
  vehicle: { id: string; registrationNumber: string } | null;
  booking: { id: string; bookingNumber: string; pickupLocation: string; dropLocation: string } | null;
  driver: { name: string; phone: string; licenseNumber: string } | null;
};

const statusStyles: Record<PartnerBid['status'], string> = {
  PENDING: 'bg-amber-50 text-amber-700',
  ACCEPTED: 'bg-emerald-50 text-emerald-700',
  REJECTED: 'bg-slate-100 text-slate-600',
};

async function api<T>(path: string): Promise<T> {
  const res = await fetch(`/api/backend/${path}`, { cache: 'no-store' });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export default function PartnerBidsClient() {
  const [bids, setBids] = useState<PartnerBid[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setBids(await api<PartnerBid[]>('partner/bids'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bids');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="space-y-6 px-4 py-6 sm:px-7">
      <PageHeader eyebrow="Partner" title="My bids" description="Status of the bids you have placed. Driver details appear once a bid is accepted." />

      <ErrorBanner message={error} onRetry={load} />

      <Card>
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-lg" />)}
          </div>
        ) : bids.length === 0 ? (
          <EmptyState title="No bids yet" hint="Bids you place on vehicles or routes appear here." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {bids.map((bid) => {
              const target = bid.vehicle
                ? `Vehicle ${bid.vehicle.registrationNumber}`
                : bid.booking
                  ? `${bid.booking.pickupLocation} → ${bid.booking.dropLocation}`
                  : 'Unavailable';
              return (
                <li key={bid.id} className="space-y-2 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">{target}</p>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[bid.status]}`}>
                      {bid.status.charAt(0) + bid.status.slice(1).toLowerCase()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">Your bid ₹{Number(bid.amount).toLocaleString('en-IN')}</p>
                  {bid.rejectionNote && <p className="text-xs text-slate-500">Reason: {bid.rejectionNote}</p>}
                  {bid.driver && (
                    <div className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                      <p className="font-semibold">Assigned driver</p>
                      <p>{bid.driver.name} · {bid.driver.phone}</p>
                      <p>License {bid.driver.licenseNumber}</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </section>
  );
}
