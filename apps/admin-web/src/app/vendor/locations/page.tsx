'use client';

import { useMemo } from 'react';
import { rows, useResource } from '@/lib/api';
import { ErrorBanner, Skeleton } from '@/components/ui';
import type { VendorTrip } from '../trip-types';

type Profile = {
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  contactPerson: string | null;
  phone: string | null;
};

type Point = { name: string; pickups: number; drops: number };

export default function VendorLocationsPage() {
  const profile = useResource<Profile>('vendor/profile');
  const trips = useResource<VendorTrip[]>('vendor/trips');

  const points = useMemo(() => {
    const map = new Map<string, Point>();
    for (const t of rows<VendorTrip>(trips.data)) {
      const from = map.get(t.startLocation) ?? { name: t.startLocation, pickups: 0, drops: 0 };
      from.pickups += 1;
      map.set(t.startLocation, from);
      const to = map.get(t.endLocation) ?? { name: t.endLocation, pickups: 0, drops: 0 };
      to.drops += 1;
      map.set(t.endLocation, to);
    }
    return [...map.values()].sort((a, b) => b.pickups + b.drops - (a.pickups + a.drops));
  }, [trips.data]);

  const p = profile.data;
  const registered = [p?.address, p?.city, p?.state, p?.pincode].filter(Boolean).join(', ');

  return (
    <div className="page active">
      <div className="page-head">
        <div>
          <div className="eyebrow">Saved addresses</div>
          <h1>My locations</h1>
          <p className="sub">Your registered address and the pickup and delivery points used on your bookings.</p>
        </div>
        <button
          type="button"
          className="btn primary"
          onClick={() => window.dispatchEvent(new CustomEvent('ft-vendor-toast', { detail: 'Contact DelMoc operations to add or change saved locations' }))}
        >
          ＋ Add location
        </button>
      </div>

      {(profile.error || trips.error) && <div className="mb-5"><ErrorBanner message={profile.error || trips.error} onRetry={() => { profile.reload(); trips.reload(); }} /></div>}

      {profile.loading && !p ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : (
        <div className="grid loc-grid">
          <div className="card loc-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="status blue">Registered address</span>
            </div>
            <h3 style={{ margin: '13px 0 5px', fontSize: 16 }}>{p?.name ?? '—'}</h3>
            <p className="sub">{registered || 'No address on file. Ask DelMoc operations to add it.'}</p>
            <div className="muted" style={{ marginTop: 13 }}>
              {p?.contactPerson ? `Contact: ${p.contactPerson}` : ''}
              {p?.phone ? ` · ${p.phone}` : ''}
            </div>
          </div>

          {trips.loading && !trips.data ? (
            <Skeleton className="h-40 w-full rounded-2xl" />
          ) : points.length === 0 ? (
            <div className="card loc-card empty">No pickup or delivery points yet. They appear here once DelMoc assigns bookings.</div>
          ) : (
            points.map((pt) => (
              <div key={pt.name} className="card loc-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className={`status ${pt.pickups > 0 && pt.drops > 0 ? 'green' : pt.pickups > 0 ? 'blue' : 'gray'}`}>
                    {pt.pickups > 0 && pt.drops > 0 ? 'Pickup & delivery' : pt.pickups > 0 ? 'Pickup point' : 'Delivery point'}
                  </span>
                </div>
                <h3 style={{ margin: '13px 0 5px', fontSize: 16 }}>{pt.name}</h3>
                <p className="sub">
                  {pt.pickups} pickup{pt.pickups === 1 ? '' : 's'} · {pt.drops} deliver{pt.drops === 1 ? 'y' : 'ies'}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      <p className="footer-note">Locations are managed by DelMoc operations. Contact them to add or change addresses.</p>
    </div>
  );
}
