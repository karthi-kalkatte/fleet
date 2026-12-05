'use client';

import { Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { rows, useResource } from '@/lib/api';
import { ErrorBanner, Skeleton } from '@/components/ui';
import { shortDate } from '@/components/trip-ui';
import { JourneyTimeline, STATUS_VIEW, progressOf, useAutoRefresh } from '@/components/vendor-ui';
import type { VendorTrip } from '../trip-types';

const TRACKABLE = (t: VendorTrip) =>
  t.status === 'CREATED' || t.status === 'IN_PROGRESS' || t.status === 'COMPLETED';

function TrackingContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { data, error, loading, reload } = useResource<VendorTrip[]>('vendor/trips');
  useAutoRefresh(reload);

  const active = useMemo(() => rows<VendorTrip>(data).filter(TRACKABLE), [data]);
  const selected = active.find((t) => t.id === params.get('id')) ?? active[0];
  const select = (id: string) => router.replace(`/vendor/tracking?id=${id}`);

  return (
    <div className="page active">
      <div className="page-head">
        <div>
          <div className="eyebrow">Shipment visibility</div>
          <h1>Live tracking</h1>
          <p className="sub">Follow your active shipments and stay informed at every milestone.</p>
        </div>
        <span className="status green">● Live updates enabled</span>
      </div>

      {error && <div style={{ marginBottom: 20 }}><ErrorBanner message={error} onRetry={reload} /></div>}

      {loading && !data ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : !selected ? (
        <div className="card empty">No shipments are scheduled or in transit right now.</div>
      ) : (
        <>
          <div className="grid track-layout">
            <div className="card" style={{ padding: 12 }}>
              <div className="map">
                <div className="map-route" />
                <div className="map-pin start"><span>●</span></div>
                <div className="map-pin end"><span>⌖</span></div>
                <div className="map-label start">{selected.startLocation} · Pickup</div>
                <div className="map-label end">{selected.endLocation} · Delivery</div>
                <div className="map-legend">━━ Planned route &nbsp;·&nbsp; Vehicle location is simulated</div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 5px 2px' }}>
                <div>
                  <b>{selected.lrNumber ?? selected.tripNumber}</b>
                  <div className="muted">
                    {selected.vehicle.registrationNumber} · {selected.driver.user.name}
                  </div>
                </div>
                <span className={`status ${(STATUS_VIEW[selected.status] ?? { cls: 'gray' }).cls}`}>
                  {(STATUS_VIEW[selected.status] ?? { label: selected.status }).label}
                </span>
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <h3>Shipment progress</h3>
                <span className="muted">Updated just now</span>
              </div>
              <div className="card-body">
                <div className="trip-summary">
                  <div className="muted" style={{ textTransform: 'uppercase', letterSpacing: 1, fontSize: 10 }}>Scheduled pickup</div>
                  <div style={{ fontSize: 24, fontWeight: 800, margin: '3px 0' }}>{shortDate(selected.scheduledDate)}</div>
                  <span className={`status ${(STATUS_VIEW[selected.status] ?? { cls: 'gray' }).cls}`}>
                    {(STATUS_VIEW[selected.status] ?? { label: selected.status }).label}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14 }}>
                  <div>
                    <b>{selected.startLocation}</b>
                    <div className="muted">Pickup origin</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <b>{selected.endLocation}</b>
                    <div className="muted">Destination</div>
                  </div>
                </div>
                <div style={{ marginTop: 16 }}>
                  <JourneyTimeline trip={selected} />
                </div>
                <Link href={`/vendor/trips/${selected.id}`} className="btn secondary" style={{ width: '100%', marginTop: 7 }}>
                  Open booking details
                </Link>
              </div>
            </div>
          </div>

          {active.length > 1 && (
            <div className="card" style={{ marginTop: 18 }}>
              <div className="card-head"><h3>Other active shipments</h3></div>
              <div className="card-body">
                {active.filter((t) => t.id !== selected.id).map((t) => {
                  const st = STATUS_VIEW[t.status] ?? { label: t.status, cls: 'gray' };
                  return (
                    <div key={t.id} className="booking-row">
                      <div>
                        <b>{t.lrNumber ?? t.tripNumber}</b>
                        <div className="muted">{t.vehicle.registrationNumber}</div>
                      </div>
                      <div>
                        <b>{t.startLocation} → {t.endLocation}</b>
                        <div className="muted">{progressOf(t)}% of steps complete</div>
                      </div>
                      <div><span className={`status ${st.cls}`}>{st.label}</span></div>
                      <div>
                        <button type="button" className="btn small secondary" onClick={() => select(t.id)}>Details</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <p className="footer-note">Progress follows status updates from DelMoc and the driver. Vehicle GPS location is simulated.</p>
        </>
      )}
    </div>
  );
}

export default function VendorTrackingPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <TrackingContent />
    </Suspense>
  );
}
