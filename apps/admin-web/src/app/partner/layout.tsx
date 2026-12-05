import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getCurrentPartner } from '@/lib/server/auth';
import PartnerLayoutShell from './partner-layout-shell';

async function ProtectedPartnerLayout({ children }: { children: React.ReactNode }) {
  await connection();

  const user = await getCurrentPartner();

  if (!user) redirect('/login');

  return <PartnerLayoutShell user={user}>{children}</PartnerLayoutShell>;
}

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading FleetTrack...</p>
        </main>
      }
    >
      <ProtectedPartnerLayout>{children}</ProtectedPartnerLayout>
    </Suspense>
  );
}
