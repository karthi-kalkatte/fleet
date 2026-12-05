'use client';

import { useState } from 'react';

function ftToast(msg: string) {
  window.dispatchEvent(new CustomEvent('ft-vendor-toast', { detail: msg }));
}

type Vehicle = {
  kind: string;
  name: string;
  reg: string;
  transporter: string;
  capacity: string;
  body: string;
  route: string;
  price: string;
  bg?: string;
  emoji: string;
};

const VEHICLES: Vehicle[] = [
  { kind: 'container', name: '32 FT Container', reg: 'KA-01-AB-1234', transporter: 'ABC Logistics', capacity: '14 Ton', body: 'Closed', route: 'BLR → MAA', price: '₹28,000', emoji: '🚛' },
  { kind: 'open', name: '20 FT Open Truck', reg: 'KA-05-CD-5678', transporter: 'ABC Logistics', capacity: '9 Ton', body: 'Open', route: 'BLR → MAA', price: '₹22,000', bg: 'linear-gradient(140deg,#f5eee2,#fbf9f4)', emoji: '🚚' },
  { kind: 'container', name: '32 FT Multi-Axle', reg: 'TN-22-EF-9012', transporter: 'South Cargo', capacity: '16 Ton', body: 'Container', route: 'BLR → MAA', price: '₹31,500', bg: 'linear-gradient(140deg,#e7f2ee,#f8fbfa)', emoji: '🚛' },
  { kind: 'closed', name: '14 FT Closed Body', reg: 'KA-03-GH-3456', transporter: 'City Movers', capacity: '4 Ton', body: 'Closed', route: 'BLR → MAA', price: '₹16,500', bg: 'linear-gradient(140deg,#eeeafa,#faf9fd)', emoji: '🚚' },
  { kind: 'trailer', name: '40 FT Flatbed Trailer', reg: 'TN-09-JK-7788', transporter: 'South Cargo', capacity: '25 Ton', body: 'Flatbed', route: 'BLR → MAA', price: '₹38,000', bg: 'linear-gradient(140deg,#f6ebeb,#fcf8f8)', emoji: '🚛' },
  { kind: 'open', name: '17 FT Open Truck', reg: 'KA-51-LM-1122', transporter: 'City Movers', capacity: '6 Ton', body: 'Open', route: 'BLR → MAA', price: '₹19,000', bg: 'linear-gradient(140deg,#eaf0f7,#fafbfd)', emoji: '🚚' },
];

const FILTERS = [
  { value: 'all', label: 'All vehicles' },
  { value: 'container', label: 'Container' },
  { value: 'open', label: 'Open truck' },
  { value: 'trailer', label: 'Trailer' },
  { value: 'closed', label: 'Closed body' },
];

type Modal = {
  title: string;
  body: React.ReactNode;
  submitText: string;
  onSubmit: () => void;
};

export default function VendorVehiclesPage() {
  const [filter, setFilter] = useState('all');
  const [modal, setModal] = useState<Modal | null>(null);

  const visible = filter === 'all' ? VEHICLES : VEHICLES.filter((v) => v.kind === filter);

  function openDetails(v: Vehicle) {
    setModal({
      title: 'Vehicle details',
      body: (
        <>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', background: '#f4f7fc', borderRadius: 13, padding: 17, marginBottom: 17 }}>
            <div style={{ fontSize: 43 }}>{v.emoji}</div>
            <div>
              <h2 style={{ margin: '0 0 4px', fontSize: 19 }}>{v.name}</h2>
              <div className="muted">{v.reg} · Admin verified</div>
            </div>
          </div>
          <div className="form-grid">
            <div className="summary-box"><div className="muted">CAPACITY</div><b>{v.capacity}</b></div>
            <div className="summary-box"><div className="muted">TRANSPORTER</div><b>{v.transporter}</b></div>
            <div className="summary-box"><div className="muted">ROUTE</div><b>{v.route}</b></div>
            <div className="summary-box"><div className="muted">AVAILABILITY</div><b style={{ color: 'var(--green)' }}>Available</b></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 18 }}>
            <span className="muted">Admin-approved selling price</span>
            <strong style={{ fontSize: 23 }}>{v.price}</strong>
          </div>
          <p className="muted">Final booking is subject to live availability validation and confirmation.</p>
        </>
      ),
      submitText: 'Book this vehicle',
      onSubmit: () => { setModal(null); openBook(v); },
    });
  }

  function openBook(v: Vehicle) {
    setModal({
      title: 'Confirm vehicle booking',
      body: (
        <>
          <div className="summary-box" style={{ marginBottom: 16 }}>
            <div className="muted">SELECTED VEHICLE</div>
            <h3 style={{ margin: '4px 0' }}>{v.name}</h3>
            <div className="muted">{v.reg} · {v.route}</div>
          </div>
          <div className="form-grid">
            <div className="field"><label>Pickup date</label><input type="date" defaultValue="2026-12-10" /></div>
            <div className="field"><label>Required quantity</label>
              <select><option>1 vehicle</option><option>2 vehicles</option><option>3 vehicles</option></select>
            </div>
            <div className="field full"><label>Material / goods description</label><input placeholder="e.g. Industrial components" /></div>
            <div className="field full"><label>Special instructions (optional)</label><textarea rows={2} placeholder="Loading requirements, contact details…" /></div>
          </div>
          <div className="summary-box" style={{ marginTop: 14 }}>
            <div className="summary-row"><span>Admin-approved freight per vehicle</span><b>{v.price}</b></div>
            <div className="summary-row"><span>Booking type</span><b>Prototype demo</b></div>
          </div>
          <p className="muted" style={{ marginTop: 10 }}>This is a prototype demo — booking requests are not sent to DelMoc. Contact your operations team to confirm a real booking.</p>
        </>
      ),
      submitText: 'Submit booking (demo)',
      onSubmit: () => { setModal(null); ftToast('Demo booking submitted — not sent to DelMoc'); },
    });
  }

  return (
    <div className="page active">
      <div className="page-head">
        <div>
          <div className="eyebrow">Vehicle marketplace</div>
          <h1>Find your next vehicle</h1>
          <p className="sub">Explore admin-verified vehicles and book transportation for your route.</p>
        </div>
        <button
          type="button"
          className="btn secondary"
          onClick={() => ftToast('Contact your DelMoc operations team to request a vehicle')}
        >
          ＋ Request a vehicle
        </button>
      </div>

      <div className="card search-panel">
        <div className="search-fields">
          <div className="field"><label>Pickup location</label><input defaultValue="Bengaluru" placeholder="From city or location" /></div>
          <div className="field"><label>Delivery location</label><input defaultValue="Chennai" placeholder="To city or location" /></div>
          <div className="field"><label>Pickup date</label><input type="date" defaultValue="2026-12-10" /></div>
          <div className="field">
            <label>Vehicle type</label>
            <select>
              <option value="all">All vehicle types</option>
              <option>32 FT Container</option>
              <option>20 FT Open</option>
              <option>Trailer</option>
              <option>14 FT Closed</option>
            </select>
          </div>
          <button type="button" className="btn primary" onClick={() => ftToast('Searching available vehicles from Bengaluru → Chennai')}>
            ⌕ Search vehicles
          </button>
        </div>
        <div className="filter-row">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`filter-chip ${filter === f.value ? 'active' : ''}`}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
          <span style={{ marginLeft: 'auto', color: 'var(--muted)', fontSize: 11, alignSelf: 'center' }}>
            Prices include admin-approved freight rates
          </span>
        </div>
      </div>

      <div className="toolbar">
        <div>
          <b>{visible.length} vehicles available</b>
          <span className="muted"> · Based on your search</span>
        </div>
        <select
          className="search-mini"
          style={{ minWidth: 180, cursor: 'pointer' }}
          onChange={() => ftToast('Vehicle list sorted')}
        >
          <option>Recommended</option>
          <option>Price: low to high</option>
          <option>Capacity: high to low</option>
        </select>
      </div>

      <div className="grid vehicle-grid">
        {visible.map((v) => (
          <article key={v.reg} className="card vehicle-card" data-kind={v.kind}>
            <div className="vehicle-art" style={v.bg ? { background: v.bg } : undefined}>
              <span className="vehicle-placeholder">{v.emoji}</span>
              <span className="status green vehicle-tag">● Available</span>
            </div>
            <div className="vehicle-body">
              <div className="vehicle-title">
                <div>
                  <h3>{v.name}</h3>
                  <p>{v.reg} · {v.transporter}</p>
                </div>
                <span className="status blue">Verified</span>
              </div>
              <div className="specs">
                <div><span>Capacity</span><b>{v.capacity}</b></div>
                <div><span>Body type</span><b>{v.body}</b></div>
                <div><span>Route</span><b>{v.route}</b></div>
              </div>
              <div className="price-line">
                <div>
                  <div className="muted">Admin-approved freight</div>
                  <div className="price">{v.price} <small>/ trip</small></div>
                </div>
                <span className="muted">~350 km</span>
              </div>
              <div className="vehicle-actions">
                <button type="button" className="btn secondary small" onClick={() => openDetails(v)}>
                  View details
                </button>
                <button type="button" className="btn primary small" onClick={() => openBook(v)}>
                  Book now →
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <p className="footer-note">
        Vehicle availability and prices shown are illustrative prototype data. Final availability is confirmed by FleetTrack.
      </p>

      {modal && (
        <div className="modal-backdrop show" onClick={(e) => { if (e.target === e.currentTarget) setModal(null); }}>
          <div className="modal-box">
            <div className="modal-head">
              <h3>{modal.title}</h3>
              <button type="button" className="modal-close" onClick={() => setModal(null)}>×</button>
            </div>
            <div className="modal-content">{modal.body}</div>
            <div className="modal-foot">
              <button type="button" className="btn secondary" onClick={() => setModal(null)}>Cancel</button>
              <button type="button" className="btn primary" onClick={modal.onSubmit}>{modal.submitText}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
