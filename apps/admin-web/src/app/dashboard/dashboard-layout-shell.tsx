"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { AdminUser } from "@/lib/server/auth";
import NotificationCenter from "./notification-center";

const navigation = [
  { label: "Overview", href: "/dashboard", icon: "overview", group: "Workspace", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTANT"] },
  { label: "Live Tracking", href: "/dashboard/live-tracking", icon: "tracking", group: "Fleet operations", roles: ["SUPER_ADMIN", "MANAGER"] },
  { label: "Bookings & Schedule", href: "/dashboard/bookings", icon: "bookings", group: "Commercial", roles: ["SUPER_ADMIN", "MANAGER"] },
  { label: "Customers", href: "/dashboard/customers", icon: "customers", group: "Commercial", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTANT"] },
  { label: "Suppliers", href: "/dashboard/suppliers", icon: "suppliers", group: "Commercial", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTANT"] },
  { label: "Partner Bids", href: "/dashboard/bids", icon: "bids", group: "Commercial", roles: ["SUPER_ADMIN", "MANAGER"] },
  { label: "Supplier Marketplace", href: "/dashboard/marketplace", icon: "bids", group: "Commercial", roles: ["SUPER_ADMIN", "MANAGER"] },
  { label: "Billing & Payments", href: "/dashboard/billing", icon: "billing", group: "Commercial", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTANT"] },
  { label: "Vehicle Documents", href: "/dashboard/documents", icon: "documents", group: "Fleet operations", roles: ["SUPER_ADMIN", "MANAGER"] },
  { label: "Trips", href: "/dashboard/trips", icon: "trips", group: "Fleet operations", roles: ["SUPER_ADMIN", "MANAGER"] },
  { label: "Vehicles", href: "/dashboard/vehicles", icon: "vehicles", group: "Fleet operations", roles: ["SUPER_ADMIN", "MANAGER"] },
  { label: "Drivers", href: "/dashboard/drivers", icon: "drivers", group: "Fleet operations", roles: ["SUPER_ADMIN", "MANAGER"] },
  { label: "Maintenance", href: "/dashboard/maintenance", icon: "maintenance", group: "Fleet operations", roles: ["SUPER_ADMIN", "MANAGER"] },
  { label: "Fuel Management", href: "/dashboard/fuel", icon: "fuel", group: "Finance & insights", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTANT"] },
  { label: "Expenses", href: "/dashboard/expenses", icon: "expenses", group: "Finance & insights", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTANT"] },
  { label: "Payroll & Advances", href: "/dashboard/payroll", icon: "payroll", group: "Finance & insights", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTANT"] },
  { label: "Attendance & Leave", href: "/dashboard/payroll#attendance", icon: "attendance", group: "Finance & insights", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTANT"] },
  { label: "Reports", href: "/dashboard/reports", icon: "reports", group: "Finance & insights", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTANT"] },
  { label: "Notifications", href: "/dashboard/notifications", icon: "notifications", group: "Finance & insights", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTANT"] },
  { label: "Locations", href: "/dashboard/locations", icon: "locations", group: "Settings", roles: ["SUPER_ADMIN", "MANAGER"] },
  { label: "User Management", href: "/dashboard/users", icon: "users", group: "Settings", roles: ["SUPER_ADMIN"] },
  { label: "Organisation Settings", href: "/dashboard/settings", icon: "org-settings", group: "Settings", roles: ["SUPER_ADMIN"] },
];

const iconPaths: Record<string, string[]> = {
  overview: ["M3 3h7v7H3z", "M14 3h7v7h-7z", "M14 14h7v7h-7z", "M3 14h7v7H3z"],
  tracking: ["M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11Z", "M12 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"],
  trips: ["M4 17V5", "M4 5l5 5-5 5", "M4 10h13a3 3 0 0 1 0 6h-2", "M17 13l3 3-3 3"],
  vehicles: ["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"],
  drivers: ["M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M20 8v6", "M23 11h-6"],
  maintenance: ["M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 12l-2-2 2.7-3.7Z"],
  fuel: ["M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16", "M4 21h12", "M8 7h3", "M15 8h2l3 3v7a2 2 0 0 1-4 0v-5"],
  expenses: ["M4 4h16v16H4z", "M8 9h8", "M8 13h5", "M8 17h3"],
  payroll: ["M3 6h18v13H3z", "M3 10h18", "M7 15h3", "M17 15h1"],
  attendance: ["M8 2v4", "M16 2v4", "M3 9h18", "M5 4h14a2 2 0 0 1 2 2v13H3V6a2 2 0 0 1 2-2Z", "m8 14 2 2 5-5"],
  reports: ["M4 19V5", "M4 19h17", "M8 16v-4", "M13 16V8", "M18 16V4"],
  bookings: ["M8 2v4", "M16 2v4", "M3 9h18", "M5 4h14a2 2 0 0 1 2 2v13H3V6a2 2 0 0 1 2-2Z", "M12 13v4", "M10 15h4"],
  customers: ["M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M22 21v-2a4 4 0 0 0-3-3.9", "M16 3.1a4 4 0 0 1 0 7.8"],
  suppliers: ["M3 7l9-4 9 4v10l-9 4-9-4z", "M3 7l9 4 9-4", "M12 11v10"],
  billing: ["M4 4h16v13H4z", "M4 9h16", "M8 14h3", "M4 20l2-2 2 2 2-2 2 2 2-2 2 2 2-2 2 2"],
  documents: ["M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z", "M14 3v6h6", "M8 13h8", "M8 17h5"],
  notifications: ["M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9", "M10 21h4"],
  locations: ["M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z", "M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"],
  users: ["M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M20 8v6", "M23 11h-6"],
  "org-settings": ["M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z", "M12 8v4", "M12 16h.01", "M9 12h.01", "M15 12h.01"],
  menu: ["M4 6h16", "M4 12h16", "M4 18h16"],
  close: ["M18 6 6 18", "m6 6 12 12"],
  chevron: ["m9 18 6-6-6-6"],
  logout: ["M10 17l5-5-5-5", "M15 12H3", "M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6"],
};

function Icon({
  name,
  size = 19,
}: {
  name: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {(iconPaths[name] ?? iconPaths.overview).map((path, index) => (
        <path key={index} d={path} />
      ))}
    </svg>
  );
}

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-lg font-black text-white shadow-lg shadow-blue-950/30">
        F
      </div>
      <div>
        <p className="text-[17px] font-bold tracking-tight text-white">FleetTrack</p>
        <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.19em] text-slate-400">
          Fleet intelligence
        </p>
      </div>
    </Link>
  );
}

export default function DashboardLayoutShell({
  user,
  children,
}: {
  user: AdminUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  const visibleNavigation = navigation.filter((item) =>
    item.roles.includes(user.role),
  );

  const currentItem = visibleNavigation.find((item) => {
    const itemPath = item.href.split("#")[0];
    return pathname === itemPath ||
      (itemPath !== "/dashboard" && pathname.startsWith(`${itemPath}/`));
  });

  const pageTitle = currentItem?.label ?? "FleetTrack";

  function renderNavigationItem(item: (typeof navigation)[number]) {
    const itemPath = item.href.split("#")[0];
    const active =
      pathname === itemPath ||
      (itemPath !== "/dashboard" &&
        !item.href.includes("#") &&
        pathname.startsWith(`${itemPath}/`));

    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        onClick={() => setMenuOpen(false)}
        className={`group relative flex items-center gap-3 rounded-xl px-3 py-[10px] text-[13px] transition-all duration-200 ${
          active
            ? "bg-blue-500/15 font-semibold text-white"
            : "text-slate-400 hover:bg-white/[0.055] hover:text-slate-100"
        }`}
      >
        {active && (
          <span className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-blue-400" />
        )}
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
            active
              ? "bg-blue-500/20 text-blue-300"
              : "text-slate-500 group-hover:text-slate-200"
          }`}
        >
          <Icon name={item.icon} size={18} />
        </span>
        <span className="flex-1">{item.label}</span>
        {active && <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />}
      </Link>
    );
  }

  function renderNavigation() {
    return visibleNavigation.map((item, index) => (
      <div key={item.href}>
        {(index === 0 || visibleNavigation[index - 1].group !== item.group) && (
          <p className={`${index === 0 ? "" : "mt-7"} mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500`}>
            {item.group}
          </p>
        )}
        {renderNavigationItem(item)}
      </div>
    ));
  }



  return (
    <main className="min-h-screen bg-[#f5f7fb] text-slate-800">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-white/[0.06] bg-[#0d1b2e] text-white lg:flex">
        <div className="flex h-[78px] shrink-0 items-center border-b border-white/[0.07] px-6">
          <Brand />
        </div>

        <nav className="flex-1 overflow-y-auto px-3.5 py-6">
          {renderNavigation()}
        </nav>

        <div className="space-y-3 border-t border-white/[0.07] p-4">
          {/* Live status pill */}
          <div className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500/10 to-transparent px-3.5 py-2.5 ring-1 ring-emerald-500/15">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span className="text-[11px] font-semibold text-emerald-300">Fleet operations live</span>
          </div>
          {/* User row */}
          <div className="flex min-w-0 items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.035] px-3 py-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-blue-300/20 bg-gradient-to-br from-blue-500/40 to-indigo-500/20 text-sm font-bold text-blue-100">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-white">{user.name}</p>
              <p className="mt-0.5 truncate text-[10px] font-medium uppercase tracking-wider text-slate-500">
                {user.role.replaceAll("_", " ")}
              </p>
            </div>
          </div>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-[264px]">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-xl sm:px-7 lg:px-9">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label={menuOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 lg:hidden"
            >
              <Icon name={menuOpen ? "close" : "menu"} size={19} />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
                <span className="hidden sm:inline">Workspace</span>
                <Icon name="chevron" size={12} />
                <span className="truncate text-slate-500">{pageTitle}</span>
              </div>
              <h1 className="mt-0.5 truncate text-[15px] font-bold tracking-tight text-slate-900">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-4">
            <div className="hidden h-8 items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-[11px] font-semibold text-emerald-700 md:flex">
              <span className="relative flex h-1.5 w-1.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </span>
              Fleet live
            </div>
            <div className="flex items-center">
              <NotificationCenter />
            </div>
            <div className="hidden h-8 w-px bg-slate-200 sm:block" />
            <div className="hidden min-w-0 items-center gap-2.5 sm:flex">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="hidden min-w-0 md:block">
                <p className="max-w-36 truncate text-xs font-semibold text-slate-800">{user.name}</p>
                <p className="mt-0.5 text-[10px] text-slate-400">{user.role.replaceAll("_", " ")}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              disabled={loggingOut}
              aria-label="Sign out"
              title={loggingOut ? "Signing out..." : "Sign out"}
              className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
            >
              <Icon name="logout" size={15} />
              <span className="hidden md:inline">{loggingOut ? "Signing out..." : "Sign out"}</span>
            </button>
          </div>
        </header>

        {menuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMenuOpen(false)}
              className="absolute inset-0 h-full w-full bg-slate-950/60 backdrop-blur-sm"
            />
            <aside className="relative flex h-full w-[min(19rem,88vw)] flex-col border-r border-white/10 bg-[#0d1b2e] text-white shadow-2xl">
              <div className="flex h-[78px] shrink-0 items-center justify-between border-b border-white/[0.07] px-5">
                <Brand />
                <button
                  type="button"
                  aria-label="Close navigation"
                  onClick={() => setMenuOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <Icon name="close" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto px-3.5 py-6">
                {renderNavigation()}
              </nav>
              <div className="border-t border-white/[0.07] p-4">
                <div className="flex min-w-0 items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.035] p-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-blue-300/20 bg-gradient-to-br from-blue-400/25 to-indigo-400/10 text-sm font-bold text-blue-100">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-white">{user.name}</p>
              <p className="mt-0.5 truncate text-[10px] font-medium uppercase tracking-wider text-slate-500">
                {user.role.replaceAll("_", " ")}
              </p>
            </div>
          </div>
              </div>
            </aside>
          </div>
        )}

        <div className="min-h-[calc(100vh-72px)]">
          {children}
        </div>
      </div>
    </main>
  );
}
