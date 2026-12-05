'use client';

import { useState } from 'react';
import { Modal, inputClass, primaryButton } from '@/components/ui';

export type BidTarget =
  | { kind: 'vehicle'; id: string; label: string }
  | { kind: 'route'; id: string; label: string };

export default function BidModal({
  target,
  onClose,
  onPlaced,
}: {
  target: BidTarget;
  onClose: () => void;
  onPlaced: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/backend/partner/bids', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(target.kind === 'vehicle' ? { vehicleId: target.id } : { bookingId: target.id }),
          amount: Number(amount),
          note: note.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(Array.isArray(body.message) ? body.message.join(', ') : body.message ?? 'Failed to place bid');
      }
      onPlaced();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to place bid');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      onClose={onClose}
      title="Place a bid"
      footer={
        <button type="submit" form="partner-bid-form" disabled={saving} className={primaryButton}>
          {saving ? 'Submitting…' : 'Submit bid'}
        </button>
      }
    >
      <form id="partner-bid-form" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">
          Bidding on <span className="font-semibold text-slate-900">{target.label}</span>
        </p>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">Bid amount (₹)</label>
          <input
            className={inputClass}
            type="number"
            inputMode="decimal"
            min="1"
            step="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">Note (optional)</label>
          <textarea
            className={inputClass}
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </Modal>
  );
}
