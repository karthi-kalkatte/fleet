import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import DashboardShell from './dashboard-shell';

async function ProtectedDashboard() {
  const user = await getCurrentAdmin();

  if (!user) {
    redirect('/login');
  }

  return <DashboardShell user={user} />;
}

function DashboardLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="text-sm text-slate-500">
        Loading FleetTrack dashboard...
      </div>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <ProtectedDashboard />
    </Suspense>
  );
}
