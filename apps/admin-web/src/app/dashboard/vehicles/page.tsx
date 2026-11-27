import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import VehiclesClient from './vehicles-client';

async function ProtectedVehicles() {
  const user = await getCurrentAdmin();

  if (!user) redirect('/login');

  if (user.role !== 'SUPER_ADMIN' && user.role !== 'MANAGER') {
    redirect('/dashboard');
  }

  return <VehiclesClient user={user} />;
}

export default function VehiclesPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading vehicles...</p>
        </main>
      }
    >
      <ProtectedVehicles />
    </Suspense>
  );
}
