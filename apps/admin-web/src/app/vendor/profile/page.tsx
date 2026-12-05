'use client';

import { useResource } from '@/lib/api';
import { ErrorBanner, Skeleton } from '@/components/ui';

type Profile = {
  name: string;
  vendorCode: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  pan: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  creditDays: number;
  status: string;
  account: { name: string; phone: string | null } | null;
};

function Field({ label, value, full }: { label: string; value: string | null | undefined; full?: boolean }) {
  return (
    <div className={`field${full ? ' full' : ''}`}>
      <label>{label}</label>
      <input readOnly value={value ?? ''} placeholder="—" />
    </div>
  );
}

export default function VendorProfilePage() {
  const { data, error, loading, reload } = useResource<Profile>('vendor/profile');
  const active = data?.status === 'ACTIVE';
  const address = [data?.address, data?.city, data?.state, data?.pincode].filter(Boolean).join(', ');

  return (
    <div className="page active">
      <div className="page-head">
        <div>
          <div className="eyebrow">Account settings</div>
          <h1>Company profile</h1>
          <p className="sub">Your business details managed by DelMoc. Contact operations to update.</p>
        </div>
        <button
          type="button"
          className="btn primary"
          onClick={() => window.dispatchEvent(new CustomEvent('ft-vendor-toast', { detail: 'Contact DelMoc operations to update company details' }))}
        >
          Save changes
        </button>
      </div>

      {error && <div style={{ marginBottom: 20 }}><ErrorBanner message={error} onRetry={reload} /></div>}

      {loading && !data ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : data ? (
        <div className="grid detail-grid">
          <div className="card form-section">
            <h3>Business information</h3>
            <div className="form-grid" style={{ marginTop: 14 }}>
              <Field label="Company legal name" value={data.name} />
              <Field label="Contact person" value={data.contactPerson} />
              <Field label="GSTIN" value={data.gstin} />
              <Field label="PAN" value={data.pan} />
              <Field label="Business email" value={data.email} />
              <Field label="Contact number" value={data.phone} />
              <div className="field full">
                <label>Registered address</label>
                <textarea readOnly rows={3} value={address || ''} placeholder="No address on file" />
              </div>
            </div>
          </div>

          <div className="card form-section">
            <h3>Account information</h3>
            <div className="summary-box" style={{ marginTop: 10 }}>
              <div className="muted" style={{ textTransform: 'uppercase', letterSpacing: 1, fontSize: 10 }}>Vendor account ID</div>
              <h2 style={{ margin: '5px 0 14px' }}>{data.vendorCode ?? '—'}</h2>
              <span className={`status ${active ? 'green' : 'red'}`}>
                {active ? 'Verified account' : 'Inactive'}
              </span>
            </div>
            <div className="summary-row">
              <span>Credit terms</span>
              <b>{data.creditDays} days</b>
            </div>
            <div className="summary-row">
              <span>Default currency</span>
              <b>INR (₹)</b>
            </div>
            {data.account && (
              <>
                <div className="summary-row">
                  <span>Signed in as</span>
                  <b>{data.account.name}</b>
                </div>
                <div className="summary-row">
                  <span>Login phone</span>
                  <b>{data.account.phone ?? '—'}</b>
                </div>
              </>
            )}
            <p className="muted" style={{ marginTop: 16, fontSize: 11 }}>To change these details, contact DelMoc operations.</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
