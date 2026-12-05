"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorBanner, PageHeader, Skeleton, SvgIcon, headerButton } from "@/components/ui";

// ─── Types ───────────────────────────────────────────────────────────────────

type CountAmount = { count: number; amount: number | string };

type ReportsData = {
  filters: { from: string | null; to: string | null };
  trips: {
    total: number; created: number; inProgress: number;
    completed: number; cancelled: number; completedDistanceKm: number | string;
  };
  expenses: {
    totalCount: number; totalAmount: number | string;
    pending: CountAmount; approved: CountAmount; rejected: CountAmount;
    byCategory: { category: string; count: number; amount: number | string }[];
  };
  drivers: {
    total: number; active: number;
    completedTripPerformance: {
      driverId: string; name: string; employeeCode: string | null;
      completedTrips: number; distanceKm: number | string;
      completionRate: number | null; approvedExpensePerCompletedTrip: number | null;
      approvedFuelPurchaseCostPerKm: number | null; gpsPointsPerCompletedTrip: number | null;
    }[];
    performanceLimitations: string[];
  };
  vehicles: {
    total: number; active: number;
    completedTripUtilization: {
      vehicleId: string; registrationNumber: string;
      make: string | null; model: string | null;
      completedTrips: number; distanceKm: number | string;
    }[];
  };
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

const inr = (v: number | string) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(v));

const num = (v: number | string) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(Number(v));

function csvCell(v: unknown) { return `"${String(v ?? "").replaceAll('"', '""')}"`; }

// ─── Report card definitions ─────────────────────────────────────────────────

const REPORT_CARDS = [
  {
    id: "pl",
    title: "Profit & Loss",
    desc: "Revenue vs expenses per trip and overall fleet",
    gradient: "from-emerald-400 to-green-600",
    bg: "bg-emerald-50",
    border: "border-emerald-100",
    paths: ["M12 2 2 7l10 5 10-5-10-5z", "M2 17l10 5 10-5", "M2 12l10 5 10-5"],
  },
  {
    id: "trips",
    title: "Trip Revenue Report",
    desc: "Completed trips, distance and earnings summary",
    gradient: "from-blue-400 to-indigo-600",
    bg: "bg-blue-50",
    border: "border-blue-100",
    paths: ["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"],
  },
  {
    id: "drivers",
    title: "Driver Performance",
    desc: "Completion rate, distance and cost-per-trip per driver",
    gradient: "from-orange-400 to-red-500",
    bg: "bg-orange-50",
    border: "border-orange-100",
    paths: ["M20 21a8 8 0 0 0-16 0", "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8"],
  },
  {
    id: "vehicles",
    title: "Vehicle Utilization",
    desc: "Fleet usage by vehicle — trips and kilometres covered",
    gradient: "from-violet-400 to-purple-600",
    bg: "bg-violet-50",
    border: "border-violet-100",
    paths: ["M1 3h15v13H1z", "M16 8h4l3 3v5h-7V8z", "M5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", "M18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"],
  },
  {
    id: "expenses",
    title: "Expense Analysis",
    desc: "Spending by category, approval status and amounts",
    gradient: "from-amber-400 to-yellow-500",
    bg: "bg-amber-50",
    border: "border-amber-100",
    paths: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M9 13h6", "M9 17h4"],
  },
  {
    id: "fleet",
    title: "Fleet Overview",
    desc: "Totals across trips, drivers, vehicles and expenses",
    gradient: "from-teal-400 to-cyan-600",
    bg: "bg-teal-50",
    border: "border-teal-100",
    paths: ["M18 20V10", "M12 20V4", "M6 20v-6"],
  },
] as const;

type ReportId = (typeof REPORT_CARDS)[number]["id"];

type ExportScope = "all" | "trips" | "expenses" | "drivers" | "vehicles";

const EXPORT_OPTIONS: { value: ExportScope; label: string }[] = [
  { value: "all", label: "Export: All sections" },
  { value: "trips", label: "Export: Trips" },
  { value: "expenses", label: "Export: Expenses" },
  { value: "drivers", label: "Export: Drivers" },
  { value: "vehicles", label: "Export: Vehicles" },
];

// ─── Component ────────────────────────────────────────────────────────────────

export default function ReportsClient() {
  const [report, setReport] = useState<ReportsData | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState<ReportId | null>(null);
  const [exportScope, setExportScope] = useState<ExportScope>("all");
  const sectionRef = useRef<HTMLDivElement>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const q = params.toString();
      const res = await fetch(`/api/backend/reports/summary${q ? `?${q}` : ""}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? "Unable to load reports");
      setReport(data as ReportsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load reports");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => { void loadReport(); }, [loadReport]);

  useEffect(() => { window.scrollTo({ top: 0 }); }, []);

  function openReport(id: ReportId) {
    setActive((cur) => (cur === id ? null : id));
    setTimeout(() => sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  }

  function exportCsv() {
    if (!report) return;
    const include = (section: Exclude<ExportScope, "all">) => exportScope === "all" || exportScope === section;
    const rows: unknown[][] = [
      ["FleetTrack report", exportScope === "all" ? "All sections" : EXPORT_OPTIONS.find((o) => o.value === exportScope)?.label],
      ["From", report.filters.from ?? "All dates"],
      ["To", report.filters.to ?? "All dates"],
    ];
    if (include("trips")) {
      rows.push(
        [],
        ["Trip summary"],
        ["Total", report.trips.total], ["Completed", report.trips.completed],
        ["In progress", report.trips.inProgress], ["Cancelled", report.trips.cancelled],
        ["Completed distance (km)", report.trips.completedDistanceKm],
      );
    }
    if (include("expenses")) {
      rows.push(
        [],
        ["Expense summary"],
        ["Total submitted", report.expenses.totalAmount],
        ["Pending", report.expenses.pending.amount], ["Approved", report.expenses.approved.amount],
        ["Rejected", report.expenses.rejected.amount],
        [],
        ["Expense category", "Count", "Amount (INR)"],
        ...report.expenses.byCategory.map((r) => [r.category, r.count, r.amount]),
      );
    }
    if (include("drivers")) {
      rows.push(
        [],
        ["Driver", "Code", "Completed trips", "Distance (km)", "Completion %", "Expense/trip", "Fuel/km", "GPS/trip"],
        ...report.drivers.completedTripPerformance.map((d) => [
          d.name, d.employeeCode, d.completedTrips, d.distanceKm,
          d.completionRate, d.approvedExpensePerCompletedTrip, d.approvedFuelPurchaseCostPerKm, d.gpsPointsPerCompletedTrip,
        ]),
      );
    }
    if (include("vehicles")) {
      rows.push(
        [],
        ["Vehicle", "Make", "Model", "Completed trips", "Distance (km)"],
        ...report.vehicles.completedTripUtilization.map((v) => [
          v.registrationNumber, v.make, v.model, v.completedTrips, v.distanceKm,
        ]),
      );
    }
    const csv = `﻿${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `fleettrack-report-${exportScope}-${report.filters.from ?? "all"}-${report.filters.to ?? "dates"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="ft-page-enter mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Analytics"
        title="Reports"
        description="Fleet operations, trip performance and expense analysis across your entire fleet."
        icon={<SvgIcon paths={["M18 20V10", "M12 20V4", "M6 20v-6"]} size={24} />}
        action={
          <div className="flex gap-2">
            <select
              value={exportScope}
              onChange={(e) => setExportScope(e.target.value as ExportScope)}
              aria-label="Export scope"
              className="rounded-xl border border-white/25 bg-white/15 px-3 py-2.5 text-sm font-semibold text-white outline-none backdrop-blur-sm [&>option]:text-slate-900"
            >
              {EXPORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <button onClick={exportCsv} disabled={!report} className={headerButton}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Export CSV
            </button>
            <button onClick={() => void loadReport()} disabled={loading} className={headerButton}>
              {loading ? "Refreshing…" : "↻ Refresh"}
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} onRetry={loadReport} />

      {/* ── Report card grid ── */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {REPORT_CARDS.map((card) => {
          const isActive = active === card.id;
          return (
            <button
              key={card.id}
              onClick={() => openReport(card.id)}
              className={`group relative flex items-center gap-5 overflow-hidden rounded-2xl border bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99] ${
                isActive ? `${card.border} ring-2 ring-offset-1 ring-blue-400` : "border-slate-200/80"
              }`}
            >
              {/* Decorative corner blob */}
              <div className={`absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-10 bg-gradient-to-br ${card.gradient}`} />

              {/* Icon box */}
              <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${card.gradient} shadow-sm`}>
                <SvgIcon paths={[...card.paths]} size={28} className="text-white" />
              </div>

              {/* Text */}
              <div className="min-w-0 flex-1">
                <p className="font-bold text-slate-900 text-base leading-tight">{card.title}</p>
                <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">{card.desc}</p>
                <p className={`mt-2.5 text-xs font-bold transition ${isActive ? "text-blue-600" : "text-slate-400 group-hover:text-blue-500"}`}>
                  {isActive ? "Collapse ↑" : "View report →"}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Date filter ── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">From date</p>
            <input
              type="date" value={from} max={to || undefined}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div>
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">To date</p>
            <input
              type="date" value={to} min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <button
            onClick={() => void loadReport()} disabled={loading}
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Apply filters
          </button>
          <button
            onClick={() => { setFrom(""); setTo(""); }}
            disabled={loading || (!from && !to)}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            Clear
          </button>
          <p className="ml-auto text-xs text-slate-400">Filtered by creation date</p>
        </div>
      </div>

      {/* ── Analytics sections ── */}
      {loading && !report ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}
        </div>
      ) : report ? (
        <div ref={sectionRef} className="scroll-mt-24 space-y-5">
          {/* Always visible: KPI strip */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Total trips", value: String(report.trips.total), sub: `${report.trips.completed} completed`, color: "text-blue-700", bg: "bg-blue-50", paths: ["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"] },
              { label: "Distance covered", value: `${num(report.trips.completedDistanceKm)} km`, sub: "On completed trips", color: "text-violet-700", bg: "bg-violet-50", paths: ["M1 3h15v13H1z", "M16 8h4l3 3v5h-7V8z", "M5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", "M18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"] },
              { label: "Total expenses", value: inr(report.expenses.totalAmount), sub: `${report.expenses.totalCount} submissions`, color: "text-amber-700", bg: "bg-amber-50", paths: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M9 13h6", "M9 17h4"] },
              { label: "Active fleet", value: `${report.drivers.active} drivers`, sub: `${report.vehicles.active} vehicles`, color: "text-emerald-700", bg: "bg-emerald-50", paths: ["M20 21a8 8 0 0 0-16 0", "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8"] },
            ].map(({ label, value, sub, color, bg, paths }) => (
              <div key={label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400">{label}</p>
                    <p className={`mt-2 text-2xl font-extrabold tracking-tight ${color}`}>{value}</p>
                    <p className="mt-1 text-xs text-slate-400">{sub}</p>
                  </div>
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${bg}`}>
                    <SvgIcon paths={paths} size={18} className={color} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* P&L / Trip details */}
          {(active === "pl" || active === "trips" || active === "fleet") && (
            <div className="grid gap-5 xl:grid-cols-2">
              <Section title="Trip status breakdown" desc="Trip counts for the selected period">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {([
                    ["Scheduled", report.trips.created, "bg-amber-50 text-amber-700"],
                    ["In progress", report.trips.inProgress, "bg-blue-50 text-blue-700"],
                    ["Completed", report.trips.completed, "bg-emerald-50 text-emerald-700"],
                    ["Cancelled", report.trips.cancelled, "bg-red-50 text-red-700"],
                  ] as [string, number, string][]).map(([label, value, cls]) => (
                    <div key={label} className={`rounded-xl px-4 py-4 ${cls.split(" ")[0]}`}>
                      <p className={`text-2xl font-extrabold ${cls.split(" ")[1]}`}>{value}</p>
                      <p className="mt-1 text-xs font-semibold text-slate-600">{label}</p>
                    </div>
                  ))}
                </div>
              </Section>

              <Section title="Expense approval status" desc="Submitted amounts by review stage">
                <div className="divide-y divide-slate-100">
                  {[
                    { label: "Pending review", data: report.expenses.pending, bar: "bg-amber-400", badge: "bg-amber-50 text-amber-700" },
                    { label: "Approved", data: report.expenses.approved, bar: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700" },
                    { label: "Rejected", data: report.expenses.rejected, bar: "bg-red-500", badge: "bg-red-50 text-red-700" },
                  ].map(({ label, data, bar, badge }) => {
                    const total = Number(report.expenses.totalAmount) || 1;
                    const pct = Math.round((Number(data.amount) / total) * 100);
                    return (
                      <div key={label} className="px-5 py-4">
                        <div className="flex items-center justify-between gap-4 mb-2">
                          <div className="flex items-center gap-2">
                            <span className={`inline-block h-2 w-2 rounded-full ${bar}`} />
                            <span className="text-sm font-semibold text-slate-700">{label}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge}`}>{data.count}</span>
                          </div>
                          <span className="text-sm font-bold text-slate-900 tabular-nums">{inr(data.amount)}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full transition-all duration-700 ${bar}`} style={{ width: `${Math.max(pct, pct > 0 ? 2 : 0)}%` }} />
                        </div>
                        <p className="mt-1 text-[10px] text-slate-400">{pct}% of total</p>
                      </div>
                    );
                  })}
                </div>
              </Section>
            </div>
          )}

          {/* Expense analysis */}
          {(active === "expenses" || active === "fleet") && (
            <Section title="Expenses by category" desc="Spending distribution across expense types">
              {report.expenses.byCategory.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">No expenses for this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                      <tr>
                        <th className="px-5 py-3">Category</th>
                        <th className="px-5 py-3">Count</th>
                        <th className="px-5 py-3 text-right">Amount</th>
                        <th className="px-5 py-3 text-right">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.expenses.byCategory.map((item) => {
                        const total = Number(report.expenses.approved.amount) || 1;
                        const pct = Math.round((Number(item.amount) / total) * 100);
                        return (
                          <tr key={item.category} className="hover:bg-slate-50/60">
                            <td className="px-5 py-3.5 font-semibold text-slate-800 capitalize">{item.category.replaceAll("_", " ").toLowerCase()}</td>
                            <td className="px-5 py-3.5 text-slate-500">{item.count}</td>
                            <td className="px-5 py-3.5 text-right font-bold text-slate-900">{inr(item.amount)}</td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                                  <div className="h-full rounded-full bg-blue-500" style={{ width: `${Math.min(pct, 100)}%` }} />
                                </div>
                                <span className="text-xs text-slate-400 w-7 text-right">{pct}%</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          )}

          {/* Driver performance */}
          {(active === "drivers" || active === "fleet") && (
            <Section title="Driver performance indicators" desc="Activity and approved costs for completed trips — descriptive, not a ranking">
              {report.drivers.completedTripPerformance.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">No completed trips found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                      <tr>
                        <th className="px-5 py-3">Driver</th>
                        <th className="px-5 py-3 text-center">Trips</th>
                        <th className="px-5 py-3 text-center">Completion</th>
                        <th className="px-5 py-3 text-right">Distance</th>
                        <th className="px-5 py-3 text-right">Expense/trip</th>
                        <th className="px-5 py-3 text-right">Fuel/km</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.drivers.completedTripPerformance.map((d) => (
                        <tr key={d.driverId} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-slate-900">{d.name}</p>
                            {d.employeeCode && <p className="text-xs text-slate-400">{d.employeeCode}</p>}
                          </td>
                          <td className="px-5 py-3.5 text-center">
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-700">{d.completedTrips}</span>
                          </td>
                          <td className="px-5 py-3.5 text-center text-slate-600">
                            {d.completionRate == null ? "—" : `${num(d.completionRate)}%`}
                          </td>
                          <td className="px-5 py-3.5 text-right font-semibold text-slate-800">{num(d.distanceKm)} km</td>
                          <td className="px-5 py-3.5 text-right text-slate-600">
                            {d.approvedExpensePerCompletedTrip == null ? "—" : inr(d.approvedExpensePerCompletedTrip)}
                          </td>
                          <td className="px-5 py-3.5 text-right text-slate-600">
                            {d.approvedFuelPurchaseCostPerKm == null ? "—" : `${inr(d.approvedFuelPurchaseCostPerKm)}/km`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {report.drivers.performanceLimitations.length > 0 && (
                <div className="border-t border-slate-100 px-5 py-3">
                  <ul className="list-disc space-y-1 pl-5 text-xs text-amber-700">
                    {report.drivers.performanceLimitations.map((l) => <li key={l}>{l}</li>)}
                  </ul>
                </div>
              )}
            </Section>
          )}

          {/* Vehicle utilization */}
          {(active === "vehicles" || active === "fleet") && (
            <Section title="Vehicle utilization" desc="Completed trips and distance covered per vehicle">
              {report.vehicles.completedTripUtilization.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">No completed trips found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                      <tr>
                        <th className="px-5 py-3">Vehicle</th>
                        <th className="px-5 py-3 text-center">Completed trips</th>
                        <th className="px-5 py-3 text-right">Total distance</th>
                        <th className="px-5 py-3 text-right">Avg per trip</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.vehicles.completedTripUtilization.map((v) => {
                        const avg = v.completedTrips > 0 ? Number(v.distanceKm) / v.completedTrips : 0;
                        return (
                          <tr key={v.vehicleId} className="hover:bg-slate-50/60">
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-slate-900">{v.registrationNumber}</p>
                              {(v.make || v.model) && <p className="text-xs text-slate-400">{[v.make, v.model].filter(Boolean).join(" ")}</p>}
                            </td>
                            <td className="px-5 py-3.5 text-center">
                              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-violet-50 text-sm font-bold text-violet-700">{v.completedTrips}</span>
                            </td>
                            <td className="px-5 py-3.5 text-right font-bold text-slate-900">{num(v.distanceKm)} km</td>
                            <td className="px-5 py-3.5 text-right text-slate-500">{avg > 0 ? `${num(avg)} km` : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          )}

          {active === null && (
            <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center text-slate-400">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100">
                <SvgIcon paths={["M18 20V10", "M12 20V4", "M6 20v-6"]} size={22} />
              </div>
              <p className="font-semibold text-slate-600">Select a report card above to view details</p>
              <p className="mt-1 text-sm">Fleet overview, driver performance, vehicle utilisation and more.</p>
            </div>
          )}
        </div>
      ) : !error ? (
        <p className="text-center text-sm text-slate-400">No report data available.</p>
      ) : null}
    </section>
  );
}

function Section({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4">
        <p className="font-bold text-slate-900">{title}</p>
        <p className="mt-0.5 text-xs text-slate-400">{desc}</p>
      </div>
      <div>{children}</div>
    </div>
  );
}
