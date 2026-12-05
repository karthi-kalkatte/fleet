'use client';

import { useResource } from '@/lib/api';
import { ErrorBanner, Skeleton } from '@/components/ui';
import { dateTime, inr } from '@/components/trip-ui';

export type LedgerEntry = {
  at: string;
  kind: string;
  title: string;
  amount: number | null;
  by: string | null;
  note: string | null;
};

const KIND_STYLE: Record<string, { dot: string; text: string }> = {
  CHARGE_ADDED: { dot: 'bg-violet-500', text: 'text-violet-700' },
  CLAIM_RAISED: { dot: 'bg-amber-500', text: 'text-amber-700' },
  CLAIM_APPROVED: { dot: 'bg-emerald-500', text: 'text-emerald-700' },
  CLAIM_REJECTED: { dot: 'bg-red-500', text: 'text-red-700' },
  PAYMENT: { dot: 'bg-emerald-600', text: 'text-emerald-700' },
  LR_SUBMITTED: { dot: 'bg-blue-500', text: 'text-blue-700' },
  LR_VERIFIED: { dot: 'bg-blue-600', text: 'text-blue-700' },
  POD_UPLOADED: { dot: 'bg-blue-500', text: 'text-blue-700' },
  POD_VERIFIED: { dot: 'bg-blue-600', text: 'text-blue-700' },
};

export default function TripLedger({ basePath, tripId }: { basePath: 'trips' | 'vendor/trips'; tripId: string }) {
  const { data, error, loading, reload } = useResource<LedgerEntry[]>(`${basePath}/${tripId}/ledger`);

  if (loading && !data) return <Skeleton className="h-40 w-full" />;
  if (error) return <ErrorBanner message={error} onRetry={reload} />;
  if (!data || data.length === 0) {
    return <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No activity recorded yet.</p>;
  }

  return (
    <ol className="space-y-0">
      {data.map((e, i) => {
        const style = KIND_STYLE[e.kind] ?? { dot: 'bg-slate-400', text: 'text-slate-700' };
        return (
          <li key={`${e.kind}-${e.at}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
            {i < data.length - 1 && <span className="absolute left-[5px] top-3 bottom-0 w-px bg-slate-200" />}
            <span className={`relative mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-white ${style.dot}`} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className={`text-sm font-semibold ${style.text}`}>{e.title}</p>
                {e.amount !== null && <p className="text-sm font-semibold tabular-nums text-slate-900">{inr(e.amount)}</p>}
              </div>
              <p className="text-xs text-slate-500">
                {dateTime(e.at)}
                {e.by && <> · by {e.by}</>}
              </p>
              {e.note && <p className="mt-0.5 text-xs text-slate-600">{e.note}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
