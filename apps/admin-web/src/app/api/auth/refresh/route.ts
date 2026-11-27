import { NextResponse } from 'next/server';
import {
  backendUrl,
  clearAuthCookies,
  isSameOrigin,
  setAuthCookies,
  type TokenResponse,
} from '@/lib/server/auth';
import { cookies } from 'next/headers';
import { REFRESH_COOKIE } from '@/lib/server/auth';


export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ message: 'Invalid request origin' }, { status: 403 });
  }

  const store = await cookies();
  const refreshToken = store.get(REFRESH_COOKIE)?.value;

  if (!refreshToken) {
    await clearAuthCookies();
    return NextResponse.json({ message: 'Session expired' }, { status: 401 });
  }

  try {
    const response = await fetch(backendUrl('/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });

    const data = (await response.json().catch(() => ({}))) as Partial<TokenResponse>;

    if (
      !response.ok ||
      !data.accessToken ||
      !data.refreshToken ||
      !data.expiresIn
    ) {
      await clearAuthCookies();
      return NextResponse.json({ message: 'Session expired' }, { status: 401 });
    }

    await setAuthCookies(data as TokenResponse);

    return NextResponse.json({ refreshed: true });
  } catch {
    return NextResponse.json(
      { message: 'Unable to refresh session' },
      { status: 502 },
    );
  }
}
