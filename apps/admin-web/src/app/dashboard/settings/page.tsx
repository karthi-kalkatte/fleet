import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import SettingsClient from './settings-client';

async function ProtectedSettings() {
  const user = await getCurrentAdmin();
  if (!user) redirect('/login');
  // Only SUPER_ADMIN can change org branding
  if (user.role !== 'SUPER_ADMIN') redirect('/dashboard');
  return <SettingsClient />;
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading settings…</p>
        </main>
      }
    >
      <ProtectedSettings />
    </Suspense>
  );
}
