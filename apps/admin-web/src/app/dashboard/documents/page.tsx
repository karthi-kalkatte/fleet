import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import DocumentsClient from './documents-client';

export default async function DocumentsPage() {
  const user = await getCurrentAdmin();
  if (!user) redirect('/login');
  if (user.role !== 'SUPER_ADMIN' && user.role !== 'MANAGER') redirect('/dashboard');
  return <DocumentsClient />;
}
