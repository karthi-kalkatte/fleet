import 'server-only';

import { cookies } from 'next/headers';
import { connection } from 'next/server';

export const ACCESS_COOKIE = 'fleettrack_access';
export const REFRESH_COOKIE = 'fleettrack_refresh';

export const ADMIN_ROLES = [
  'SUPER_ADMIN',
  'MANAGER',
  'ACCOUNTANT',
] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

export type AdminUser = {
  id: string;
  name: string;
  phone: string;
  role: AdminRole;
  status: string;
};

type TokenResponse = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user?: {
    id: string;
    name: string;
    phone: string;
    role: string;
    status: string;
  };
};

export function backendUrl(path: string): string {
  const base = process.env.BACKEND_API_URL;

  if (!base) {
    throw new Error('BACKEND_API_URL is not configured');
  }

  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export function isAdminRole(role: string): role is AdminRole {
  return ADMIN_ROLES.includes(role as AdminRole);
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const requestUrl = new URL(request.url);

  console.info('[ORIGIN DEBUG]', {
    requestUrl: request.url,
    origin,
    host: request.headers.get('host'),
    forwardedHost: request.headers.get('x-forwarded-host'),
    forwardedProtocol: request.headers.get('x-forwarded-proto'),
  });

  if (!origin) return false;

  try {
    return new URL(origin).origin === requestUrl.origin;
  } catch {
    return false;
  }
}

export async function setAuthCookies(tokens: TokenResponse) {
  const store = await cookies();
  const secure = process.env.NODE_ENV === 'production';

  store.set(ACCESS_COOKIE, tokens.accessToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: tokens.expiresIn,
  });

  store.set(REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearAuthCookies() {
  const store = await cookies();

  store.set(ACCESS_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });

  store.set(REFRESH_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export const PARTNER_ROLE = 'PARTNER';

export type PartnerUser = Omit<AdminUser, 'role'> & { role: typeof PARTNER_ROLE };

async function getActiveUser(): Promise<{ id: string; name: string; phone: string; role: string; status: string } | null> {
  await connection();
  const store = await cookies();
  const accessToken = store.get(ACCESS_COOKIE)?.value;

  if (!accessToken) return null;

  try {
    const response = await fetch(backendUrl('/auth/me'), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
    });

    if (!response.ok) return null;

    const user = await response.json();

    if (
      !user ||
      typeof user.id !== 'string' ||
      typeof user.role !== 'string' ||
      user.status !== 'ACTIVE'
    ) {
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

export async function getCurrentAdmin(): Promise<AdminUser | null> {
  const user = await getActiveUser();
  return user && isAdminRole(user.role) ? (user as AdminUser) : null;
}

export async function getCurrentPartner(): Promise<PartnerUser | null> {
  const user = await getActiveUser();
  return user && user.role === PARTNER_ROLE ? (user as PartnerUser) : null;
}

export const VENDOR_ROLE = 'VENDOR';

export type VendorUser = Omit<AdminUser, 'role'> & { role: typeof VENDOR_ROLE };

export async function getCurrentVendor(): Promise<VendorUser | null> {
  const user = await getActiveUser();
  return user && user.role === VENDOR_ROLE ? (user as VendorUser) : null;
}

export type { TokenResponse };
