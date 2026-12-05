'use client';

import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { ErrorBanner, ghostButton, primaryButton } from '@/components/ui';
import { LrForm, lrFromApi, lrToApi, type LrDetailsApi, type LrState } from '@/components/lr-form';
import { DocStatus } from '@/components/trip-ui';

export type TripDocumentsTrip = {
  id: string;
  status: string;
  lrNumber?: string | null;
  lrDetails?: LrDetailsApi | null;
  podDocKey?: string | null;
  lrSubmittedAt?: string | null;
  lrConfirmedAt?: string | null;
  podSubmittedAt?: string | null;
  podConfirmedAt?: string | null;
};

const POD_TYPES = 'application/pdf,image/jpeg,image/png,image/webp';

export default function TripDocuments({
  basePath,
  trip,
  printHref,
  onSaved,
  confirmable = false,
}: {
  basePath: 'trips' | 'vendor/trips';
  trip: TripDocumentsTrip;
  printHref: string;
  onSaved: () => void;
  confirmable?: boolean;
}) {
  const locked = trip.status === 'APPROVED';
  const [lr, setLr] = useState<LrState>(() => lrFromApi(trip.lrDetails));
  const [lrNumber, setLrNumber] = useState(trip.lrNumber ?? '');
  const [lrSaving, setLrSaving] = useState(false);
  const [lrMessage, setLrMessage] = useState('');
  const [lrError, setLrError] = useState('');
  const [podUploading, setPodUploading] = useState(false);
  const [podError, setPodError] = useState('');
  const [podOpening, setPodOpening] = useState(false);

  const [syncedTrip, setSyncedTrip] = useState(trip);
  if (syncedTrip !== trip) {
    setSyncedTrip(trip);
    setLr(lrFromApi(trip.lrDetails));
    setLrNumber(trip.lrNumber ?? '');
    setLrMessage('');
    setLrError('');
  }

  async function saveLr() {
    setLrSaving(true);
    setLrError('');
    setLrMessage('');
    try {
      await api(`${basePath}/${trip.id}/lr`, 'PATCH', {
        lrNumber: lrNumber.trim() || undefined,
        lrDetails: lrToApi(lr),
      });
      setLrMessage('LR saved.');
      onSaved();
    } catch (err) {
      setLrError(err instanceof Error ? err.message : 'Could not save LR.');
    } finally {
      setLrSaving(false);
    }
  }

  async function uploadPod(file: File) {
    setPodUploading(true);
    setPodError('');
    try {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch(`/api/backend/${basePath}/${trip.id}/pod`, {
        method: 'POST',
        body,
        cache: 'no-store',
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const message = data && typeof data === 'object' && 'message' in data ? String((data as { message: unknown }).message) : 'Upload failed.';
        throw new Error(message);
      }
      onSaved();
    } catch (err) {
      setPodError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setPodUploading(false);
    }
  }

  async function confirm(target: 'LR' | 'POD') {
    setLrError('');
    setPodError('');
    try {
      await api(`trips/${trip.id}/confirm`, 'POST', { target });
      onSaved();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not confirm.';
      if (target === 'LR') setLrError(message);
      else setPodError(message);
    }
  }

  async function openPod() {
    setPodOpening(true);
    setPodError('');
    try {
      const { url } = await api<{ url: string }>(`${basePath}/${trip.id}/pod-url`);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setPodError(err instanceof Error ? err.message : 'Could not open POD.');
    } finally {
      setPodOpening(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <DocStatus label="LR" submittedAt={trip.lrSubmittedAt} confirmedAt={trip.lrConfirmedAt} />
        <DocStatus label="POD" submittedAt={trip.podSubmittedAt} confirmedAt={trip.podConfirmedAt} />
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-800">Lorry receipt (LR)</p>
            <p className="text-xs text-slate-500">{trip.lrNumber ? `LR no. ${trip.lrNumber}` : 'Not yet generated'}</p>
          </div>
          <div className="flex items-center gap-2">
            {confirmable && trip.lrSubmittedAt && !trip.lrConfirmedAt && (
              <button type="button" onClick={() => confirm('LR')} className={primaryButton}>Confirm LR</button>
            )}
            <Link href={printHref} target="_blank" className={ghostButton}>Open printable LR</Link>
          </div>
        </div>

        <label className="block text-sm font-medium text-slate-700">
          LR number
          <input
            maxLength={50}
            value={lrNumber}
            onChange={(e) => setLrNumber(e.target.value)}
            disabled={locked}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
            placeholder="Leave blank to use the docket number"
          />
        </label>

        <LrForm value={lr} onChange={setLr} disabled={locked} />

        {lrError && <ErrorBanner message={lrError} />}
        {lrMessage && <p className="text-sm text-emerald-600">{lrMessage}</p>}
        {!locked && (
          <div className="flex justify-end">
            <button type="button" onClick={saveLr} disabled={lrSaving} className={primaryButton}>
              {lrSaving ? 'Saving…' : 'Save LR'}
            </button>
          </div>
        )}
      </section>

      <section className="space-y-3 border-t border-slate-200 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-800">Proof of delivery (POD)</p>
            <p className="text-xs text-slate-500">{trip.podDocKey ? 'Uploaded' : 'Not uploaded yet'}</p>
          </div>
          <div className="flex items-center gap-2">
            {trip.podDocKey && (
              <button type="button" onClick={openPod} disabled={podOpening} className={ghostButton}>
                {podOpening ? 'Opening…' : 'View POD'}
              </button>
            )}
            {confirmable && trip.podSubmittedAt && !trip.podConfirmedAt && (
              <button type="button" onClick={() => confirm('POD')} className={primaryButton}>Confirm POD</button>
            )}
            {!locked && (
              <label className={`${primaryButton} cursor-pointer`}>
                {podUploading ? 'Uploading…' : trip.podDocKey ? 'Replace POD' : 'Upload POD'}
                <input
                  type="file"
                  accept={POD_TYPES}
                  disabled={podUploading}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) uploadPod(file);
                  }}
                />
              </label>
            )}
          </div>
        </div>
        <p className="text-xs text-slate-400">PDF, JPEG, PNG or WebP, up to 10 MB.</p>
        {podError && <ErrorBanner message={podError} />}
      </section>
    </div>
  );
}
