import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';

async function HomeRedirect(): Promise<never> {
  const user = await getCurrentAdmin();

  redirect(user ? '/dashboard' : '/login');
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">
            Loading FleetTrack...
          </p>
        </main>
      }
    >
      <HomeRedirect />
    </Suspense>
  );
}
