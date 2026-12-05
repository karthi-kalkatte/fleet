import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentAdmin, getCurrentPartner, getCurrentVendor } from '@/lib/server/auth';
import LoginForm from './login-form';

async function LoginContent() {
  if (await getCurrentAdmin()) {
    redirect('/dashboard');
  }

  if (await getCurrentPartner()) {
    redirect('/partner');
  }

  if (await getCurrentVendor()) {
    redirect('/vendor');
  }

  return <LoginForm />;
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-950">
          <p className="text-sm text-slate-300">Loading FleetTrack...</p>
        </main>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
