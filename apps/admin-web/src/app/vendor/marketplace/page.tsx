'use client';

import { Suspense, useState } from 'react';
import { rows, useResource } from '@/lib/api';
import { ErrorBanner, Skeleton } from '@/components/ui';
import { inr, shortDate } from '@/components/trip-ui';

type BidStatus = 'SUBMITTED' | 'SELECTED' | 'NOT_SELECTED';

type Requirement = {
  id: string;
  requirementNumber: string;
  fromLocation: string;
  toLocation: string;
  vehicleType: string;
  capacity: string;
  loadingDate: string;
  reportingTime: string;
  quantity: number;
  expectedFreight: string | null;
  instructions: string | null;
  reference: string | null;
  myBid: { id: string; amount: string; quantity: number; vehicleNumber: string | null; availability: string; status: BidStatus } | null;
};

type MyBid = {
  id: string;
  amount: string;
  quantity: number;
  vehicleNumber: string | null;
  availability: string;
  note: string | null;
  status: BidStatus;
  createdAt: string;
  requirement: { requirementNumber: string; fromLocation: string; toLocation: string; loadingDate: string; vehicleType: string };
};

type Award = {
  id: string;
  freight: string;
  vehicleNumber: string;
  driverName: string | null;
  driverPhone: string | null;
  awardedAt: string;
  requirement: { requirementNumber: string; fromLocation: string; toLocation: string; loadingDate: string; reportingTime: string; vehicleType: string };
};

const BID_VIEW: Record<BidStatus, { label: string; cls: string }> = {
  SUBMITTED: { label: 'Under review', cls: 'amber' },
  SELECTED: { label: 'Selected', cls: 'green' },
  NOT_SELECTED: { label: 'Not selected', cls: 'gray' },
};

const AVAILABILITY = ['Confirmed available', 'Available on reporting date', 'Subject to confirmation'];

type Tab = 'loads' | 'bids' | 'awards';

async function call(path: string, method: string, body: unknown) {
  const res = await fetch(`/api/backend/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = Array.isArray(data.message) ? data.message.join(', ') : data.message;
    throw new Error(message ?? 'Request failed');
  }
  return data;
}

function ftToast(msg: string) {
  window.dispatchEvent(new CustomEvent('ft-vendor-toast', { detail: msg }));
}

function MarketplaceContent() {
  const [tab, setTab] = useState<Tab>('loads');
  const loads = useResource<unknown>('vendor/marketplace/requirements');
  const bids = useResource<unknown>('vendor/marketplace/bids');
  const awards = useResource<unknown>('vendor/marketplace/awards');
  const [bidFor, setBidFor] = useState<Requirement | null>(null);

  const openList = rows<Requirement>(loads.data);
  const bidList = rows<MyBid>(bids.data);
  const awardList = rows<Award>(awards.data);

  const reloadAll = () => {
    loads.reload();
    bids.reload();
    awards.reload();
  };

  return (
    <div className="page active">
      <div className="page-head">
        <div>
          <div className="eyebrow">Supplier marketplace</div>
          <h1>Available loads</h1>
          <p className="sub">Open vehicle requirements from DelMoc. Submit your best rate; DelMoc chooses the supplier.</p>
        </div>
      </div>

      <div className="filter-row" style={{ marginBottom: 18 }}>
        {([
          ['loads', `Available loads (${openList.length})`],
          ['bids', `My bids (${bidList.length})`],
          ['awards', `Confirmed (${awardList.length})`],
        ] as [Tab, string][]).map(([value, label]) => (
          <button key={value} type="button" className={`filter-chip ${tab === value ? 'active' : ''}`} onClick={() => setTab(value)}>
            {label}
          </button>
        ))}
      </div>

      {(loads.error || bids.error || awards.error) && (
        <div style={{ marginBottom: 20 }}>
          <ErrorBanner message={(loads.error ?? bids.error ?? awards.error)!} onRetry={reloadAll} />
        </div>
      )}

      {tab === 'loads' && (
        loads.loading && !loads.data ? <Skeleton className="h-64 w-full rounded-2xl" /> :
        openList.length === 0 ? <div className="card empty">No open requirements right now. New loads appear here as DelMoc posts them.</div> :
        <div className="grid vehicle-grid">
          {openList.map((r) => {
            const bid = r.myBid;
            const view = bid ? BID_VIEW[bid.status] : null;
            return (
              <article key={r.id} className="card vehicle-card">
                <div className="vehicle-body">
                  <div className="vehicle-title">
                    <div>
                      <h3>{r.fromLocation} → {r.toLocation}</h3>
                      <p>{r.requirementNumber} · {shortDate(r.loadingDate)}, {r.reportingTime}</p>
                    </div>
                    {view ? <span className={`status ${view.cls}`}>{view.label}</span> : <span className="status blue">Open</span>}
                  </div>
                  <div className="specs">
                    <div><span>Vehicle</span><b>{r.vehicleType}</b></div>
                    <div><span>Capacity</span><b>{r.capacity}</b></div>
                    <div><span>Vehicles</span><b>{r.quantity}</b></div>
                  </div>
                  {r.instructions && <p className="muted" style={{ margin: '0 0 6px' }}>{r.instructions}</p>}
                  <div className="price-line">
                    <div>
                      <div className="muted">Expected freight</div>
                      <div className="price">{r.expectedFreight ? inr(r.expectedFreight) : 'Quote now'} {r.expectedFreight && <small>/ vehicle</small>}</div>
                    </div>
                    {bid && <span className="muted">Your bid {inr(bid.amount)}</span>}
                  </div>
                  <div className="vehicle-actions">
                    <button type="button" className="btn primary small" onClick={() => setBidFor(r)} disabled={bid !== null && bid.status !== 'SUBMITTED'}>
                      {bid ? 'Update bid' : 'Submit bid →'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {tab === 'bids' && (
        bids.loading && !bids.data ? <Skeleton className="h-64 w-full rounded-2xl" /> :
        bidList.length === 0 ? <div className="card empty">You have not submitted any bids yet.</div> :
        <div className="card">
          <div className="card-body">
            {bidList.map((b) => {
              const view = BID_VIEW[b.status];
              return (
                <div key={b.id} className="booking-row">
                  <div>
                    <b>{b.requirement.requirementNumber}</b>
                    <div className="muted">{b.requirement.vehicleType} · {shortDate(b.requirement.loadingDate)}</div>
                  </div>
                  <div>
                    <b>{b.requirement.fromLocation} → {b.requirement.toLocation}</b>
                    <div className="muted">{b.quantity} vehicle(s) · {b.vehicleNumber ?? 'Vehicle not named'}</div>
                  </div>
                  <div><b>{inr(b.amount)}</b><div className="muted">Your rate</div></div>
                  <div><span className={`status ${view.cls}`}>{view.label}</span></div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'awards' && (
        awards.loading && !awards.data ? <Skeleton className="h-64 w-full rounded-2xl" /> :
        awardList.length === 0 ? <div className="card empty">No confirmed loads yet. Awarded bids appear here.</div> :
        <div className="grid" style={{ gap: 14 }}>
          {awardList.map((a) => (
            <div key={a.id} className="card" style={{ padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <span className="load-id muted">{a.requirement.requirementNumber}</span>
                  <h3 style={{ margin: '5px 0' }}>{a.requirement.fromLocation} → {a.requirement.toLocation}</h3>
                  <div className="muted">{a.requirement.vehicleType} · Reporting {shortDate(a.requirement.loadingDate)}, {a.requirement.reportingTime}</div>
                </div>
                <span className="status green">Confirmed</span>
              </div>
              <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginTop: 14 }}>
                <div className="summary-box"><div className="muted">Vehicle</div><b>{a.vehicleNumber}</b></div>
                <div className="summary-box"><div className="muted">Driver</div><b>{a.driverName ?? '—'}{a.driverPhone ? ` · ${a.driverPhone}` : ''}</b></div>
                <div className="summary-box"><div className="muted">Freight</div><b>{inr(a.freight)}</b></div>
              </div>
            </div>
          ))}
        </div>
      )}

      {bidFor && (
        <BidModal
          requirement={bidFor}
          onClose={() => setBidFor(null)}
          onSaved={() => {
            setBidFor(null);
            reloadAll();
          }}
        />
      )}

      <p className="footer-note">Only your own bids are shown. DelMoc selects suppliers on availability, reliability and rate.</p>
    </div>
  );
}

function BidModal({ requirement, onClose, onSaved }: { requirement: Requirement; onClose: () => void; onSaved: () => void }) {
  const existing = requirement.myBid;
  const [amount, setAmount] = useState(existing?.amount ? String(Number(existing.amount)) : '');
  const [quantity, setQuantity] = useState(String(existing?.quantity ?? 1));
  const [vehicleNumber, setVehicleNumber] = useState(existing?.vehicleNumber ?? '');
  const [availability, setAvailability] = useState(existing?.availability ?? AVAILABILITY[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call(`vendor/marketplace/requirements/${requirement.id}/bids`, 'POST', {
        amount: Number(amount),
        quantity: Number(quantity),
        vehicleNumber: vehicleNumber.trim() || undefined,
        availability,
        note: note.trim() || undefined,
      });
      ftToast(existing ? 'Bid updated and sent to DelMoc' : 'Bid submitted to DelMoc');
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit bid');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop show" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box">
        <div className="modal-head">
          <h3>{existing ? 'Update your bid' : 'Submit your bid'}</h3>
          <button type="button" className="modal-close" onClick={onClose}>×</button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-content">
            <div className="summary-box" style={{ marginBottom: 16 }}>
              <div className="muted">{requirement.requirementNumber} · {requirement.vehicleType} · {requirement.capacity}</div>
              <h3 style={{ margin: '4px 0' }}>{requirement.fromLocation} → {requirement.toLocation}</h3>
              <div className="muted">{shortDate(requirement.loadingDate)}, {requirement.reportingTime} · {requirement.quantity} vehicle(s)</div>
            </div>
            {error && <div style={{ marginBottom: 14 }}><ErrorBanner message={error} /></div>}
            <div className="form-grid">
              <div className="field"><label>Your rate per vehicle (₹) *</label><input required type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 26000" /></div>
              <div className="field"><label>Vehicles offered *</label><input required type="number" min={1} max={requirement.quantity} value={quantity} onChange={(e) => setQuantity(e.target.value)} /></div>
              <div className="field"><label>Vehicle number</label><input value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} placeholder="e.g. KA 59 10 2345" /></div>
              <div className="field"><label>Availability *</label>
                <select value={availability} onChange={(e) => setAvailability(e.target.value)}>
                  {AVAILABILITY.map((a) => <option key={a}>{a}</option>)}
                </select>
              </div>
              <div className="field full"><label>Note to DelMoc</label><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Driver details, vehicle condition or special terms" /></div>
            </div>
            <p className="muted" style={{ marginTop: 12 }}>Your quotation is confidential. Other suppliers cannot see your amount.</p>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Submitting…' : existing ? 'Update bid' : 'Submit bid'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function VendorMarketplacePage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <MarketplaceContent />
    </Suspense>
  );
}
