import { NextResponse } from 'next/server';
import { backendUrl, isSameOrigin } from '@/lib/server/auth';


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

  const phone =
    typeof body === 'object' && body !== null && 'phone' in body
      ? (body as { phone: unknown }).phone
      : null;

  if (typeof phone !== 'string' || !/^[6-9]\d{9}$/.test(phone)) {
    return NextResponse.json(
      { message: 'Enter a valid 10-digit Indian mobile number' },
      { status: 400 },
    );
  }

  try {
    const response = await fetch(backendUrl('/auth/otp/request'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
      cache: 'no-store',
    });

    const data = await response.json().catch(() => ({}));

    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json(
      { message: 'Unable to reach the authentication service' },
      { status: 502 },
    );
  }
}
