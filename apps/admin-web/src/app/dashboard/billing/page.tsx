import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import BillingClient from './billing-client';

export default async function BillingPage() {
  const user = await getCurrentAdmin();
  if (!user) redirect('/login');
  if (user.role !== 'SUPER_ADMIN' && user.role !== 'MANAGER' && user.role !== 'ACCOUNTANT') {
    redirect('/dashboard');
  }
  return <BillingClient />;
}
