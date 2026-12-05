'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useResource } from '@/lib/api';
import { ErrorBanner, Skeleton } from '@/components/ui';
import TripDocuments, { type TripDocumentsTrip } from '@/components/trip-documents';
import TripSettlement from '@/components/trip-settlement';
import TripClaims from '@/components/trip-claims';
import TripLedger from '@/components/trip-ledger';
import { shortDate } from '@/components/trip-ui';
import { PAYMENT_VIEW, STATUS_VIEW, JourneyTimeline, RouteLine, Section, useAutoRefresh } from '@/components/vendor-ui';
import type { LrDetailsApi } from '@/components/lr-form';

type VendorTripDetail = TripDocumentsTrip & {
  tripNumber: string;
  startLocation: string;
  endLocation: string;
  scheduledDate: string | null;
  vehicleType: string | null;
  vehicle: { registrationNumber: string };
  driver: { user: { name: string; phone?: string } };
  lrDetails: LrDetailsApi | null;
  paymentStatus?: string;
  balance?: number;
  payable?: number;
};

export default function VendorTripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useResource<VendorTripDetail>(`vendor/trips/${id}`);
  useAutoRefresh(reload);

  if (loading && !data) {
    return (
      <div className="page active">
        <Skeleton className="mb-5 h-6 w-24" />
        <Skeleton className="mb-5 h-44 w-full rounded-2xl" />
        <div className="grid gap-5 lg:grid-cols-2">
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </div>
    );
  }
  if (error) return <ErrorBanner message={error} onRetry={reload} />;
  if (!data) return null;

  const closed = data.status === 'APPROVED' || data.status === 'CANCELLED';
  const st = STATUS_VIEW[data.status] ?? { label: data.status, cls: 'gray' };
  const pay = data.paymentStatus ? PAYMENT_VIEW[data.paymentStatus] : null;
  const type = data.vehicleType ? data.vehicleType.charAt(0) + data.vehicleType.slice(1).toLowerCase() : null;

  return (
    <div className="page active">
      <Link href="/vendor/trips" className="btn small secondary" style={{ marginBottom: 18 }}>
        ← Back to bookings
      </Link>

      <div className="card" style={{ padding: 24, marginBottom: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div>
            <div className="eyebrow">{data.tripNumber}</div>
            <h1 style={{ marginBottom: 14 }}>{data.lrNumber ? `LR ${data.lrNumber}` : 'LR not filled yet'}</h1>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className={`status ${st.cls}`}>{st.label}</span>
            {pay && <span className={`status ${pay.cls}`}>{pay.label}</span>}
          </div>
        </div>
        <RouteLine from={data.startLocation} to={data.endLocation} />
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginTop: 20 }}>
          {[
            { label: 'Pickup date', value: shortDate(data.scheduledDate) },
            { label: 'Vehicle', value: `${data.vehicle.registrationNumber}${type ? ` · ${type}` : ''}` },
            { label: 'Driver', value: data.driver.user.name },
            { label: 'Driver phone', value: data.driver.user.phone ?? '—' },
            ...(data.balance !== undefined ? [{ label: 'Balance pending', value: `₹${Number(data.balance).toLocaleString('en-IN')}` }] : []),
          ].map((item) => (
            <div key={item.label} className="summary-box" style={{ padding: 13 }}>
              <div className="muted" style={{ textTransform: 'uppercase', letterSpacing: 1, fontSize: 10 }}>{item.label}</div>
              <b style={{ fontSize: 13 }}>{item.value}</b>
            </div>
          ))}
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.4fr)', gap: 18, marginBottom: 18 }}>
        <Section title="Trip journey" subtitle="Updated by DelMoc and the driver">
          <JourneyTimeline trip={data} />
        </Section>
        <Section title="Documents" subtitle="Fill LR details and upload the POD. DelMoc verifies each one.">
          <TripDocuments basePath="vendor/trips" trip={data} printHref={`/vendor/trips/${data.id}/lr`} onSaved={reload} />
        </Section>
      </div>

      <div style={{ display: 'grid', gap: 18 }}>
        <Section title="Payment summary" subtitle="Freight and charges for this trip, plus approved claims, less payments received.">
          <TripSettlement basePath="vendor/trips" tripId={data.id} canRecordPayment={false} />
        </Section>
        <Section title="Trip ledger" subtitle="Every charge, claim, payment and document update, with who made it and when.">
          <TripLedger basePath="vendor/trips" tripId={data.id} />
        </Section>
        <Section title="Claims" subtitle="Raise halting, loading or other claims. Approved claims are added to your payout.">
          <TripClaims basePath="vendor/trips" tripId={data.id} tripClosed={closed} canRaise canReview={false} onChanged={reload} />
        </Section>
      </div>
    </div>
  );
}
