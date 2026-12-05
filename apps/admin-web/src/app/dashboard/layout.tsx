import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getCurrentAdmin } from '@/lib/server/auth';
import DashboardLayoutShell from './dashboard-layout-shell';

export const metadata: Metadata = {
  title: { template: '%s — FleetTrack Admin', default: 'FleetTrack Admin' },
  description: 'Fleet management and operations portal for administrators.',
  manifest: '/manifest-admin.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'FT Admin',
    startupImage: [{ url: '/icons/icon-admin.svg' }],
  },
  icons: { apple: '/icons/icon-admin.svg', icon: '/icons/icon-admin.svg' },
};

async function ProtectedDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  const user = await getCurrentAdmin();

  if (!user) redirect('/login');

  return (
    <DashboardLayoutShell user={user}>
      {children}
    </DashboardLayoutShell>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading FleetTrack...</p>
        </main>
      }
    >
      <ProtectedDashboardLayout>
        {children}
      </ProtectedDashboardLayout>
    </Suspense>
  );
}
