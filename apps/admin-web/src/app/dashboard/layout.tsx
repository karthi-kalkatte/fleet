import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getCurrentAdmin } from '@/lib/server/auth';
import DashboardLayoutShell from './dashboard-layout-shell';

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
