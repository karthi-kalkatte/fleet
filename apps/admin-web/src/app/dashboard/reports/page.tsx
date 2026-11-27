import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getCurrentAdmin } from '@/lib/server/auth';
import ReportsClient from './reports-client';

async function ProtectedReports() {
  await connection();
  const user = await getCurrentAdmin();

  if (!user) redirect('/login');

  if (
    user.role !== 'SUPER_ADMIN' &&
    user.role !== 'MANAGER' &&
    user.role !== 'ACCOUNTANT'
  ) {
    redirect('/dashboard');
  }

  return <ReportsClient />;
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading reports...</p>
        </main>
      }
    >
      <ProtectedReports />
    </Suspense>
  );
}
