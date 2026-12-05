import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import LiveTrackingClient from './live-tracking-client';

async function ProtectedLiveTracking() {
  const user = await getCurrentAdmin();

  if (!user) redirect('/login');

  if (user.role !== 'SUPER_ADMIN' && user.role !== 'MANAGER') {
    redirect('/dashboard');
  }

  return <LiveTrackingClient />;
}

export default function LiveTrackingPage() {
  return (
    <Suspense
      fallback={
        <main className="p-8 text-sm text-slate-500">
          Loading live tracking...
        </main>
      }
    >
      <ProtectedLiveTracking />
    </Suspense>
  );
}
