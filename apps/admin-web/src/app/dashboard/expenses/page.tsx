import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import ExpensesClient from './expenses-client';

async function ProtectedExpenses() {
  const user = await getCurrentAdmin();

  if (!user) redirect('/login');

  if (
    user.role !== 'SUPER_ADMIN' &&
    user.role !== 'MANAGER' &&
    user.role !== 'ACCOUNTANT'
  ) {
    redirect('/dashboard');
  }

  return <ExpensesClient user={user} />;
}

export default function ExpensesPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading expenses...</p>
        </main>
      }
    >
      <ProtectedExpenses />
    </Suspense>
  );
}
