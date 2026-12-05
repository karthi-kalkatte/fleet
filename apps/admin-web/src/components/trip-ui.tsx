'use client';

import { Pill, type Tone } from '@/components/ui';

export const STAGES = ['Scheduled', 'In transit', 'Completed', 'Settled'] as const;

const STAGE_INDEX: Record<string, number> = {
  CREATED: 0,
  IN_PROGRESS: 1,
  COMPLETED: 2,
  APPROVED: 3,
};

export const STATUS_LABEL: Record<string, string> = {
  CREATED: 'Scheduled',
  IN_PROGRESS: 'In transit',
  COMPLETED: 'Completed',
  APPROVED: 'Settled',
  CANCELLED: 'Cancelled',
};

export const STATUS_TONE: Record<string, Tone> = {
  CREATED: 'slate',
  IN_PROGRESS: 'blue',
  COMPLETED: 'amber',
  APPROVED: 'green',
  CANCELLED: 'red',
};

export const CLAIM_TYPE_LABEL: Record<string, string> = {
  LOADING_HALTING: 'Loading halting',
  UNLOADING_HALTING: 'Unloading halting',
  LOADING_CHARGES: 'Loading charges',
  UNLOADING_CHARGES: 'Unloading charges',
  OTHER: 'Other',
};

export const CLAIM_STATUS_TONE: Record<string, Tone> = {
  PENDING: 'amber',
  APPROVED: 'green',
  REJECTED: 'red',
};

export function inr(value: number | string | null | undefined) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value ?? 0));
}

export function shortDate(value?: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
}

export function dateTime(value?: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

export function TripStageBar({ status }: { status: string }) {
  if (status === 'CANCELLED') return <Pill tone="red" dot>Cancelled</Pill>;
  const current = STAGE_INDEX[status] ?? 0;
  return (
    <div>
      <div className="flex items-center gap-1.5">
        {STAGES.map((label, i) => (
          <div key={label} className="flex flex-1 flex-col gap-1.5">
            <div className={`h-1.5 rounded-full ${i <= current ? 'bg-blue-600' : 'bg-slate-200'}`} />
            <span className={`text-[10px] font-semibold uppercase tracking-wide ${i <= current ? 'text-blue-700' : 'text-slate-400'}`}>
              {label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DocStatus({
  label,
  submittedAt,
  confirmedAt,
}: {
  label: string;
  submittedAt?: string | null;
  confirmedAt?: string | null;
}) {
  const state = confirmedAt ? 'confirmed' : submittedAt ? 'submitted' : 'missing';
  const tone: Tone = state === 'confirmed' ? 'green' : state === 'submitted' ? 'blue' : 'slate';
  const text = state === 'confirmed' ? 'Confirmed' : state === 'submitted' ? 'Sent, awaiting confirmation' : 'Not sent';
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <div>
        <p className="text-sm font-semibold text-slate-800">{label}</p>
        <p className="text-xs text-slate-500">
          {confirmedAt ? `Confirmed ${dateTime(confirmedAt)}` : submittedAt ? `Sent ${dateTime(submittedAt)}` : 'Waiting for submission'}
        </p>
      </div>
      <Pill tone={tone} dot>{text}</Pill>
    </div>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  tone = 'slate',
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'blue' | 'amber' | 'green' | 'violet' | 'slate';
}) {
  const accent: Record<string, string> = {
    blue: 'bg-blue-600',
    amber: 'bg-amber-500',
    green: 'bg-emerald-500',
    violet: 'bg-violet-600',
    slate: 'bg-slate-400',
  };
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <span className={`absolute inset-y-0 left-0 w-1 ${accent[tone]}`} />
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
