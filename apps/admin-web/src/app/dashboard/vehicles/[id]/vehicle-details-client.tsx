"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ErrorBanner, Paginator, Pill, Skeleton, SvgIcon, usePagination } from "@/components/ui";

// ─── Types ───────────────────────────────────────────────────────────────────

type VehicleStatus = "ACTIVE" | "INACTIVE" | "MAINTENANCE";

type Vehicle = {
  id: string;
  registrationNumber: string;
  make: string | null;
  model: string | null;
  year: number | null;
  fuelType: string | null;
  capacityKg: number | string | null;
  currentOdometer: number | string;
  status: VehicleStatus;
  assignedDriver?: { id: string; user: { name: string; phone: string } } | null;
};

type Trip = {
  id: string; tripNumber: string; status: string;
  startLocation: string; endLocation: string;
  startOdometer: number | string;
  endOdometer?: number | string | null;
  totalDistanceKm?: number | string | null;
  estimatedRevenue?: number | string | null;
  actualRevenue?: number | string | null;
  startedAt?: string | null; completedAt?: string | null; createdAt: string;
  vehicleId?: string;
  driver: { user: { name: string } };
};

type Expense = {
  id: string; category: string; amount: number | string;
  status: string; description: string | null;
  createdAt: string;
  trip: { id: string; tripNumber: string } | null;
};

type FuelEntry = {
  id: string; vehicleId: string; status: string;
  volumeLiters: number | string; unitPrice: number | string; totalCost: number | string;
  odometer: number | string; fuelStation: string | null; isFullTank: boolean;
  createdAt: string;
  trip: { id: string; tripNumber: string };
};

type Doc = {
  id: string; type: string; documentNumber: string | null;
  expiryDate: string; daysToExpiry: number;
};

type Maintenance = {
  id: string; type: string; description: string | null;
  cost: number | string | null; status: string;
  scheduledDate: string; completedDate?: string | null;
};

type Tab = "trips" | "fuel" | "expenses" | "documents" | "maintenance";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const inr = (v: number | string | null | undefined) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(v ?? 0));

const num = (v: number | string | null | undefined) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(Number(v ?? 0));

const shortDate = (iso?: string | null) => {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso));
};

async function apiFetch(path: string) {
  const res = await fetch(`/api/backend/${path}`, { cache: "no-store" });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message ?? "Request failed");
  return data;
}

function unwrap<T>(r: unknown): T[] {
  if (Array.isArray(r)) return r as T[];
  if (r && typeof r === "object" && "data" in r && Array.isArray((r as { data: unknown }).data))
    return (r as { data: T[] }).data;
  return [];
}

const statusConfig: Record<string, { label: string; tone: "green" | "blue" | "amber" | "red" | "slate" }> = {
  CREATED:     { label: "Scheduled",  tone: "amber" },
  IN_PROGRESS: { label: "On Trip",    tone: "blue" },
  COMPLETED:   { label: "Completed",  tone: "green" },
  CANCELLED:   { label: "Cancelled",  tone: "red" },
};

const vehicleStatusTone: Record<VehicleStatus, "green" | "amber" | "slate"> = {
  ACTIVE:      "green",
  INACTIVE:    "slate",
  MAINTENANCE: "amber",
};

const DOC_TYPES: Record<string, string> = {
  RC: "Registration (RC)", INSURANCE: "Insurance", PERMIT: "National Permit",
  FITNESS: "Fitness Certificate", PUC: "Pollution (PUC)", ROAD_TAX: "Road Tax", OTHER: "Other",
};

const TAB_ICONS: Record<Tab, string[]> = {
  trips:       ["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"],
  fuel:        ["M3 22V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17", "M3 22h12", "M15 10h2a2 2 0 0 1 2 2v5a1 1 0 0 0 2 0V7l-3-3", "M7 8h4"],
  expenses:    ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M9 13h6", "M9 17h4"],
  documents:   ["M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z", "M14 3v6h6", "M8 13h8", "M8 17h5"],
  maintenance: ["M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"],
};

// ─── Component ───────────────────────────────────────────────────────────────

export default function VehicleDetailsClient({ vehicleId }: { vehicleId: string }) {
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [fuelEntries, setFuelEntries] = useState<FuelEntry[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [maintenance, setMaintenance] = useState<Maintenance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("trips");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [v, allTrips, allExpenses, allFuel, allDocs, allMaintenance] = await Promise.all([
        apiFetch(`vehicles/${vehicleId}`),
        apiFetch("trips"),
        apiFetch("expenses"),
        apiFetch(`fuel/entries?vehicleId=${vehicleId}`),
        apiFetch("vehicle-documents"),
        apiFetch("maintenance"),
      ]);
      setVehicle(v as Vehicle);
      const vehicleTrips = unwrap<Trip>(allTrips).filter((t) => t.vehicleId === vehicleId);
      const tripIds = new Set(vehicleTrips.map((t) => t.id));
      setTrips(vehicleTrips);
      setExpenses(unwrap<Expense>(allExpenses).filter((e) => e.trip && tripIds.has(e.trip.id)));
      setFuelEntries(unwrap<FuelEntry>(allFuel).filter((f) => f.vehicleId === vehicleId || tripIds.has(f.trip.id)));
      setDocs(unwrap<Doc>(allDocs).filter((d) => {
        const anyDoc = d as unknown as Record<string, unknown>;
        const vid = anyDoc.vehicleId ?? (anyDoc.vehicle as Record<string, unknown> | undefined)?.id;
        return vid === vehicleId;
      }));
      setMaintenance(unwrap<Maintenance>(allMaintenance).filter((m) => {
        const anyM = m as unknown as Record<string, unknown>;
        const vid = anyM.vehicleId ?? (anyM.vehicle as Record<string, unknown> | undefined)?.id;
        return vid === vehicleId;
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load vehicle.");
    } finally { setLoading(false); }
  }, [vehicleId]);

  useEffect(() => { void load(); }, [load]);

  // Fuel is tracked in the Fuel Book, so it is excluded from the general expense total.
  const otherExpenses = useMemo(() => expenses.filter((e) => e.category !== "FUEL"), [expenses]);
  const approvedOtherExpenses = useMemo(() =>
    otherExpenses.filter((e) => e.status === "APPROVED").reduce((s, e) => s + Number(e.amount), 0),
    [otherExpenses]);
  const approvedFuelEntries = useMemo(() => fuelEntries.filter((f) => f.status === "APPROVED"), [fuelEntries]);
  const approvedFuelCost = approvedFuelEntries.reduce((s, f) => s + Number(f.totalCost), 0);
  const approvedFuelLitres = approvedFuelEntries.reduce((s, f) => s + Number(f.volumeLiters), 0);

  const completedTrips = useMemo(() => trips.filter((t) => t.status === "COMPLETED"), [trips]);
  const totalRevenue = useMemo(() =>
    completedTrips.reduce((s, t) => s + Number(t.actualRevenue ?? t.estimatedRevenue ?? 0), 0),
    [completedTrips]);
  const totalProfit = totalRevenue - approvedOtherExpenses - approvedFuelCost;
  const totalDistance = useMemo(() =>
    completedTrips.reduce((s, t) => s + Number(t.totalDistanceKm ?? 0), 0),
    [completedTrips]);

  const tripPage = usePagination(trips, 20);
  const expPage = usePagination(otherExpenses, 20);
  const fuelPage = usePagination(fuelEntries, 20);
  const docPage = usePagination(docs, 20);
  const mPage = usePagination(maintenance, 20);

  if (loading) return (
    <div className="mx-auto max-w-[1200px] space-y-4 px-4 py-8 sm:px-7">
      <Skeleton className="h-32 rounded-2xl" />
      <Skeleton className="h-20 rounded-2xl" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );

  if (!vehicle) return (
    <div className="mx-auto max-w-[1200px] px-4 py-16 text-center sm:px-7">
      <p className="text-slate-500">Vehicle not found.</p>
      <Link href="/dashboard/vehicles" className="mt-4 inline-block text-sm font-semibold text-blue-600 hover:underline">← Back to vehicles</Link>
    </div>
  );

  const statusTone = vehicleStatusTone[vehicle.status as VehicleStatus] ?? "slate";

  return (
    <div className="ft-page-enter mx-auto max-w-[1200px] space-y-5 px-4 py-6 sm:px-7">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/dashboard/vehicles" className="hover:text-slate-700">Vehicles</Link>
        <span>/</span>
        <span className="font-semibold text-slate-700">{vehicle.registrationNumber}</span>
      </nav>

      <ErrorBanner message={error} onRetry={load} />

      {/* ── Vehicle header (TransportBook-style) ── */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        {/* Top bar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-[#0d1e35] via-[#162e55] to-[#1a3870] px-6 py-5">
          <div className="flex flex-1 flex-wrap items-center gap-4">
            {/* Registration badge */}
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10 backdrop-blur-sm">
                <SvgIcon paths={["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"]} size={24} className="text-white" />
              </div>
              <div>
                <p className="text-xs font-semibold text-white/50 uppercase tracking-widest">Registration</p>
                <p className="text-xl font-extrabold tracking-widest text-white">{vehicle.registrationNumber}</p>
              </div>
            </div>
            {/* Vehicle info pills */}
            <div className="flex flex-wrap items-center gap-2">
              {(vehicle.make || vehicle.model) && (
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white/80">
                  {[vehicle.make, vehicle.model].filter(Boolean).join(" ")}
                </span>
              )}
              {vehicle.fuelType && (
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white/80">
                  {vehicle.fuelType}
                </span>
              )}
              {vehicle.year && (
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white/80">
                  {vehicle.year}
                </span>
              )}
            </div>
          </div>
          {/* Status + actions */}
          <div className="flex items-center gap-3">
            <span className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
              vehicle.status === "ACTIVE" ? "bg-emerald-500/20 text-emerald-300" :
              vehicle.status === "MAINTENANCE" ? "bg-amber-500/20 text-amber-300" :
              "bg-slate-500/20 text-slate-300"
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${
                vehicle.status === "ACTIVE" ? "bg-emerald-400" :
                vehicle.status === "MAINTENANCE" ? "bg-amber-400" : "bg-slate-400"
              }`} />
              {vehicle.status}
            </span>
            <Link href={`/dashboard/vehicles`} className="rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/20">
              ← Back
            </Link>
          </div>
        </div>

        {/* Driver + odometer bar */}
        <div className="grid grid-cols-2 divide-x divide-slate-100 sm:grid-cols-4">
          {[
            {
              label: "Assigned driver",
              value: vehicle.assignedDriver?.user.name ?? "Unassigned",
              sub: vehicle.assignedDriver?.user.phone ?? "",
            },
            { label: "Current odometer", value: `${num(vehicle.currentOdometer)} km`, sub: "Total distance on record" },
            { label: "Capacity", value: vehicle.capacityKg ? `${num(vehicle.capacityKg)} kg` : "—", sub: "Payload capacity" },
            { label: "Total trips", value: String(trips.length), sub: `${completedTrips.length} completed` },
          ].map(({ label, value, sub }) => (
            <div key={label} className="px-5 py-4">
              <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
              <p className="mt-1 text-base font-bold text-slate-900">{value}</p>
              {sub && <p className="mt-0.5 text-[10px] text-slate-400">{sub}</p>}
            </div>
          ))}
        </div>

        {/* P&L summary bar — mirrors TransportBook */}
        <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/60 lg:grid-cols-4">
          <div className="px-6 py-4 text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Trip Revenue</p>
            <p className="mt-1.5 text-2xl font-extrabold text-blue-700">{inr(totalRevenue)}</p>
            <p className="mt-0.5 text-[10px] text-slate-400">{num(totalDistance)} km covered</p>
          </div>
          <div className="px-6 py-4 text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Fuel Cost</p>
            <p className="mt-1.5 text-2xl font-extrabold text-orange-600">{inr(approvedFuelCost)}</p>
            <p className="mt-0.5 text-[10px] text-slate-400">{num(approvedFuelLitres)} L · {approvedFuelEntries.length} fills</p>
          </div>
          <div className="px-6 py-4 text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Other Expenses</p>
            <p className="mt-1.5 text-2xl font-extrabold text-red-600">{inr(approvedOtherExpenses)}</p>
            <p className="mt-0.5 text-[10px] text-slate-400">{otherExpenses.filter((e) => e.status === "APPROVED").length} approved</p>
          </div>
          <div className="px-6 py-4 text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Total Profit</p>
            <p className={`mt-1.5 text-2xl font-extrabold ${totalProfit >= 0 ? "text-emerald-600" : "text-red-600"}`}>
              {totalProfit >= 0 ? "" : "−"}{inr(Math.abs(totalProfit))}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-400">Revenue minus fuel and expenses</p>
          </div>
        </div>
      </div>

      {/* ── Tab icons (TransportBook-style) ── */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex border-b border-slate-100">
          {(["trips", "fuel", "expenses", "documents", "maintenance"] as Tab[]).map((t) => {
            const labels: Record<Tab, string> = { trips: "Trip Book", fuel: "Fuel Book", expenses: "Expense Book", documents: "Documents", maintenance: "Maintenance" };
            const counts: Record<Tab, number> = { trips: trips.length, fuel: fuelEntries.length, expenses: otherExpenses.length, documents: docs.length, maintenance: maintenance.length };
            const isActive = tab === t;
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex flex-1 flex-col items-center gap-2 px-4 py-4 text-xs font-semibold transition ${
                  isActive
                    ? "border-b-2 border-blue-600 text-blue-600"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                }`}
              >
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${isActive ? "bg-blue-50" : "bg-slate-100"}`}>
                  <SvgIcon paths={TAB_ICONS[t]} size={20} className={isActive ? "text-blue-600" : "text-slate-500"} />
                </div>
                <span>{labels[t]}</span>
                {counts[t] > 0 && (
                  <span className={`-mt-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${isActive ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-500"}`}>
                    {counts[t]}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ── Trip Book ── */}
        {tab === "trips" && (
          <>
            {trips.length === 0 ? (
              <EmptyTabState icon={TAB_ICONS.trips} label="No trips for this vehicle" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    <tr>
                      <th className="px-5 py-3 sm:pl-6">Date</th>
                      <th className="px-5 py-3">Trip #</th>
                      <th className="px-5 py-3">Driver</th>
                      <th className="px-5 py-3">Route</th>
                      <th className="px-5 py-3">Distance</th>
                      <th className="px-5 py-3 text-right">Revenue</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 sm:pr-6"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tripPage.slice.map((trip) => {
                      const cfg = statusConfig[trip.status] ?? { label: trip.status, tone: "slate" as const };
                      const revenue = trip.actualRevenue ?? trip.estimatedRevenue;
                      return (
                        <tr key={trip.id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3.5 text-xs text-slate-500 sm:pl-6">{shortDate(trip.startedAt ?? trip.createdAt)}</td>
                          <td className="px-5 py-3.5 font-bold text-slate-900">{trip.tripNumber}</td>
                          <td className="px-5 py-3.5 text-slate-700">{trip.driver.user.name}</td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-1.5 text-sm">
                              <span className="font-semibold text-slate-800">{trip.startLocation}</span>
                              <svg width="18" height="8" viewBox="0 0 28 8" fill="none" className="shrink-0 text-slate-300">
                                <path d="M1 4h24m-4-3 4 3-4 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                              <span className="font-semibold text-slate-800">{trip.endLocation}</span>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-slate-500">{trip.totalDistanceKm ? `${num(trip.totalDistanceKm)} km` : "—"}</td>
                          <td className="px-5 py-3.5 text-right font-semibold text-slate-900">
                            {revenue == null ? "—" : inr(revenue)}
                            {revenue != null && trip.actualRevenue == null && <span className="ml-1 text-[9px] text-slate-400 uppercase">est</span>}
                          </td>
                          <td className="px-5 py-3.5">
                            <Pill tone={cfg.tone}>{cfg.label}</Pill>
                          </td>
                          <td className="px-5 py-3.5 sm:pr-6">
                            <Link href="/dashboard/trips" className="text-xs font-semibold text-blue-600 hover:underline">View →</Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <Paginator page={tripPage.page} totalPages={tripPage.totalPages} total={tripPage.total} pageSize={20} onPage={tripPage.setPage} />
          </>
        )}

        {/* ── Fuel Book ── */}
        {tab === "fuel" && (
          <>
            {fuelEntries.length > 0 && (
              <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 bg-slate-50/60">
                {[
                  { label: "Approved cost", val: inr(approvedFuelCost), cls: "text-orange-700" },
                  { label: "Litres bought", val: `${num(approvedFuelLitres)} L`, cls: "text-slate-900" },
                  { label: "Pending entries", val: String(fuelEntries.filter((f) => f.status === "PENDING").length), cls: "text-amber-700" },
                ].map(({ label, val, cls }) => (
                  <div key={label} className="px-5 py-3 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
                    <p className={`mt-1 text-base font-extrabold ${cls}`}>{val}</p>
                  </div>
                ))}
              </div>
            )}
            {fuelEntries.length === 0 ? (
              <EmptyTabState icon={TAB_ICONS.fuel} label="No fuel entries for this vehicle" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    <tr>
                      <th className="px-5 py-3 sm:pl-6">Date</th>
                      <th className="px-5 py-3">Trip</th>
                      <th className="px-5 py-3 text-right">Odometer</th>
                      <th className="px-5 py-3 text-right">Litres</th>
                      <th className="px-5 py-3 text-right">Price / L</th>
                      <th className="px-5 py-3 text-right">Total</th>
                      <th className="px-5 py-3">Station</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {fuelPage.slice.map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3.5 text-xs text-slate-500 sm:pl-6">
                          {shortDate(f.createdAt)}
                          {f.isFullTank && <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold text-blue-700">FULL TANK</span>}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-slate-800">{f.trip.tripNumber}</td>
                        <td className="px-5 py-3.5 text-right text-slate-600">{num(f.odometer)} km</td>
                        <td className="px-5 py-3.5 text-right text-slate-600">{num(f.volumeLiters)}</td>
                        <td className="px-5 py-3.5 text-right text-slate-600">{inr(f.unitPrice)}</td>
                        <td className="px-5 py-3.5 text-right font-bold text-slate-900">{inr(f.totalCost)}</td>
                        <td className="px-5 py-3.5 text-slate-500">{f.fuelStation ?? "—"}</td>
                        <td className="px-5 py-3.5">
                          <Pill tone={f.status === "APPROVED" ? "green" : f.status === "REJECTED" ? "red" : "amber"}>
                            {f.status.toLowerCase()}
                          </Pill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Paginator page={fuelPage.page} totalPages={fuelPage.totalPages} total={fuelPage.total} pageSize={20} onPage={fuelPage.setPage} />
          </>
        )}

        {/* ── Expense Book ── */}
        {tab === "expenses" && (
          <>
            <p className="border-b border-slate-100 bg-slate-50/60 px-5 py-2.5 text-[11px] text-slate-400">
              Fuel purchases are in the Fuel Book and are not counted here.
            </p>
            {otherExpenses.length > 0 && (
              <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 bg-slate-50/60">
                {[
                  { label: "Total submitted", val: otherExpenses.reduce((s, e) => s + Number(e.amount), 0), cls: "text-slate-900" },
                  { label: "Approved", val: otherExpenses.filter((e) => e.status === "APPROVED").reduce((s, e) => s + Number(e.amount), 0), cls: "text-emerald-700" },
                  { label: "Pending", val: otherExpenses.filter((e) => e.status === "PENDING").reduce((s, e) => s + Number(e.amount), 0), cls: "text-amber-700" },
                ].map(({ label, val, cls }) => (
                  <div key={label} className="px-5 py-3 text-center">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
                    <p className={`mt-1 text-base font-extrabold ${cls}`}>{inr(val)}</p>
                  </div>
                ))}
              </div>
            )}
            {otherExpenses.length === 0 ? (
              <EmptyTabState icon={TAB_ICONS.expenses} label="No expenses recorded for this vehicle" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    <tr>
                      <th className="px-5 py-3 sm:pl-6">Date</th>
                      <th className="px-5 py-3">Category</th>
                      <th className="px-5 py-3">Description</th>
                      <th className="px-5 py-3">Trip</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expPage.slice.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3.5 text-xs text-slate-500 sm:pl-6">{shortDate(exp.createdAt)}</td>
                        <td className="px-5 py-3.5 font-semibold capitalize text-slate-800">{exp.category.replaceAll("_", " ").toLowerCase()}</td>
                        <td className="px-5 py-3.5 text-slate-500">{exp.description ?? "—"}</td>
                        <td className="px-5 py-3.5 text-slate-500">{exp.trip?.tripNumber ?? "—"}</td>
                        <td className="px-5 py-3.5 text-right font-bold text-slate-900">{inr(exp.amount)}</td>
                        <td className="px-5 py-3.5">
                          <Pill tone={exp.status === "APPROVED" ? "green" : exp.status === "REJECTED" ? "red" : "amber"}>
                            {exp.status.toLowerCase()}
                          </Pill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Paginator page={expPage.page} totalPages={expPage.totalPages} total={expPage.total} pageSize={20} onPage={expPage.setPage} />
          </>
        )}

        {/* ── Documents ── */}
        {tab === "documents" && (
          <>
            {docs.length === 0 ? (
              <EmptyTabState icon={TAB_ICONS.documents} label="No documents tracked for this vehicle" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    <tr>
                      <th className="px-5 py-3 sm:pl-6">Document</th>
                      <th className="px-5 py-3">Number</th>
                      <th className="px-5 py-3">Expiry</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {docPage.slice.map((doc) => {
                      const expired = doc.daysToExpiry < 0;
                      const soon = doc.daysToExpiry <= 30;
                      return (
                        <tr key={doc.id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3.5 font-semibold text-slate-900 sm:pl-6">{DOC_TYPES[doc.type] ?? doc.type}</td>
                          <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{doc.documentNumber ?? "—"}</td>
                          <td className="px-5 py-3.5 text-slate-700">{shortDate(doc.expiryDate)}</td>
                          <td className="px-5 py-3.5">
                            <Pill tone={expired ? "red" : soon ? "amber" : "green"}>
                              {expired ? `Expired ${Math.abs(doc.daysToExpiry)}d ago` : soon ? `${doc.daysToExpiry}d left` : "Valid"}
                            </Pill>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <Paginator page={docPage.page} totalPages={docPage.totalPages} total={docPage.total} pageSize={20} onPage={docPage.setPage} />
          </>
        )}

        {/* ── Maintenance ── */}
        {tab === "maintenance" && (
          <>
            {maintenance.length === 0 ? (
              <EmptyTabState icon={TAB_ICONS.maintenance} label="No maintenance records for this vehicle" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    <tr>
                      <th className="px-5 py-3 sm:pl-6">Type</th>
                      <th className="px-5 py-3">Description</th>
                      <th className="px-5 py-3">Scheduled</th>
                      <th className="px-5 py-3">Completed</th>
                      <th className="px-5 py-3 text-right">Cost</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {mPage.slice.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3.5 font-semibold capitalize text-slate-900 sm:pl-6">{m.type.replaceAll("_", " ").toLowerCase()}</td>
                        <td className="px-5 py-3.5 text-slate-500">{m.description ?? "—"}</td>
                        <td className="px-5 py-3.5 text-slate-600">{shortDate(m.scheduledDate)}</td>
                        <td className="px-5 py-3.5 text-slate-600">{shortDate(m.completedDate)}</td>
                        <td className="px-5 py-3.5 text-right font-semibold text-slate-900">{m.cost ? inr(m.cost) : "—"}</td>
                        <td className="px-5 py-3.5">
                          <Pill tone={m.status === "COMPLETED" ? "green" : m.status === "IN_PROGRESS" ? "blue" : "amber"}>
                            {m.status.toLowerCase()}
                          </Pill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Paginator page={mPage.page} totalPages={mPage.totalPages} total={mPage.total} pageSize={20} onPage={mPage.setPage} />
          </>
        )}
      </div>
    </div>
  );
}

function EmptyTabState({ icon, label }: { icon: string[]; label: string }) {
  return (
    <div className="flex flex-col items-center py-16 text-slate-400">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
        <SvgIcon paths={icon} size={26} />
      </div>
      <p className="font-semibold text-slate-600">{label}</p>
    </div>
  );
}
