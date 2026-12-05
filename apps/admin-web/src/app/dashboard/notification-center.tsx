"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type TripUpdate = {
  trip: { id: string; tripNumber: string };
  driver: { name: string };
  vehicle: { registrationNumber: string };
  description: string;
  latitude: number | null;
  longitude: number | null;
};

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  type: string;
  readAt: string | null;
  data?: { tripId?: string } | null;
  tripUpdate?: TripUpdate | null;
};

export default function NotificationCenter() {
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);
  const [popup, setPopup] = useState<NotificationItem | null>(null);
  const [open, setOpen] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [desktopPermission, setDesktopPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const seenIds = useRef<Set<string> | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/backend/notifications", { cache: "no-store" });
      if (!res.ok) throw new Error("Unable to load notifications.");
      const result = (await res.json()) as {
        notifications?: NotificationItem[];
        unreadCount?: number;
      };
      const notifications = result.notifications ?? [];
      setUnreadCount(result.unreadCount ?? 0);

      if (seenIds.current === null) {
        seenIds.current = new Set(notifications.map((item) => item.id));
        const unreadUpdate = notifications.find(
          (item) => item.type === "TRIP_UPDATE" && !item.readAt,
        );
        if (unreadUpdate) setPopup(unreadUpdate);
        setLoadError("");
        return;
      }

      const newUpdate = notifications.find(
        (item) =>
          item.type === "TRIP_UPDATE" &&
          !item.readAt &&
          !seenIds.current?.has(item.id),
      );
      if (newUpdate) {
        setPopup(newUpdate);
        if ("Notification" in window && window.Notification.permission === "granted") {
          const desktop = new window.Notification(newUpdate.title, {
            body: newUpdate.body,
            tag: newUpdate.id,
          });
          desktop.onclick = () => {
            window.focus();
            router.push(`/dashboard/notifications#notification-${newUpdate.id}`);
            desktop.close();
          };
        }
      }
      for (const item of notifications) seenIds.current.add(item.id);
      setLoadError("");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load notifications.");
    }
  }, [router]);

  useEffect(() => {
    const refreshIfVisible = () => { if (!document.hidden) void load(); };
    const initialLoad = window.setTimeout(() => {
      setDesktopPermission(
        "Notification" in window ? window.Notification.permission : "unsupported",
      );
      refreshIfVisible();
    }, 0);
    const timer = window.setInterval(refreshIfVisible, 30_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [load]);

  /* Close panel on outside click */
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  async function enableDesktopNotifications() {
    if (!("Notification" in window)) { setDesktopPermission("unsupported"); return; }
    try {
      const permission = await window.Notification.requestPermission();
      setDesktopPermission(permission);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to enable browser notifications.");
    }
  }

  async function acknowledge(id: string) {
    try {
      const res = await fetch(`/api/backend/notifications/${id}/read`, { method: "PATCH" });
      if (!res.ok) throw new Error("Unable to acknowledge notification.");
      setPopup(null);
      await load();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to acknowledge notification.");
    }
  }

  return (
    <div className="relative">
      {/* Bell button */}
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition ${
          open
            ? "bg-blue-100 text-blue-700"
            : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        }`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-none text-white shadow-sm">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown panel */}
      {open && (
        <div
          ref={panelRef}
          className="absolute right-0 top-11 z-30 w-80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xl ring-1 ring-black/[0.04]"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-3">
            <div className="flex items-center gap-2">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-500" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <h2 className="text-sm font-bold text-slate-900">Notifications</h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                  {unreadCount}
                </span>
              )}
            </div>
            <Link
              href="/dashboard/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
            >
              View all →
            </Link>
          </div>

          {/* Body */}
          <div className="p-3">
            {desktopPermission === "default" && (
              <button
                type="button"
                onClick={() => void enableDesktopNotifications()}
                className="mb-2 w-full rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-xs text-slate-600 hover:bg-slate-100"
              >
                <span className="font-semibold">Enable desktop alerts</span>
                <span className="ml-1 text-slate-400">— get notified even when minimized</span>
              </button>
            )}
            {desktopPermission === "denied" && (
              <p className="mb-2 text-xs text-slate-400">
                Browser alerts blocked in site settings.
              </p>
            )}

            {loadError && (
              <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {loadError}
              </p>
            )}

            <p className="px-1 text-sm font-medium text-slate-500">
              {unreadCount > 0
                ? `${unreadCount} unread notification${unreadCount > 1 ? "s" : ""}`
                : "You're all caught up ✓"}
            </p>
          </div>
        </div>
      )}

      {/* Toast popup for new trip update */}
      {popup && (
        <section
          role="alertdialog"
          aria-label="New trip update"
          className="ft-modal-enter fixed right-5 top-20 z-50 w-[min(22rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-blue-200/80 bg-white shadow-2xl ring-1 ring-black/[0.06]"
        >
          {/* coloured top bar */}
          <div className="h-1 bg-gradient-to-r from-blue-500 to-indigo-500" />

          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-600">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 2 2 7l10 5 10-5-10-5z" />
                    <path d="M2 17l10 5 10-5" />
                    <path d="M2 12l10 5 10-5" />
                  </svg>
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                    Live update
                  </span>
                  <h2 className="mt-1.5 text-sm font-bold text-slate-900">{popup.title}</h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => setPopup(null)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <p className="mt-2.5 text-sm text-slate-600">{popup.body}</p>

            <div className="mt-4 flex gap-2">
              <Link
                href={
                  popup.data?.tripId && (popup.type === "TRIP_COMPLETED" || popup.type === "TRIP_APPROVED")
                    ? `/dashboard/trips?trip=${popup.data.tripId}`
                    : "/dashboard/notifications"
                }
                onClick={() => setPopup(null)}
                className="flex-1 rounded-xl bg-blue-600 px-3 py-2 text-center text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                {popup.type === "TRIP_COMPLETED" ? "Review & approve" : "View details"}
              </Link>
              <button
                type="button"
                onClick={() => void acknowledge(popup.id)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Acknowledge
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
