'use client';

import { useEffect } from 'react';
import { dateTime } from '@/components/trip-ui';

const ICON_PATHS = {
  home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  wallet: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v12a2 2 0 0 0 2 2h14V9H5a2 2 0 0 1-2-2z',
  file: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6',
  chevron: 'm9 18 6-6-6-6',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  check: 'M20 6 9 17l-5-5',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  truck: 'M1 3h15v13H1zM16 8h4l3 3v5h-7V8zM5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  alert: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 8v4M12 16h.01',
  x: 'M18 6 6 18M6 6l12 12',
  menu: 'M3 6h18M3 12h18M3 18h18',
  refresh: 'M21 12a9 9 0 1 1-2.6-6.3L21 8M21 3v5h-5',
  pin: 'M20 10c0 6-8 13-8 13s-8-7-8-13a8 8 0 0 1 16 0zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.9.5 2.9.7A2 2 0 0 1 22 16.9z',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
} as const;

export type IconName = keyof typeof ICON_PATHS;

export function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

export function useAutoRefresh(reload: () => void, intervalMs = 60_000) {
  useEffect(() => {
    const id = setInterval(reload, intervalMs);
    return () => clearInterval(id);
  }, [reload, intervalMs]);
}

export const STATUS_VIEW: Record<string, { label: string; cls: string }> = {
  CREATED: { label: 'Scheduled', cls: 'blue' },
  IN_PROGRESS: { label: 'In transit', cls: 'green' },
  COMPLETED: { label: 'Delivered', cls: 'amber' },
  APPROVED: { label: 'Settled', cls: 'gray' },
  CANCELLED: { label: 'Cancelled', cls: 'red' },
};

export const PAYMENT_VIEW: Record<string, { label: string; cls: string }> = {
  FULLY_PAID: { label: 'Fully paid', cls: 'green' },
  PARTIALLY_PAID: { label: 'Partially paid', cls: 'amber' },
  PAYMENT_PENDING: { label: 'Payment pending', cls: 'red' },
};

export const POD_VIEW: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'POD pending', cls: 'amber' },
  UPLOADED: { label: 'POD uploaded', cls: 'blue' },
  VERIFIED: { label: 'POD verified', cls: 'green' },
};

export type JourneyInput = {
  status: string;
  scheduledDate?: string | null;
  lrSubmittedAt?: string | null;
  lrConfirmedAt?: string | null;
  podSubmittedAt?: string | null;
  podConfirmedAt?: string | null;
};

export type JourneyStep = { label: string; at: string | null; done: boolean; note?: string };

export function journeySteps(t: JourneyInput): JourneyStep[] {
  const delivered = t.status === 'COMPLETED' || t.status === 'APPROVED';
  const inTransit = t.status === 'IN_PROGRESS' || delivered;
  return [
    { label: 'Booking scheduled', at: t.scheduledDate ?? null, done: true },
    { label: 'LR submitted', at: t.lrSubmittedAt ?? null, done: !!t.lrSubmittedAt, note: t.lrConfirmedAt ? 'Verified by DelMoc' : undefined },
    { label: 'In transit', at: null, done: inTransit },
    { label: 'Delivered', at: null, done: delivered },
    { label: 'POD uploaded', at: t.podSubmittedAt ?? null, done: !!t.podSubmittedAt, note: t.podConfirmedAt ? 'Verified by DelMoc' : undefined },
    { label: 'Settled', at: null, done: t.status === 'APPROVED' },
  ];
}

export function progressOf(t: JourneyInput) {
  const steps = journeySteps(t);
  return Math.round((steps.filter((s) => s.done).length / steps.length) * 100);
}

export function JourneyTimeline({ trip }: { trip: JourneyInput }) {
  if (trip.status === 'CANCELLED') {
    return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">This booking was cancelled.</p>;
  }
  const steps = journeySteps(trip);
  const nextIndex = steps.findIndex((s) => !s.done);
  return (
    <div className="timeline">
      {steps.map((s, i) => (
        <div key={s.label} className={`timeline-item ${s.done ? 'done' : i === nextIndex ? 'current' : ''}`}>
          <b>{s.label}</b>
          {s.at && <small>{dateTime(s.at)}</small>}
          {s.note && <small className="!text-emerald-700">{s.note}</small>}
          {!s.done && i === nextIndex && <small className="!text-blue-600">Current step</small>}
        </div>
      ))}
    </div>
  );
}

export function RouteLine({ from, to, dark = false }: { from: string; to: string; dark?: boolean }) {
  const text = dark ? 'text-white' : 'text-slate-900';
  const line = dark ? 'border-white/30' : 'border-slate-300';
  return (
    <div className={`font-semibold ${text}`}>
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-500 text-[10px] font-black text-white">A</span>
        <span className="min-w-0 truncate">{from}</span>
      </div>
      <div className={`ml-[9px] h-3 border-l-2 border-dashed ${line}`} />
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-blue-600 text-[10px] font-black text-white">B</span>
        <span className="min-w-0 truncate">{to}</span>
      </div>
    </div>
  );
}

export function Section({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h3>{title}</h3>
          {subtitle && <p className="muted mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="card-body">{children}</div>
    </section>
  );
}
