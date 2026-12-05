'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { EmptyState, ErrorBanner, PageHeader, Pill, SearchInput, StatTile, SvgIcon, Tabs, headerButton } from '@/components/ui';
import { SIGNAL_META, ageLabel, colorFor, signalOf, type SignalState, type TrackedTrip } from './signal';

const TrackingMap = dynamic(() => import('./tracking-map'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-slate-100 text-sm text-slate-500">Loading map…</div>
  ),
});

type Filter = 'ALL' | SignalState;

const clock = (ms: number) =>
  new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(ms));

export default function LiveTrackingClient() {
  const [trips, setTrips] = useState<TrackedTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadTrips = useCallback(async () => {
    try {
      const response = await fetch('/api/backend/trips/live', { method: 'GET', cache: 'no-store' });
      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? 'Your session has expired. Please sign in again.'
            : 'Unable to load live tracking data.',
        );
      }
      const data = (await response.json()) as TrackedTrip[];
      setTrips(data);
      setLastUpdated(Date.now());
      setNow(Date.now());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live tracking data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialFetch = window.setTimeout(() => void loadTrips(), 0);
    const interval = window.setInterval(() => void loadTrips(), 10_000);
    return () => {
      window.clearTimeout(initialFetch);
      window.clearInterval(interval);
    };
  }, [loadTrips]);

  const signals = useMemo(
    () => new Map(trips.map((t) => [t.id, signalOf(t, now)])),
    [trips, now],
  );

  const counts = useMemo(() => {
    const c: Record<SignalState, number> = { live: 0, stale: 0, lost: 0, none: 0 };
    for (const s of signals.values()) c[s] += 1;
    return c;
  }, [signals]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trips.filter((t) => {
      const matchesFilter = filter === 'ALL' || signals.get(t.id) === filter;
      const matchesSearch =
        !q ||
        [t.driver.user.name, t.vehicle.registrationNumber, t.tripNumber, t.startLocation, t.endLocation]
          .some((v) => v.toLowerCase().includes(q));
      return matchesFilter && matchesSearch;
    });
  }, [trips, filter, search, signals]);

  return (
    <section className="ft-page-enter mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Fleet operations"
        title="Live tracking"
        description="Latest GPS position for every trip in progress. Refreshes automatically every 10 seconds."
        icon={<SvgIcon paths={['M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z', 'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z']} size={24} />}
        action={
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-white/70 sm:inline">
              {lastUpdated ? `Updated ${clock(lastUpdated)}` : 'Connecting…'}
            </span>
            <button type="button" onClick={() => void loadTrips()} className={headerButton}>↻ Refresh</button>
          </div>
        }
      />

      <ErrorBanner message={error} onRetry={loadTrips} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Trips in progress" value={trips.length} hint="Active right now"
          icon={<SvgIcon paths={['M3 7h12l3 4v7H3z', 'M15 7v4h3', 'M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z', 'M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z']} />} />
        <StatTile label="Live signal" value={counts.live} tone="green" hint="Position within the last 2 min"
          icon={<SvgIcon paths={['M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z', 'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z']} />} />
        <StatTile label="Delayed or lost" value={counts.stale + counts.lost} tone={counts.lost > 0 ? 'red' : 'amber'}
          hint={`${counts.stale} delayed · ${counts.lost} signal lost`}
          icon={<SvgIcon paths={['M12 9v4', 'M12 17h.01', 'M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0z']} />} />
        <StatTile label="Awaiting first GPS" value={counts.none} hint="Driver has not reported yet"
          icon={<SvgIcon paths={['M12 8v4l3 2', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z']} />} />
      </div>

      <div className="grid gap-5 xl:grid-cols-5">
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <p className="font-bold text-slate-900">Fleet map</p>
              <p className="mt-0.5 text-xs text-slate-500">Click a marker to see the trip, or pick a trip from the list.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500">
              <span className="flex items-center gap-1.5"><span className="flex h-4 w-4 items-center justify-center rounded border-2 border-slate-500 text-[9px] text-slate-600">A</span>Start</span>
              <span className="flex items-center gap-1.5"><span className="flex h-4 w-4 items-center justify-center rounded bg-slate-500 text-[9px] text-white">B</span>Destination</span>
              <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded-full bg-slate-500" />Vehicle</span>
              <span className="text-slate-400">· each trip has its own colour</span>
            </div>
          </div>
          <div className="h-[600px] p-2">
            <div className="h-full overflow-hidden rounded-xl">
              <TrackingMap trips={trips} now={now} selectedId={selectedId} onSelect={setSelectedId} />
            </div>
          </div>
        </div>

        <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm xl:col-span-2">
          <div className="space-y-4 border-b border-slate-100 p-5">
            <div className="flex items-center justify-between">
              <p className="font-bold text-slate-900">Trips</p>
              <span className="text-xs text-slate-400">{visible.length} of {trips.length}</span>
            </div>
            <SearchInput value={search} onChange={setSearch} placeholder="Driver, vehicle, trip or route…" className="w-full" />
            <Tabs<Filter>
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'ALL', label: 'All', count: trips.length },
                { value: 'live', label: 'Live', count: counts.live },
                { value: 'stale', label: 'Delayed', count: counts.stale },
                { value: 'lost', label: 'Lost', count: counts.lost },
                { value: 'none', label: 'No GPS', count: counts.none },
              ]}
            />
          </div>

          <div className="h-[536px] overflow-y-auto">
            {loading ? (
              <p className="p-5 text-sm text-slate-500">Loading trips…</p>
            ) : trips.length === 0 ? (
              <EmptyState title="No trips in progress" hint="Trips appear here once a driver starts one." />
            ) : visible.length === 0 ? (
              <EmptyState title="No matching trips" hint="Try another filter or search." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {visible.map((trip) => {
                  const state = signals.get(trip.id) ?? 'none';
                  const meta = SIGNAL_META[state];
                  const selected = selectedId === trip.id;
                  const loc = trip.latestLocation;
                  return (
                    <li key={trip.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(trip.id)}
                        className={`group relative flex w-full flex-col gap-2 px-5 py-4 text-left transition ${
                          selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span className="absolute inset-y-0 left-0 w-1" style={{ background: colorFor(trip.id) }} />
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{trip.driver.user.name}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {trip.tripNumber} · <span className="font-semibold text-slate-700">{trip.vehicle.registrationNumber}</span>
                            </p>
                          </div>
                          <Pill tone={meta.tone} dot>{meta.label}</Pill>
                        </div>
                        <p className="truncate text-xs text-slate-600">
                          {trip.startLocation} <span className="text-slate-300">→</span> {trip.endLocation}
                        </p>
                        {loc ? (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700">
                              {loc.speedKph == null ? '— km/h' : `${loc.speedKph.toFixed(0)} km/h`}
                            </span>
                            <span>Seen {ageLabel(loc.recordedAt, now)}</span>
                            <span className="font-mono">{loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}</span>
                          </div>
                        ) : (
                          <p className="text-[11px] text-amber-700">Waiting for the driver app to send a location.</p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
