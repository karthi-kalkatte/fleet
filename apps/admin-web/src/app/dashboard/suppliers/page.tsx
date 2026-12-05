import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import SuppliersClient from './suppliers-client';

export default async function SuppliersPage() {
  const user = await getCurrentAdmin();
  if (!user) redirect('/login');
  if (user.role !== 'SUPER_ADMIN' && user.role !== 'MANAGER' && user.role !== 'ACCOUNTANT') {
    redirect('/dashboard');
  }
  return <SuppliersClient canEdit={user.role !== 'ACCOUNTANT'} />;
}
