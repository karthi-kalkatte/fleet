import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  backendUrl,
  clearAuthCookies,
  isSameOrigin,
  REFRESH_COOKIE,
} from '@/lib/server/auth';


export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ message: 'Invalid request origin' }, { status: 403 });
  }

  const store = await cookies();
  const refreshToken = store.get(REFRESH_COOKIE)?.value;

  try {
    if (refreshToken) {
      await fetch(backendUrl('/auth/logout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });
    }
  } catch {
    // Always clear the browser session, even if the backend is unavailable.
  }

  await clearAuthCookies();

  return NextResponse.json({ message: 'Logged out' });
}
