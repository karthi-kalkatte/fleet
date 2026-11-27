import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import DriversClient from './drivers-client';

async function ProtectedDrivers() {
  const user = await getCurrentAdmin();

  if (!user) redirect('/login');

  if (user.role !== 'SUPER_ADMIN' && user.role !== 'MANAGER') {
    redirect('/dashboard');
  }

  return <DriversClient user={user} />;
}

function DriversLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50">
      <p className="text-sm text-slate-500">Loading drivers...</p>
    </main>
  );
}

export default function DriversPage() {
  return (
    <Suspense fallback={<DriversLoading />}>
      <ProtectedDrivers />
    </Suspense>
  );
}
