'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { VendorUser } from '@/lib/server/auth';
import { useResource } from '@/lib/api';

type VendorProfile = { name: string; vendorCode: string | null };

const WORKSPACE = [
  { label: 'Dashboard', href: '/vendor', icon: '▦' },
  { label: 'Available loads', href: '/vendor/marketplace', icon: '⇄' },
  { label: 'Find vehicles', href: '/vendor/vehicles', icon: '🚚' },
  { label: 'My bookings', href: '/vendor/trips', icon: '▤' },
  { label: 'Live tracking', href: '/vendor/tracking', icon: '⌖' },
];

const ACCOUNT = [
  { label: 'Invoices & payments', href: '/vendor/payments', icon: '▧' },
  { label: 'My locations', href: '/vendor/locations', icon: '⌖' },
  { label: 'Company profile', href: '/vendor/profile', icon: '◉' },
];

function crumbFor(pathname: string) {
  if (pathname.startsWith('/vendor/trips/')) return 'Booking details';
  const match = [...WORKSPACE, ...ACCOUNT].find((n) =>
    n.href === '/vendor' ? pathname === '/vendor' : pathname.startsWith(n.href),
  );
  return match?.label ?? 'Dashboard';
}

export default function VendorLayoutShell({ user, children }: { user: VendorUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [toastShow, setToastShow] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const profile = useResource<VendorProfile>('vendor/profile');

  const initials = user.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const company = profile.data?.name ?? user.name;
  const companyInitials = company.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const isActive = (href: string) => (href === '/vendor' ? pathname === '/vendor' : pathname.startsWith(href));

  useEffect(() => {
    const handler = (e: Event) => {
      const msg = (e as CustomEvent<string>).detail;
      setToastMsg(msg);
      setToastShow(true);
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToastShow(false), 2800);
    };
    window.addEventListener('ft-vendor-toast', handler);
    return () => window.removeEventListener('ft-vendor-toast', handler);
  }, []);

  async function logout() {
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  const navLink = (item: { label: string; href: string; icon: string }) => (
    <Link
      key={item.href}
      href={item.href}
      aria-current={isActive(item.href) ? 'page' : undefined}
      className={isActive(item.href) ? 'active' : ''}
      onClick={() => setOpen(false)}
    >
      <span className="ico">{item.icon}</span>
      {item.label}
    </Link>
  );

  return (
    <div className="ft-vendor">
      <div className="app">
        <aside className={`sidebar ${open ? 'open' : ''}`} id="sidebar">
          <div className="brand">
            <div className="brandmark">F</div>
            <div>
              <strong>FleetTrack</strong>
              <small>Vendor workspace</small>
            </div>
          </div>
          <div className="nav-label">Workspace</div>
          <nav className="nav">{WORKSPACE.map(navLink)}</nav>
          <div className="nav-label">Account &amp; finance</div>
          <nav className="nav">{ACCOUNT.map(navLink)}</nav>
          <div className="side-bottom">
            <div className="help">
              <b>Need a hand?</b>
              <p>Your DelMoc operations team handles bookings, LR and POD verification.</p>
            </div>
            <div className="user-mini">
              <div className="avatar">{initials}</div>
              <div>
                <b>{user.name}</b>
                <small>Vendor account</small>
              </div>
            </div>
            <button type="button" className="signout" onClick={logout} disabled={signingOut}>
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </aside>

        <main className="main">
          <header className="topbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
              <button
                type="button"
                className="icon-btn mobile-menu"
                aria-label="Open menu"
                onClick={() => setOpen((v) => !v)}
              >
                ☰
              </button>
              <div className="crumb">
                Vendor workspace{' '}
                <span style={{ padding: '0 7px', color: '#c4ccd6' }}>/</span>
                <b>{crumbFor(pathname)}</b>
              </div>
            </div>
            <div className="top-actions">
              <button
                type="button"
                className="icon-btn"
                aria-label="Notifications"
                onClick={() => window.dispatchEvent(new CustomEvent('ft-vendor-toast', { detail: 'You are all caught up' }))}
              >
                ♧<i className="dot" />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Help"
                onClick={() => window.dispatchEvent(new CustomEvent('ft-vendor-toast', { detail: 'Contact your DelMoc operations team for support' }))}
              >
                ?
              </button>
              <div className="org-pill">
                <div className="org-logo">{companyInitials}</div>
                <div>
                  <b>{company}</b>
                  <small>Vendor ID · {profile.data?.vendorCode ?? '—'}</small>
                </div>
              </div>
            </div>
          </header>
          <div className="content">{children}</div>
        </main>
      </div>

      <div className={`ft-toast ${toastShow ? 'show' : ''}`}>{toastMsg}</div>
    </div>
  );
}
