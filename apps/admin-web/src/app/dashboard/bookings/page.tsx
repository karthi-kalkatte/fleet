import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/server/auth';
import BookingsClient from './bookings-client';

export default async function BookingsPage() {
  const user = await getCurrentAdmin();
  if (!user) redirect('/login');
  if (user.role !== 'SUPER_ADMIN' && user.role !== 'MANAGER') redirect('/dashboard');
  return <BookingsClient />;
}
