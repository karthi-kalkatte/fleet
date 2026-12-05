'use client';

import { useState } from 'react';
import { api, rows, useResource } from '@/lib/api';
import { ErrorBanner, Field, Modal, Pill, Skeleton, inputClass, primaryButton, ghostButton } from '@/components/ui';
import { CLAIM_STATUS_TONE, CLAIM_TYPE_LABEL, dateTime, inr } from '@/components/trip-ui';

export type TripClaim = {
  id: string;
  type: string;
  amount: string | number;
  description: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  createdBy: { name: string };
  reviewedBy: { name: string } | null;
};

const CLAIM_TYPES = Object.keys(CLAIM_TYPE_LABEL);

export default function TripClaims({
  basePath,
  tripId,
  tripClosed,
  canRaise,
  canReview,
  onChanged,
}: {
  basePath: 'trips' | 'vendor/trips';
  tripId: string;
  tripClosed: boolean;
  canRaise: boolean;
  canReview: boolean;
  onChanged?: () => void;
}) {
  const { data, error, loading, reload } = useResource<TripClaim[]>(`${basePath}/${tripId}/claims`);
  const claims = rows<TripClaim>(data);
  const [raising, setRaising] = useState(false);
  const [form, setForm] = useState({ type: 'LOADING_HALTING', amount: '', description: '' });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reviewing, setReviewing] = useState<{ claim: TripClaim; status: 'APPROVED' | 'REJECTED' } | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  async function raise(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount < 1) {
      setFormError('Enter an amount of at least ₹1.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await api(`${basePath}/${tripId}/claims`, 'POST', {
        type: form.type,
        amount,
        description: form.description.trim() || undefined,
      });
      setRaising(false);
      setForm({ type: 'LOADING_HALTING', amount: '', description: '' });
      reload();
      onChanged?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not raise claim.');
    } finally {
      setSaving(false);
    }
  }

  async function review() {
    if (!reviewing) return;
    setSaving(true);
    setFormError('');
    try {
      await api(`trips/${tripId}/claims/${reviewing.claim.id}/review`, 'PATCH', {
        status: reviewing.status,
        reviewNote: reviewNote.trim() || undefined,
      });
      setReviewing(null);
      setReviewNote('');
      reload();
      onChanged?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not review claim.');
    } finally {
      setSaving(false);
    }
  }

  const pendingTotal = claims.filter((c) => c.status === 'PENDING').reduce((s, c) => s + Number(c.amount), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-800">Claims</p>
          <p className="text-xs text-slate-500">
            {claims.length === 0 ? 'No claims raised' : `${claims.length} claim${claims.length > 1 ? 's' : ''}${pendingTotal ? ` · ${inr(pendingTotal)} awaiting review` : ''}`}
          </p>
        </div>
        {canRaise && !tripClosed && (
          <button type="button" onClick={() => setRaising(true)} className={primaryButton}>+ Raise claim</button>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={reload} />}
      {loading && !data ? (
        <Skeleton className="h-16 w-full" />
      ) : claims.length > 0 ? (
        <ul className="space-y-2">
          {claims.map((c) => (
            <li key={c.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {CLAIM_TYPE_LABEL[c.type] ?? c.type} · <span className="tabular-nums">{inr(c.amount)}</span>
                  </p>
                  {c.description && <p className="mt-0.5 text-sm text-slate-600">{c.description}</p>}
                  <p className="mt-1 text-xs text-slate-400">
                    Raised by {c.createdBy.name} · {dateTime(c.createdAt)}
                    {c.reviewedBy && ` · ${c.status === 'APPROVED' ? 'Approved' : 'Rejected'} by ${c.reviewedBy.name}`}
                  </p>
                  {c.reviewNote && <p className="mt-1 text-xs italic text-slate-500">“{c.reviewNote}”</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Pill tone={CLAIM_STATUS_TONE[c.status]} dot>{c.status.charAt(0) + c.status.slice(1).toLowerCase()}</Pill>
                  {canReview && c.status === 'PENDING' && (
                    <>
                      <button type="button" onClick={() => setReviewing({ claim: c, status: 'APPROVED' })} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">Approve</button>
                      <button type="button" onClick={() => setReviewing({ claim: c, status: 'REJECTED' })} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50">Reject</button>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          Halting or loading charges that are not in the freight can be claimed here. Approved claims are added to the payout.
        </div>
      )}

      {raising && (
        <Modal
          title="Raise a claim"
          subtitle="Approved claims are added to this trip's payout."
          onClose={() => setRaising(false)}
          footer={
            <>
              <button type="button" onClick={() => setRaising(false)} className={ghostButton}>Cancel</button>
              <button type="submit" form="raise-claim-form" disabled={saving} className={primaryButton}>{saving ? 'Submitting…' : 'Submit claim'}</button>
            </>
          }
        >
          <form id="raise-claim-form" onSubmit={raise} className="grid gap-4 sm:grid-cols-2">
            <Field label="Claim type">
              <select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} className={inputClass}>
                {CLAIM_TYPES.map((t) => <option key={t} value={t}>{CLAIM_TYPE_LABEL[t]}</option>)}
              </select>
            </Field>
            <Field label="Amount (₹)">
              <input type="number" min="1" step="0.01" required value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} className={inputClass} />
            </Field>
            <Field label="Details" className="sm:col-span-2">
              <textarea rows={3} maxLength={500} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className={inputClass} placeholder="Waiting time, location, who was informed…" />
            </Field>
            {formError && <p className="text-sm text-red-600 sm:col-span-2">{formError}</p>}
          </form>
        </Modal>
      )}

      {reviewing && (
        <Modal
          title={reviewing.status === 'APPROVED' ? 'Approve claim' : 'Reject claim'}
          subtitle={`${CLAIM_TYPE_LABEL[reviewing.claim.type] ?? reviewing.claim.type} · ${inr(reviewing.claim.amount)}`}
          onClose={() => setReviewing(null)}
          footer={
            <>
              <button type="button" onClick={() => setReviewing(null)} className={ghostButton}>Cancel</button>
              <button type="button" onClick={review} disabled={saving} className={reviewing.status === 'APPROVED' ? primaryButton : 'rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700'}>
                {saving ? 'Saving…' : reviewing.status === 'APPROVED' ? 'Approve' : 'Reject'}
              </button>
            </>
          }
        >
          <Field label="Note for the vendor (optional)">
            <textarea rows={3} maxLength={500} value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} className={inputClass} />
          </Field>
          {formError && <p className="mt-3 text-sm text-red-600">{formError}</p>}
        </Modal>
      )}
    </div>
  );
}
