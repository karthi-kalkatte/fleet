'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { AdminUser } from '@/lib/server/auth';

const navigation = [
  { label: 'Overview', href: '/dashboard', icon: '▦', roles: ['SUPER_ADMIN', 'MANAGER', 'ACCOUNTANT'] },
  { label: 'Drivers', href: '/dashboard/drivers', icon: '♙', roles: ['SUPER_ADMIN', 'MANAGER'] },
  { label: 'Vehicles', href: '/dashboard/vehicles', icon: '▰', roles: ['SUPER_ADMIN', 'MANAGER'] },
  { label: 'Trips', href: '/dashboard/trips', icon: '⇢', roles: ['SUPER_ADMIN', 'MANAGER'] },
  { label: 'Expenses', href: '/dashboard/expenses', icon: '₹', roles: ['SUPER_ADMIN', 'MANAGER', 'ACCOUNTANT'] },
  { label: 'Reports', href: '/dashboard/reports', icon: '▤', roles: ['SUPER_ADMIN', 'MANAGER', 'ACCOUNTANT'] },
];

export default function DashboardLayoutShell({
  user,
  children,
}: {
  user: AdminUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  const visibleNavigation = navigation.filter((item) =>
    item.roles.includes(user.role),
  );

  return (
    <main className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-slate-800 bg-slate-950 text-white lg:flex lg:flex-col">
        <div className="flex h-20 items-center gap-3 border-b border-slate-800 px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-xl font-black">
            F
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">FleetTrack</p>
            <p className="text-xs text-slate-400">Fleet management</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-4 py-6">
          <p className="px-3 text-xs font-semibold uppercase tracking-widest text-slate-500">
            Workspace
          </p>
          <div className="mt-3 space-y-1">
            {visibleNavigation.slice(0, 1).map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${
                    active
                      ? 'bg-blue-600/15 text-blue-300'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span>{item.icon}</span>
                  {item.label}
                </Link>
              );
            })}
          </div>

          <p className="mb-3 mt-8 px-3 text-xs font-semibold uppercase tracking-widest text-slate-500">
            Management
          </p>
          <div className="space-y-1">
            {visibleNavigation.slice(1).map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${
                    active
                      ? 'bg-blue-600/15 font-semibold text-blue-300'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span className="text-slate-500">{item.icon}</span>
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="border-t border-slate-800 p-5">
          <p className="text-sm font-semibold">{user.name}</p>
          <p className="mt-1 text-xs text-slate-400">{user.role.replaceAll('_', ' ')}</p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 flex h-20 items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur sm:px-8">
          <div>
            <p className="text-sm font-semibold text-slate-900">FleetTrack</p>
            <p className="text-xs text-slate-500">Administration workspace</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-800">{user.name}</p>
              <p className="text-xs text-slate-500">{user.role.replaceAll('_', ' ')}</p>
            </div>
            <button
              onClick={logout}
              disabled={loggingOut}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {loggingOut ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
        </header>

        {children}
      </div>
    </main>
  );
}
