import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  backendUrl,
  clearAuthCookies,
  isSameOrigin,
  setAuthCookies,
  type TokenResponse,
} from "@/lib/server/auth";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

const ALLOWED_PATHS = [
  /^drivers(?:\/[a-f0-9-]+)?$/,
  /^vehicles(?:\/available|\/[a-f0-9-]+)?$/,
  /^trips(?:\/live|\/[a-f0-9-]+(?:\/(?:start|complete|approve|revenue|gps(?:\/sync)?|odometer-photo(?:\/(?:presign|start|end))?|updates(?:\/(?:photo\/presign|[a-f0-9-]+\/photo))?|lr|pod(?:-url)?|confirm|settlement|claims(?:\/[a-f0-9-]+\/review)?)?)?)?$/,
  /^vendor(?:\/(?:summary|payments|profile)|\/trips(?:\/[a-f0-9-]+(?:\/(?:lr|pod(?:-url)?|settlement|claims(?:\/[a-f0-9-]+)?|ledger|charges))?)?)?$/,
  /^marketplace\/requirements(?:\/[a-f0-9-]+(?:\/(?:award|cancel))?)?$/,
  /^vendor\/marketplace\/(?:requirements(?:\/[a-f0-9-]+\/bids)?|bids|awards)$/,
  /^expenses(?:\/[a-f0-9-]+(?:\/(?:approve|reject|receipt-url))?)?$/,
  /^expenses\/receipts\/presign$/,
  /^notifications(?:\/read-all|\/[a-f0-9-]+(?:\/read)?)?$/,
  /^reports\/summary$/,
] as const;

const FUEL_ROUTES = [
  { method: "GET", pattern: /^fuel\/entries$/ },
  { method: "POST", pattern: /^fuel\/entries$/ },
  { method: "GET", pattern: /^fuel\/summary$/ },
  { method: "GET", pattern: /^fuel\/vehicles\/[a-f0-9-]+\/history$/ },
  { method: "GET", pattern: /^fuel\/entries\/[a-f0-9-]+\/receipt-url$/ },
  { method: "PATCH", pattern: /^fuel\/entries\/[a-f0-9-]+$/ },
  { method: "PATCH", pattern: /^fuel\/entries\/[a-f0-9-]+\/approve$/ },
  { method: "PATCH", pattern: /^fuel\/entries\/[a-f0-9-]+\/reject$/ },
] as const;

const MAINTENANCE_ROUTES = [
  { method: "GET", pattern: /^maintenance$/ },
  { method: "POST", pattern: /^maintenance$/ },
  {
    method: "PATCH",
    pattern: /^maintenance\/[a-f0-9-]+\/(?:start|complete|cancel)$/,
  },
] as const;

const DRIVER_ROUTES = [
  { method: "GET", pattern: /^drivers\/[a-f0-9-]+\/overview$/ },
  { method: "GET", pattern: /^drivers\/[a-f0-9-]+$/ },
  { method: "PATCH", pattern: /^drivers\/[a-f0-9-]+$/ },
  {
    method: "GET",
    pattern: /^drivers\/[a-f0-9-]+\/(?:documents|profile-change-requests)$/,
  },
  { method: "GET", pattern: /^drivers\/documents\/[a-f0-9-]+\/download-url$/ },
  { method: "PATCH", pattern: /^drivers\/documents\/[a-f0-9-]+\/review$/ },
  {
    method: "PATCH",
    pattern:
      /^drivers\/[a-f0-9-]+\/profile-change-requests\/[a-f0-9-]+\/review$/,
  },
] as const;

const PAYROLL_ROUTES = [
  {
    method: "GET",
    pattern: /^payroll\/(?:compensations|attendance|periods|advances)$/,
  },
  { method: "GET", pattern: /^payroll\/periods\/[a-f0-9-]+$/ },
  {
    method: "POST",
    pattern: /^payroll\/(?:compensations|attendance|periods|advances)$/,
  },
  {
    method: "POST",
    pattern:
      /^payroll\/periods\/[a-f0-9-]+\/(?:adjustments|generate|approve|lock)$/,
  },
  { method: "POST", pattern: /^payroll\/advances\/[a-f0-9-]+\/repayments$/ },
  { method: "POST", pattern: /^payroll\/entries\/[a-f0-9-]+\/payments$/ },
] as const;

const ATTENDANCE_ROUTES = [
  { method: "GET", pattern: /^attendance\/leaves$/ },
  {
    method: "PATCH",
    pattern: /^attendance\/leaves\/[a-f0-9-]+\/(?:approve|reject)$/,
  },
] as const;

const ID = "[a-f0-9-]+";

const LOCATION_ROUTES = [
  { method: "GET", pattern: /^locations$/ },
  { method: "POST", pattern: /^locations$/ },
  { method: "DELETE", pattern: new RegExp(`^locations/${ID}$`) },
  { method: "GET", pattern: /^locations\/unassigned$/ },
  { method: "GET", pattern: new RegExp(`^locations/${ID}/assignments$`) },
  { method: "POST", pattern: new RegExp(`^locations/${ID}/(?:vehicles|routes)$`) },
  { method: "DELETE", pattern: new RegExp(`^locations/${ID}/(?:vehicles|routes)/${ID}$`) },
] as const;

const USER_ROUTES = [
  { method: "GET", pattern: /^users$/ },
  { method: "POST", pattern: /^users$/ },
  { method: "PATCH", pattern: new RegExp(`^users/${ID}$`) },
] as const;

const PARTNER_ROUTES = [
  { method: "GET", pattern: /^partner\/(?:vehicles|routes|bids)$/ },
  { method: "POST", pattern: /^partner\/bids$/ },
] as const;

const BID_ROUTES = [
  { method: "GET", pattern: /^bids$/ },
  { method: "PATCH", pattern: new RegExp(`^bids/${ID}$`) },
] as const;

const COMMERCIAL_ROUTES = [
  { method: "GET", pattern: /^(?:customers|suppliers)$/ },
  { method: "POST", pattern: /^(?:customers|suppliers)$/ },
  { method: "GET", pattern: new RegExp(`^(?:customers|suppliers)/${ID}$`) },
  { method: "POST", pattern: new RegExp(`^suppliers/${ID}/portal-user$`) },
  { method: "PATCH", pattern: new RegExp(`^(?:customers|suppliers)/${ID}$`) },
  { method: "GET", pattern: /^bookings(?:\/schedule)?$/ },
  { method: "POST", pattern: /^bookings$/ },
  { method: "GET", pattern: new RegExp(`^bookings/${ID}$`) },
  { method: "PATCH", pattern: new RegExp(`^bookings/${ID}$`) },
  {
    method: "POST",
    pattern: new RegExp(`^bookings/${ID}/(?:assign|cancel|create-trip)$`),
  },
  {
    method: "GET",
    pattern: /^billing\/(?:summary|invoices|bills|payments\/customer|payments\/supplier)$/,
  },
  {
    method: "POST",
    pattern: /^billing\/(?:invoices|bills|payments\/customer|payments\/supplier)$/,
  },
  { method: "POST", pattern: new RegExp(`^billing/(?:invoices|bills)/${ID}/cancel$`) },
  { method: "GET", pattern: /^vehicle-documents$/ },
  { method: "POST", pattern: /^vehicle-documents$/ },
  { method: "PATCH", pattern: new RegExp(`^vehicle-documents/${ID}$`) },
  { method: "DELETE", pattern: new RegExp(`^vehicle-documents/${ID}$`) },
] as const;

const SETTINGS_ROUTES = [
  { method: "GET", pattern: /^settings\/organization$/ },
  { method: "PUT", pattern: /^settings\/organization$/ },
  { method: "POST", pattern: /^settings\/organization\/logo$/ },
] as const;

const ALLOWED_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);

function isAllowedPath(path: string, method: string): boolean {
  const methodRestrictedRoutes = [
    ...FUEL_ROUTES,
    ...DRIVER_ROUTES,
    ...MAINTENANCE_ROUTES,
    ...PAYROLL_ROUTES,
    ...ATTENDANCE_ROUTES,
    ...COMMERCIAL_ROUTES,
    ...LOCATION_ROUTES,
    ...USER_ROUTES,
    ...PARTNER_ROUTES,
    ...BID_ROUTES,
    ...SETTINGS_ROUTES,
  ];

  if (
    path.startsWith("drivers/") ||
    path.startsWith("fuel/") ||
    path.startsWith("maintenance") ||
    path.startsWith("payroll/") ||
    path.startsWith("attendance/") ||
    /^(?:customers|suppliers|bookings|billing|vehicle-documents|locations|users|partner|bids|settings)(?:\/|$)/.test(path)
  ) {
    return methodRestrictedRoutes.some(
      (route) => route.method === method && route.pattern.test(path),
    );
  }

  return ALLOWED_PATHS.some((pattern) => pattern.test(path));
}

async function refreshAccessToken(
  refreshToken: string,
): Promise<TokenResponse | null> {
  try {
    const response = await fetch(backendUrl("/auth/refresh"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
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
    return NextResponse.json(
      { message: "Method not allowed" },
      { status: 405 },
    );
  }

  if (method !== "GET" && !isSameOrigin(request)) {
    return NextResponse.json(
      { message: "Invalid request origin" },
      { status: 403 },
    );
  }

  const { path: segments } = await context.params;

  if (
    !Array.isArray(segments) ||
    segments.length === 0 ||
    segments.some((part) => !/^[a-zA-Z0-9_-]+$/.test(part))
  ) {
    return NextResponse.json({ message: "Invalid API path" }, { status: 400 });
  }

  const path = segments.join("/");

  if (!isAllowedPath(path, method)) {
    return NextResponse.json(
      { message: "API route not allowed" },
      { status: 404 },
    );
  }

  const store = await cookies();
  let accessToken = store.get(ACCESS_COOKIE)?.value;
  const refreshToken = store.get(REFRESH_COOKIE)?.value;

  if (!accessToken && !refreshToken) {
    return NextResponse.json({ message: "Unauthenticated" }, { status: 401 });
  }

  const query = new URL(request.url).search;
  const url = `${backendUrl(`/${path}`)}${query}`;

  const body =
    method === "GET" || method === "HEAD"
      ? undefined
      : await request.arrayBuffer();

  const send = (token: string) =>
    fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(request.headers.get("content-type")
          ? { "Content-Type": request.headers.get("content-type")! }
          : {}),
      },
      body,
      cache: "no-store",
      redirect: "manual",
    });

  let response: Response;

  try {
    if (!accessToken && refreshToken) {
      const tokens = await refreshAccessToken(refreshToken);

      if (!tokens) {
        await clearAuthCookies();
        return NextResponse.json(
          { message: "Session expired" },
          { status: 401 },
        );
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
        return NextResponse.json(
          { message: "Session expired" },
          { status: 401 },
        );
      }
    }
  } catch {
    return NextResponse.json(
      { message: "Backend service unavailable" },
      { status: 502 },
    );
  }

  const responseBody = await response.arrayBuffer();
  const headers = new Headers();

  for (const name of ["content-type", "content-disposition", "cache-control"]) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }

  headers.set("Cache-Control", "no-store");

  return new NextResponse(responseBody, {
    status: response.status,
    headers,
  });
}

export const GET = (request: Request, context: RouteContext) =>
  proxyRequest(request, context, "GET");

export const POST = (request: Request, context: RouteContext) =>
  proxyRequest(request, context, "POST");

export const PUT = (request: Request, context: RouteContext) =>
  proxyRequest(request, context, "PUT");

export const PATCH = (request: Request, context: RouteContext) =>
  proxyRequest(request, context, "PATCH");

export const DELETE = (request: Request, context: RouteContext) =>
  proxyRequest(request, context, "DELETE");
