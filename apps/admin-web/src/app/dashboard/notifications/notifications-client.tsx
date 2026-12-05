"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  DataTable, EmptyState, ErrorBanner, PageHeader, Pill, Skeleton, StatTile, SvgIcon,
  ghostButton, headerButton,
} from "@/components/ui";

type Notification = {
  id: string;
  title: string;
  body: string;
  type: string;
  readAt: string | null;
  createdAt: string;
  tripUpdate?: {
    id: string;
    type: string;
    description: string;
    latitude: number | null;
    longitude: number | null;
    hasPhoto: boolean;
    createdAt: string;
    trip: { id: string; tripNumber: string };
    driver: { name: string };
    vehicle: { registrationNumber: string };
  } | null;
};

type Alert = {
  id: string;
  title: string;
  body: string;
  severity: "warning" | "critical";
  href?: string;
};

type NotificationsResponse = {
  notifications: Notification[];
  unreadCount: number;
  alerts: Alert[];
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function typeIcon(type: string) {
  if (type === "TRIP_UPDATE")
    return <SvgIcon paths={["M12 2 2 7l10 5 10-5-10-5z", "M2 17l10 5 10-5", "M2 12l10 5 10-5"]} size={16} />;
  if (type === "DOCUMENT_EXPIRY")
    return <SvgIcon paths={["M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z", "M14 3v6h6"]} size={16} />;
  return <SvgIcon paths={["M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9", "M13.73 21a2 2 0 0 1-3.46 0"]} size={16} />;
}

export default function NotificationsClient() {
  const [data, setData] = useState<NotificationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [photoError, setPhotoError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/backend/notifications", { cache: "no-store" });
      const result = await res.json();
      if (!res.ok) throw new Error(result.message || "Unable to load notifications");
      setData(result as NotificationsResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load notifications");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/backend/notifications/${id}/read`, { method: "PATCH" });
      const result = await res.json();
      if (!res.ok) throw new Error(result.message || "Unable to update notification");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update notification");
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    setBusy(true);
    try {
      const res = await fetch("/api/backend/notifications/read-all", { method: "PATCH" });
      const result = await res.json();
      if (!res.ok) throw new Error(result.message || "Unable to update notifications");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update notifications");
    } finally {
      setBusy(false);
    }
  }

  async function viewPhoto(n: Notification) {
    const u = n.tripUpdate;
    if (!u) return;
    setPhotoError("");
    try {
      const res = await fetch(`/api/backend/trips/${u.trip.id}/updates/${u.id}/photo`, { cache: "no-store" });
      const result = await res.json();
      if (!res.ok || typeof result.url !== "string") throw new Error(result.message || "Unable to load photo");
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Unable to load photo");
    }
  }

  const notifications = data?.notifications ?? [];
  const alerts = data?.alerts ?? [];

  return (
    <section className="ft-page-enter mx-auto max-w-[1200px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="System"
        title="Notifications"
        description="Operational alerts, trip updates and workflow activity across your fleet."
        icon={<SvgIcon paths={["M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9", "M13.73 21a2 2 0 0 1-3.46 0"]} size={24} />}
        action={
          <div className="flex gap-2">
            {data && data.unreadCount > 0 && (
              <button onClick={() => void markAllRead()} disabled={busy} className={headerButton}>
                Mark all read
              </button>
            )}
            <button onClick={() => void load()} disabled={loading} className={headerButton}>
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        }
      />

      <ErrorBanner message={error || photoError} onRetry={load} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Unread"
          value={data?.unreadCount ?? "—"}
          tone="blue"
          hint="Needs your attention"
          icon={<SvgIcon paths={["M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9", "M13.73 21a2 2 0 0 1-3.46 0"]} />}
        />
        <StatTile
          label="Active alerts"
          value={data?.alerts.length ?? "—"}
          tone="amber"
          hint="System-generated warnings"
          icon={<SvgIcon paths={["M12 9v4", "M12 17h.01", "M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0z"]} />}
        />
        <StatTile
          label="Total notifications"
          value={data?.notifications.length ?? "—"}
          tone="violet"
          hint="Last 50 events"
          icon={<SvgIcon paths={["M12 2 2 7l10 5 10-5-10-5z", "M2 17l10 5 10-5", "M2 12l10 5 10-5"]} />}
        />
      </div>

      {/* Active alerts */}
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Active alerts</span>
          <div className="h-px flex-1 bg-slate-100" />
        </div>

        {loading && !data ? (
          <div className="space-y-2">{[1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : alerts.length === 0 ? (
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 text-sm text-emerald-700 flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
            </div>
            <span className="font-semibold">All clear — no active alerts right now.</span>
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className={`flex items-start justify-between gap-4 rounded-2xl border p-5 ${
                  alert.severity === "critical"
                    ? "border-red-200 bg-red-50"
                    : "border-amber-200 bg-amber-50"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    alert.severity === "critical" ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-700"
                  }`}>
                    <SvgIcon paths={["M12 9v4", "M12 17h.01", "M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0z"]} size={16} />
                  </div>
                  <div>
                    <p className={`font-bold ${alert.severity === "critical" ? "text-red-800" : "text-amber-800"}`}>
                      {alert.title}
                    </p>
                    <p className="mt-0.5 text-sm text-slate-700">{alert.body}</p>
                    {alert.href && (
                      <Link href={alert.href} className="mt-2 inline-block text-sm font-semibold text-blue-700 hover:underline">
                        View details →
                      </Link>
                    )}
                  </div>
                </div>
                <Pill tone={alert.severity === "critical" ? "red" : "amber"} dot>
                  {alert.severity}
                </Pill>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent activity */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Recent activity</span>
            <div className="h-px w-32 bg-slate-100" />
          </div>
          {data && data.unreadCount > 0 && (
            <Pill tone="blue" dot>{data.unreadCount} unread</Pill>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          {loading && !data ? (
            <div className="space-y-3 p-6">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16" />)}</div>
          ) : notifications.length === 0 ? (
            <EmptyState
              title="No notifications yet"
              hint="Trip updates, document expiry warnings and system alerts will appear here."
              icon={<SvgIcon paths={["M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9", "M13.73 21a2 2 0 0 1-3.46 0"]} size={24} />}
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <article
                  key={n.id}
                  id={`notification-${n.id}`}
                  className={`flex flex-wrap items-start justify-between gap-4 p-5 transition ${
                    !n.readAt ? "bg-blue-50/40" : "hover:bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    {/* type icon */}
                    <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      !n.readAt ? "bg-blue-100 text-blue-600" : "bg-slate-100 text-slate-500"
                    }`}>
                      {typeIcon(n.type)}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900">{n.title}</p>
                        {!n.readAt && <Pill tone="blue" dot>New</Pill>}
                      </div>
                      <p className="mt-0.5 text-sm text-slate-600">{n.body}</p>
                      <p className="mt-1.5 text-[11px] font-medium text-slate-400">
                        {timeAgo(n.createdAt)} · {n.type.replaceAll("_", " ")}
                      </p>

                      {n.tripUpdate && (
                        <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-sm">
                          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-slate-600 sm:grid-cols-4">
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Trip</p>
                              <p className="font-semibold text-slate-800">{n.tripUpdate.trip.tripNumber}</p>
                            </div>
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Driver</p>
                              <p className="font-semibold text-slate-800">{n.tripUpdate.driver.name}</p>
                            </div>
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Vehicle</p>
                              <p className="font-semibold text-slate-800">{n.tripUpdate.vehicle.registrationNumber}</p>
                            </div>
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Location</p>
                              <p className="font-semibold text-slate-800">
                                {n.tripUpdate.latitude != null && n.tripUpdate.longitude != null
                                  ? `${n.tripUpdate.latitude.toFixed(4)}, ${n.tripUpdate.longitude.toFixed(4)}`
                                  : "—"}
                              </p>
                            </div>
                          </div>
                          {n.tripUpdate.description && (
                            <p className="mt-2.5 text-xs text-slate-600 italic">{n.tripUpdate.description}</p>
                          )}
                          <div className="mt-3 flex items-center gap-4">
                            <Link href="/dashboard/trips" className="text-sm font-semibold text-blue-700 hover:underline">
                              View trip →
                            </Link>
                            {n.tripUpdate.hasPhoto && (
                              <button onClick={() => void viewPhoto(n)} className="text-sm font-semibold text-slate-600 hover:text-slate-900 hover:underline">
                                View photo
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {!n.readAt && (
                    <button
                      onClick={() => void markRead(n.id)}
                      disabled={busy}
                      className={ghostButton + " text-xs"}
                    >
                      Mark read
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
