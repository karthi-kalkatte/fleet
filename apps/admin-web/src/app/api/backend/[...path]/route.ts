import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  backendUrl,
  clearAuthCookies,
  isSameOrigin,
  setAuthCookies,
  type TokenResponse,
} from '@/lib/server/auth';


type RouteContext = {
  params: Promise<{ path: string[] }>;
};

const ALLOWED_PATHS = [
  /^drivers(?:\/[a-f0-9-]+)?$/,
  /^vehicles(?:\/available|\/[a-f0-9-]+)?$/,
  /^trips(?:\/[a-f0-9-]+(?:\/(?:start|complete|gps(?:\/sync)?))?)?$/,
  /^expenses(?:\/[a-f0-9-]+(?:\/(?:approve|reject|receipt-url))?)?$/,
  /^expenses\/receipts\/presign$/,
  /^notifications(?:\/[a-f0-9-]+)?$/,
  /^reports\/summary$/,
] as const;

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PATCH', 'DELETE']);

function isAllowedPath(path: string): boolean {
  return ALLOWED_PATHS.some((pattern) => pattern.test(path));
}

async function refreshAccessToken(
  refreshToken: string,
): Promise<TokenResponse | null> {
  try {
    const response = await fetch(backendUrl('/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });

    if (!response.ok) return null;

    const data = (await response.json()) as TokenResponse;

    if (!data.accessToken || !data.refreshToken || !data.expiresIn) {
      return null;
    }

    return data;
  } catch {
    return null;
  }
}

async function proxyRequest(
  request: Request,
  context: RouteContext,
  method: string,
) {
  if (!ALLOWED_METHODS.has(method)) {
    return NextResponse.json({ message: 'Method not allowed' }, { status: 405 });
  }

  if (method !== 'GET' && !isSameOrigin(request)) {
    return NextResponse.json({ message: 'Invalid request origin' }, { status: 403 });
  }

  const { path: segments } = await context.params;

  if (
    !Array.isArray(segments) ||
    segments.length === 0 ||
    segments.some((part) => !/^[a-zA-Z0-9_-]+$/.test(part))
  ) {
    return NextResponse.json({ message: 'Invalid API path' }, { status: 400 });
  }

  const path = segments.join('/');

  if (!isAllowedPath(path)) {
    return NextResponse.json({ message: 'API route not allowed' }, { status: 404 });
  }

  const store = await cookies();
  let accessToken = store.get(ACCESS_COOKIE)?.value;
  const refreshToken = store.get(REFRESH_COOKIE)?.value;

  if (!accessToken && !refreshToken) {
    return NextResponse.json({ message: 'Unauthenticated' }, { status: 401 });
  }

  const query = new URL(request.url).search;
  const url = `${backendUrl(`/${path}`)}${query}`;

  const body =
    method === 'GET' || method === 'HEAD'
      ? undefined
      : await request.arrayBuffer();

  const send = (token: string) =>
    fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(request.headers.get('content-type')
          ? { 'Content-Type': request.headers.get('content-type')! }
          : {}),
      },
      body,
      cache: 'no-store',
      redirect: 'manual',
    });

  let response: Response;

  try {
    if (!accessToken && refreshToken) {
      const tokens = await refreshAccessToken(refreshToken);

      if (!tokens) {
        await clearAuthCookies();
        return NextResponse.json({ message: 'Session expired' }, { status: 401 });
      }

      await setAuthCookies(tokens);
      accessToken = tokens.accessToken;
    }

    response = await send(accessToken!);

    if (response.status === 401 && refreshToken) {
      const tokens = await refreshAccessToken(refreshToken);

      if (tokens) {
        await setAuthCookies(tokens);
        response = await send(tokens.accessToken);
      } else {
        await clearAuthCookies();
        return NextResponse.json({ message: 'Session expired' }, { status: 401 });
      }
    }
  } catch {
    return NextResponse.json(
      { message: 'Backend service unavailable' },
      { status: 502 },
    );
  }

  const responseBody = await response.arrayBuffer();
  const headers = new Headers();

  for (const name of ['content-type', 'content-disposition', 'cache-control']) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }

  headers.set('Cache-Control', 'no-store');

  return new NextResponse(responseBody, {
    status: response.status,
    headers,
  });
}

export const GET = (request: Request, context: RouteContext) =>
  proxyRequest(request, context, 'GET');

export const POST = (request: Request, context: RouteContext) =>
  proxyRequest(request, context, 'POST');

export const PATCH = (request: Request, context: RouteContext) =>
  proxyRequest(request, context, 'PATCH');

export const DELETE = (request: Request, context: RouteContext) =>
  proxyRequest(request, context, 'DELETE');
