export type TrackedTrip = {
  id: string;
  tripNumber: string;
  startLocation: string;
  endLocation: string;
  startedAt: string | null;
  driver: {
    user: {
      name: string;
      phone: string;
    };
  };
  vehicle: {
    registrationNumber: string;
  };
  latestLocation: {
    latitude: number;
    longitude: number;
    accuracyMeters: number | null;
    speedKph: number | null;
    heading: number | null;
    recordedAt: string;
  } | null;
};

export type SignalState = 'live' | 'stale' | 'lost' | 'none';

const LIVE_MS = 2 * 60_000;
const STALE_MS = 10 * 60_000;

export function signalOf(trip: TrackedTrip, now: number): SignalState {
  if (!trip.latestLocation) return 'none';
  const age = now - new Date(trip.latestLocation.recordedAt).getTime();
  if (age <= LIVE_MS) return 'live';
  if (age <= STALE_MS) return 'stale';
  return 'lost';
}

export const SIGNAL_META: Record<SignalState, { label: string; tone: 'green' | 'amber' | 'red' | 'slate'; marker: string }> = {
  live: { label: 'Live', tone: 'green', marker: '#10b981' },
  stale: { label: 'Delayed', tone: 'amber', marker: '#f59e0b' },
  lost: { label: 'Signal lost', tone: 'red', marker: '#ef4444' },
  none: { label: 'Awaiting GPS', tone: 'slate', marker: '#94a3b8' },
};

export function ageLabel(iso: string, now: number) {
  const seconds = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}

const TRIP_PALETTE = ['#2563eb', '#7c3aed', '#db2777', '#ea580c', '#0d9488', '#4f46e5', '#65a30d', '#0891b2'];

export function colorFor(tripId: string) {
  let hash = 0;
  for (let i = 0; i < tripId.length; i += 1) hash = (hash * 31 + tripId.charCodeAt(i)) >>> 0;
  return TRIP_PALETTE[hash % TRIP_PALETTE.length];
}

export function distanceKm(a: [number, number], b: [number, number]) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
