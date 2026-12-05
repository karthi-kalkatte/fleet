import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getCurrentVendor } from '@/lib/server/auth';
import VendorLayoutShell from './vendor-layout-shell';
import './vendor.css';

export const metadata: Metadata = {
  title: { template: '%s — FleetTrack Vendor', default: 'FleetTrack Vendor' },
  description: 'Vendor portal — manage bookings, track shipments, and view invoices.',
  manifest: '/manifest-vendor.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'FT Vendor',
    startupImage: [{ url: '/icons/icon-vendor.svg' }],
  },
  icons: { apple: '/icons/icon-vendor.svg', icon: '/icons/icon-vendor.svg' },
};

async function ProtectedVendorLayout({ children }: { children: React.ReactNode }) {
  await connection();

  const user = await getCurrentVendor();

  if (!user) redirect('/login');

  return <VendorLayoutShell user={user}>{children}</VendorLayoutShell>;
}

export default function VendorLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading FleetTrack...</p>
        </main>
      }
    >
      <ProtectedVendorLayout>{children}</ProtectedVendorLayout>
    </Suspense>
  );
}
