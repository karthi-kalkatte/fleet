import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import TripsClient from './trips-client';

async function ProtectedTrips() {
  const user = await getCurrentAdmin();

  if (!user) redirect('/login');

  if (user.role !== 'SUPER_ADMIN' && user.role !== 'MANAGER') {
    redirect('/dashboard');
  }

  return <TripsClient user={user} />;
}

export default function TripsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading trips...</p>
        </main>
      }
    >
      <ProtectedTrips />
    </Suspense>
  );
}
