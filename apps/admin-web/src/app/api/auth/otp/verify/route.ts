import { NextResponse } from 'next/server';
import {
  backendUrl,
  clearAuthCookies,
  PARTNER_ROLE,
  VENDOR_ROLE,
  isAdminRole,
  isSameOrigin,
  setAuthCookies,
  type TokenResponse,
} from '@/lib/server/auth';


export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ message: 'Invalid request origin' }, { status: 403 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }

  const input = body as { phone?: unknown; otp?: unknown };

  if (
    typeof input.phone !== 'string' ||
    !/^[6-9]\d{9}$/.test(input.phone) ||
    typeof input.otp !== 'string' ||
    !/^\d{6}$/.test(input.otp)
  ) {
    return NextResponse.json({ message: 'Invalid phone number or OTP' }, { status: 400 });
  }

  try {
    const response = await fetch(backendUrl('/auth/otp/verify'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: input.phone, otp: input.otp }),
      cache: 'no-store',
    });

    const data = (await response.json().catch(() => ({}))) as
      Partial<TokenResponse> & {
        message?: string;
        user?: {
          id: string;
          name: string;
          phone: string;
          role: string;
          status: string;
        };
      };

    if (!response.ok) {
      return NextResponse.json(
        { message: data.message ?? 'OTP verification failed' },
        { status: response.status },
      );
    }

    if (
      !data.accessToken ||
      !data.refreshToken ||
      !data.expiresIn ||
      !data.user
    ) {
      return NextResponse.json(
        { message: 'Invalid authentication response from server' },
        { status: 502 },
      );
    }

    if (
      (!isAdminRole(data.user.role) &&
        data.user.role !== PARTNER_ROLE &&
        data.user.role !== VENDOR_ROLE) ||
      data.user.status !== 'ACTIVE'
    ) {
      await fetch(backendUrl('/auth/logout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: data.refreshToken }),
        cache: 'no-store',
      }).catch(() => undefined);

      await clearAuthCookies();

      return NextResponse.json(
        { message: 'This account does not have admin dashboard access' },
        { status: 403 },
      );
    }

    await setAuthCookies(data as TokenResponse);

    return NextResponse.json({
      user: {
        id: data.user.id,
        name: data.user.name,
        phone: data.user.phone,
        role: data.user.role,
        status: data.user.status,
      },
    });
  } catch {
    return NextResponse.json(
      { message: 'Unable to reach the authentication service' },
      { status: 502 },
    );
  }
}
