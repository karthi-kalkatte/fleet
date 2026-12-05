import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import CustomersClient from './customers-client';

export default async function CustomersPage() {
  const user = await getCurrentAdmin();
  if (!user) redirect('/login');
  if (user.role !== 'SUPER_ADMIN' && user.role !== 'MANAGER' && user.role !== 'ACCOUNTANT') {
    redirect('/dashboard');
  }
  return <CustomersClient canEdit={user.role !== 'ACCOUNTANT'} />;
}
