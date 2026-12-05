"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { AdminUser } from "@/lib/server/auth";
import TripDocuments from "@/components/trip-documents";
import TripSettlement from "@/components/trip-settlement";
import TripClaims from "@/components/trip-claims";
import TripLedger from "@/components/trip-ledger";
import type { LrDetailsApi } from "@/components/lr-form";
import {
  ErrorBanner, Field, Modal, PageHeader, Paginator, Pill, SearchInput, Skeleton, StatTile, SvgIcon,
  inputClass, primaryButton, ghostButton, dangerButton, headerButton, usePagination,
} from "@/components/ui";

// ─── Types ───────────────────────────────────────────────────────────────────

type TripStatus = "CREATED" | "IN_PROGRESS" | "COMPLETED" | "APPROVED" | "CANCELLED";

type TripUpdate = {
  id: string; type: string; description: string;
  latitude: number | null; longitude: number | null;
  hasPhoto: boolean; createdAt: string;
  driver: { name: string };
};

type Driver = {
  id: string; status: string;
  user: { id: string; name: string; phone: string; status: string };
};

type Vehicle = {
  id: string; registrationNumber: string;
  make?: string | null; model?: string | null;
  currentOdometer: number | string; status?: string;
};

type Trip = {
  id: string; tripNumber: string; status: TripStatus;
  startLocation: string; endLocation: string;
  startOdometer: number | string;
  endOdometer?: number | string | null;
  totalDistanceKm?: number | string | null;
  estimatedRevenue?: number | string | null;
  actualRevenue?: number | string | null;
  notes?: string | null; createdAt: string;
  startedAt?: string | null; completedAt?: string | null;
  driver: { id?: string; user: { name: string; phone?: string } };
  vehicle: { id?: string; registrationNumber: string };
  createdBy?: { name: string };
  vendor?: { id: string; name: string; vendorCode: string | null } | null;
  lrNumber?: string | null;
  lrDetails?: LrDetailsApi | null;
  podDocKey?: string | null;
  scheduledDate?: string | null;
  vehicleType?: string | null;
  freightCharges?: number | string | null;
  loadingCharges?: number | string | null;
  unloadingCharges?: number | string | null;
};

type VendorOption = { id: string; name: string; vendorCode: string | null; status: string };

const VEHICLE_TYPES = ["OPEN", "CLOSED", "FLATBED", "TANKER", "REFRIGERATED", "CONTAINER", "TRAILER", "OTHER"];

type TripExpense = { tripId: string; category: string; amount: number | string; status: string };
type TripFuel = { tripId: string; totalCost: number | string; status: string };

type TripForm = {
  driverId: string; vehicleId: string; vendorId: string;
  startLocation: string; endLocation: string;
  scheduledDate: string; vehicleType: string;
  freightCharges: string; loadingCharges: string; unloadingCharges: string;
  notes: string; estimatedRevenue: string;
};

const emptyForm: TripForm = {
  driverId: "", vehicleId: "", vendorId: "", startLocation: "", endLocation: "",
  scheduledDate: "", vehicleType: "", freightCharges: "", loadingCharges: "", unloadingCharges: "",
  notes: "", estimatedRevenue: "",
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

const statusConfig: Record<TripStatus, { label: string; color: string; dot: string; step: number }> = {
  CREATED:     { label: "Scheduled",        color: "text-amber-600",   dot: "bg-amber-400",   step: 0 },
  IN_PROGRESS: { label: "Started",          color: "text-blue-600",    dot: "bg-blue-500",    step: 1 },
  COMPLETED:   { label: "Pending approval", color: "text-orange-600",  dot: "bg-orange-400",  step: 2 },
  APPROVED:    { label: "Approved",         color: "text-emerald-600", dot: "bg-emerald-500", step: 3 },
  CANCELLED:   { label: "Cancelled",        color: "text-red-600",     dot: "bg-red-500",     step: -1 },
};

const STEPS = ["Scheduled", "Started", "Completed", "Settled"];

function fmt(v?: string | null, full = false) {
  if (!v) return "—";
  return new Intl.DateTimeFormat("en-IN", full
    ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "2-digit", month: "short", year: "numeric" }
  ).format(new Date(v));
}

function fmtNum(v?: number | string | null) {
  if (v == null) return "—";
  return Number(v).toLocaleString("en-IN", { maximumFractionDigits: 1 });
}

function inr(v: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v);
}

function duration(trip: Trip) {
  const start = new Date(trip.startedAt ?? trip.createdAt).getTime();
  const end = trip.completedAt ? new Date(trip.completedAt).getTime() : trip.status === "IN_PROGRESS" ? Date.now() : null;
  if (!end || end < start) return null;
  const m = Math.floor((end - start) / 60_000);
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mins = m % 60;
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${mins}m` : `${mins}m`;
}

function errMsg(body: unknown): string {
  if (body && typeof body === "object" && "message" in body) {
    const m = (body as { message: unknown }).message;
    return Array.isArray(m) ? m.join(", ") : String(m);
  }
  return "Something went wrong. Please try again.";
}

async function api(path: string, method = "GET", body?: unknown) {
  const res = await fetch(`/api/backend/${path}`, {
    method, cache: "no-store",
    ...(body !== undefined ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok) throw new Error(errMsg(result));
  return result;
}

function unwrap<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  if (result && typeof result === "object" && "data" in result && Array.isArray((result as { data: unknown }).data))
    return (result as { data: T[] }).data;
  throw new Error("Unexpected response.");
}

// ─── Status progress bar ─────────────────────────────────────────────────────

function TripProgress({ status }: { status: TripStatus }) {
  const currentStep = statusConfig[status].step;
  if (status === "CANCELLED") {
    return (
      <div className="flex items-center gap-2 text-sm text-red-600">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-100">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </span>
        Trip cancelled
      </div>
    );
  }
  return (
    <div className="flex items-center gap-0">
      {STEPS.map((step, i) => {
        const done = i < currentStep;
        const active = i === currentStep;
        return (
          <div key={step} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center">
              <div className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold transition ${
                done
                  ? "border-emerald-500 bg-emerald-500 text-white"
                  : active
                  ? "border-blue-500 bg-blue-50 text-blue-600"
                  : "border-slate-200 bg-white text-slate-400"
              }`}>
                {done
                  ? <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                  : <span>{i + 1}</span>}
              </div>
              <span className={`mt-1.5 text-[10px] font-semibold whitespace-nowrap ${done ? "text-emerald-600" : active ? "text-blue-600" : "text-slate-400"}`}>
                {step}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`h-0.5 flex-1 mx-1 mb-4 ${done ? "bg-emerald-400" : "bg-slate-200"}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function TripsClient({ user }: { user: AdminUser }) {
  const searchParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const autoOpenTripId = searchParams?.get("trip") ?? null;

  const [trips, setTrips] = useState<Trip[]>([]);
  const [ledgerVersion, setLedgerVersion] = useState(0);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [expenseRecords, setExpenseRecords] = useState<TripExpense[]>([]);
  const [fuelRecords, setFuelRecords] = useState<TripFuel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);
  const [tripUpdates, setTripUpdates] = useState<TripUpdate[]>([]);
  const [loadingUpdates, setLoadingUpdates] = useState(false);
  const [form, setForm] = useState<TripForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [completionOdometer, setCompletionOdometer] = useState("");
  const [completionError, setCompletionError] = useState("");
  const [completing, setCompleting] = useState(false);
  const [actualRevenue, setActualRevenue] = useState("");
  const [revenueError, setRevenueError] = useState("");
  const [savingRevenue, setSavingRevenue] = useState(false);

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [tripResult, driverResult, vehicleResult, expenseResult, fuelResult, vendorResult] = await Promise.all([
        api("trips"), api("drivers"), api("vehicles/available"), api("expenses"), api("fuel/entries"),
        api("suppliers").catch(() => []),
      ]);
      setVendors(unwrap<VendorOption>(vendorResult).filter((v) => v.status === "ACTIVE"));
      const loadedTrips = unwrap<Trip>(tripResult);
      setTrips(loadedTrips);
      setDrivers(unwrap<Driver>(driverResult));
      setVehicles(unwrap<Vehicle>(vehicleResult));
      // Auto-open trip from notification link
      if (autoOpenTripId) {
        const target = loadedTrips.find((t) => t.id === autoOpenTripId);
        if (target) setSelectedTrip(target);
      }
      setExpenseRecords(unwrap<TripExpense>(expenseResult));
      setFuelRecords(unwrap<TripFuel>(fuelResult));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load trips.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const activeTripDriverIds = useMemo(
    () => new Set(trips.filter((t) => t.status === "CREATED" || t.status === "IN_PROGRESS").map((t) => t.driver.id).filter(Boolean) as string[]),
    [trips],
  );
  const availableDrivers = useMemo(
    () => drivers.filter((d) => d.status === "ACTIVE" && d.user.status === "ACTIVE" && !activeTripDriverIds.has(d.id)),
    [drivers, activeTripDriverIds],
  );

  const filteredTrips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trips.filter((t) => {
      const ms = filter === "ALL" || t.status === filter;
      const mq = !q || [t.tripNumber, t.driver.user.name, t.driver.user.phone ?? "", t.vehicle.registrationNumber, t.startLocation, t.endLocation].some((v) => v.toLowerCase().includes(q));
      return ms && mq;
    });
  }, [trips, search, filter]);
  const tripPage = usePagination(filteredTrips, 25);

  // Fuel comes from fuel entries; FUEL-category expenses are excluded to avoid counting it twice.
  const approvedExpenseByTrip = useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of expenseRecords) {
      if (e.status !== "APPROVED" || e.category === "FUEL") continue;
      totals.set(e.tripId, (totals.get(e.tripId) ?? 0) + Number(e.amount));
    }
    return totals;
  }, [expenseRecords]);

  const approvedFuelByTrip = useMemo(() => {
    const totals = new Map<string, number>();
    for (const f of fuelRecords) {
      if (f.status !== "APPROVED") continue;
      totals.set(f.tripId, (totals.get(f.tripId) ?? 0) + Number(f.totalCost));
    }
    return totals;
  }, [fuelRecords]);

  const pendingExpenseCountByTrip = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of expenseRecords) {
      if (e.status !== "PENDING") continue;
      counts.set(e.tripId, (counts.get(e.tripId) ?? 0) + 1);
    }
    return counts;
  }, [expenseRecords]);

  async function openTripDetails(trip: Trip) {
    setSelectedTrip(trip);
    setActualRevenue(trip.actualRevenue?.toString() ?? "");
    setRevenueError(""); setCompletionOdometer(""); setCompletionError(""); setTripUpdates([]);
    setLoadingUpdates(true);
    try {
      const result = await api(`trips/${trip.id}/updates`);
      setTripUpdates(unwrap<TripUpdate>(result));
    } catch {
      /* non-fatal */
    } finally {
      setLoadingUpdates(false);
    }
  }

  async function completeTrip() {
    if (!selectedTrip) return;
    const endOdometer = Number(completionOdometer);
    if (!completionOdometer.trim() || !Number.isFinite(endOdometer) || endOdometer < 0) {
      setCompletionError("Enter a valid ending odometer reading."); return;
    }
    if (endOdometer < Number(selectedTrip.startOdometer)) {
      setCompletionError("Ending odometer cannot be less than starting odometer."); return;
    }
    setCompleting(true); setCompletionError("");
    try {
      await api(`trips/${selectedTrip.id}/complete`, "POST", { endOdometer });
      setSelectedTrip(null); await loadData();
    } catch (err) {
      setCompletionError(err instanceof Error ? err.message : "Unable to complete trip.");
    } finally { setCompleting(false); }
  }

  async function approveTrip() {
    if (!selectedTrip) return;
    setCompleting(true);
    try {
      await api(`trips/${selectedTrip.id}/approve`, "PATCH");
      setSelectedTrip((cur) => cur ? { ...cur, status: "APPROVED" } : cur);
      await loadData();
    } catch (err) {
      setCompletionError(err instanceof Error ? err.message : "Unable to approve trip.");
    } finally { setCompleting(false); }
  }

  async function saveActualRevenue() {
    if (!selectedTrip) return;
    const amount = Number(actualRevenue);
    if (!actualRevenue.trim() || !Number.isFinite(amount) || amount < 0) {
      setRevenueError("Enter a valid amount."); return;
    }
    setSavingRevenue(true); setRevenueError("");
    try {
      await api(`trips/${selectedTrip.id}/revenue`, "PATCH", { actualRevenue: amount });
      setSelectedTrip((cur) => cur ? { ...cur, actualRevenue: amount } : cur);
      await loadData();
    } catch (err) {
      setRevenueError(err instanceof Error ? err.message : "Unable to update revenue.");
    } finally { setSavingRevenue(false); }
  }

  async function refreshSelectedTrip() {
    if (!selectedTrip) return;
    const updated = (await api(`trips/${selectedTrip.id}`)) as Trip;
    setSelectedTrip(updated);
    setLedgerVersion((v) => v + 1);
    setTrips((list) => list.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)));
  }

  async function createTrip(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setFormError("");
    if (!form.driverId || !form.vehicleId) { setFormError("Select both a driver and a vehicle."); return; }
    const est = form.estimatedRevenue.trim() ? Number(form.estimatedRevenue) : undefined;
    if (est !== undefined && (!Number.isFinite(est) || est < 0)) { setFormError("Enter a valid estimated revenue."); return; }
    const charge = (raw: string) => (raw.trim() ? Number(raw) : undefined);
    const charges = [charge(form.freightCharges), charge(form.loadingCharges), charge(form.unloadingCharges)];
    if (charges.some((c) => c !== undefined && (!Number.isFinite(c) || c < 0))) { setFormError("Enter valid charge amounts."); return; }
    const [freightCharges, loadingCharges, unloadingCharges] = charges;
    setSaving(true);
    try {
      await api("trips", "POST", {
        driverId: form.driverId, vehicleId: form.vehicleId,
        startLocation: form.startLocation.trim(), endLocation: form.endLocation.trim(),
        ...(form.vendorId ? { vendorId: form.vendorId } : {}),
        ...(form.scheduledDate ? { scheduledDate: form.scheduledDate } : {}),
        ...(form.vehicleType ? { vehicleType: form.vehicleType } : {}),
        ...(freightCharges !== undefined ? { freightCharges } : {}),
        ...(loadingCharges !== undefined ? { loadingCharges } : {}),
        ...(unloadingCharges !== undefined ? { unloadingCharges } : {}),
        ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
        ...(est !== undefined ? { estimatedRevenue: est } : {}),
      });
      setCreateOpen(false); setForm(emptyForm); await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to create trip.");
    } finally { setSaving(false); }
  }

  // Stats
  const created      = trips.filter((t) => t.status === "CREATED").length;
  const inProgress   = trips.filter((t) => t.status === "IN_PROGRESS").length;
  const completed    = trips.filter((t) => t.status === "COMPLETED").length;
  const approved     = trips.filter((t) => t.status === "APPROVED").length;
  const totalRevenue  = trips.reduce((s, t) => s + Number(t.actualRevenue ?? t.estimatedRevenue ?? 0), 0);
  const totalExpenses = Array.from(approvedExpenseByTrip.values()).reduce((a, b) => a + b, 0);
  const totalFuel     = Array.from(approvedFuelByTrip.values()).reduce((a, b) => a + b, 0);
  const totalProfit   = totalRevenue - totalExpenses - totalFuel;

  // Detail
  const selExpense = selectedTrip ? (approvedExpenseByTrip.get(selectedTrip.id) ?? 0) : 0;
  const selFuel    = selectedTrip ? (approvedFuelByTrip.get(selectedTrip.id) ?? 0) : 0;
  const selRevenue = selectedTrip ? (selectedTrip.actualRevenue ?? selectedTrip.estimatedRevenue) : null;
  const selProfit  = selRevenue == null ? null : Number(selRevenue) - selExpense - selFuel;
  const isEstimate = selectedTrip ? selectedTrip.actualRevenue == null && selectedTrip.estimatedRevenue != null : false;

  return (
    <section className="ft-page-enter mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Fleet operations"
        title="Trips"
        description="Create and manage trips, track live status and analyse per-trip P&L."
        icon={<SvgIcon paths={["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"]} size={24} />}
        action={
          <button onClick={() => { setForm(emptyForm); setFormError(""); setCreateOpen(true); }} className={headerButton}>
            + Add Trip
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={loadData} />

      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Total trips" value={trips.length}
          icon={<SvgIcon paths={["M12 2 2 7l10 5 10-5-10-5z", "M2 17l10 5 10-5", "M2 12l10 5 10-5"]} />} />
        <StatTile label="In progress" value={inProgress} tone="blue"
          hint={`${created} scheduled`}
          icon={<SvgIcon paths={["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"]} />} />
        <StatTile label="Pending approval" value={completed} tone={completed > 0 ? "amber" : "green"}
          hint={`${approved} approved`}
          icon={<SvgIcon paths={["M12 9v4", "M12 17h.01", "M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0z"]} />} />
        <StatTile label="Fleet profit" value={inr(totalProfit)} tone={totalProfit >= 0 ? "green" : "red"}
          hint={`Rev ${inr(totalRevenue)} · Fuel ${inr(totalFuel)} · Expenses ${inr(totalExpenses)}`}
          icon={<SvgIcon paths={totalProfit >= 0 ? ["M12 20V4", "m5 11 7-7 7 7"] : ["M12 4v16", "m5 13 7 7 7-7"]} />} />
      </div>

      {/* Trip table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        {/* toolbar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4 sm:p-5">
          <SearchInput value={search} onChange={setSearch} placeholder="Search trip, driver, vehicle or route…" className="flex-1 min-w-48 max-w-sm" />
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          >
            <option value="ALL">All statuses</option>
            <option value="CREATED">Scheduled</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="COMPLETED">Pending approval</option>
            <option value="APPROVED">Approved</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <span className="ml-auto text-xs text-slate-400">{filteredTrips.length} of {trips.length} trips</span>
        </div>

        {loading ? (
          <div className="space-y-px">
            {[1,2,3,4,5].map((i) => <Skeleton key={i} className="h-14 rounded-none" />)}
          </div>
        ) : filteredTrips.length === 0 ? (
          <div className="px-6 py-20 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-300">
              <SvgIcon paths={["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"]} size={28} />
            </div>
            <p className="font-semibold text-slate-700">{trips.length === 0 ? "No trips yet" : "No matching trips"}</p>
            <p className="mt-1 text-sm text-slate-400">{trips.length === 0 ? "Add your first trip to get started." : "Try a different search or status filter."}</p>
            {trips.length === 0 && (
              <button onClick={() => { setForm(emptyForm); setCreateOpen(true); }} className={`${primaryButton} mt-5`}>+ Add first trip</button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                <tr>
                  <th className="px-5 py-3.5 sm:pl-6">Date</th>
                  <th className="px-5 py-3.5">Trip #</th>
                  <th className="px-5 py-3.5">Driver</th>
                  <th className="px-5 py-3.5">Vehicle</th>
                  <th className="px-5 py-3.5">From</th>
                  <th className="px-5 py-3.5">To</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Fuel</th>
                  <th className="px-5 py-3.5 text-right">Revenue</th>
                  <th className="px-5 py-3.5 text-right">Profit</th>
                  <th className="px-5 py-3.5 sm:pr-6"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tripPage.slice.map((trip) => {
                  const cfg = statusConfig[trip.status];
                  const expenseTotal = approvedExpenseByTrip.get(trip.id) ?? 0;
                  const revenue = trip.actualRevenue ?? trip.estimatedRevenue;
                  const fuelTotal = approvedFuelByTrip.get(trip.id) ?? 0;
                  const profit = revenue == null ? null : Number(revenue) - expenseTotal - fuelTotal;
                  const pendingCount = pendingExpenseCountByTrip.get(trip.id) ?? 0;
                  const isLive = trip.status === "IN_PROGRESS";

                  return (
                    <tr
                      key={trip.id}
                      onClick={() => void openTripDetails(trip)}
                      className="cursor-pointer transition hover:bg-blue-50/40 active:bg-blue-50"
                    >
                      {/* Date */}
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500 sm:pl-6">
                        {fmt(trip.startedAt ?? trip.createdAt)}
                      </td>

                      {/* Trip # */}
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <span className="font-bold text-slate-900">{trip.tripNumber}</span>
                        {pendingCount > 0 && (
                          <span className="ml-1.5 inline-block rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">{pendingCount} pending</span>
                        )}
                      </td>

                      {/* Driver */}
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-800">{trip.driver.user.name}</p>
                        {trip.driver.user.phone && <p className="text-[11px] text-slate-400">{trip.driver.user.phone}</p>}
                      </td>

                      {/* Vehicle */}
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-bold text-slate-700">
                          {trip.vehicle.registrationNumber}
                        </span>
                      </td>

                      {/* From */}
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-800">{trip.startLocation}</p>
                      </td>

                      {/* To */}
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-800">{trip.endLocation}</p>
                        {trip.totalDistanceKm != null && (
                          <p className="mt-0.5 text-[11px] text-slate-400">{fmtNum(trip.totalDistanceKm)} km</p>
                        )}
                      </td>

                      {/* Status */}
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className={`h-2 w-2 rounded-full ${cfg.dot} ${isLive ? "animate-pulse" : ""}`} />
                          <span className={`text-xs font-bold ${cfg.color}`}>{cfg.label}</span>
                        </div>
                      </td>

                      {/* Fuel */}
                      <td className="whitespace-nowrap px-5 py-3.5 text-right text-sm font-semibold text-orange-700">
                        {fuelTotal > 0 ? inr(fuelTotal) : <span className="text-slate-300">—</span>}
                      </td>

                      {/* Revenue */}
                      <td className="whitespace-nowrap px-5 py-3.5 text-right text-sm font-semibold text-slate-700">
                        {revenue == null ? (
                          <span className="text-slate-300">—</span>
                        ) : (
                          <>
                            {inr(Number(revenue))}
                            {trip.actualRevenue == null && <span className="ml-1 text-[9px] text-slate-400 uppercase font-bold">est</span>}
                          </>
                        )}
                      </td>

                      {/* Profit */}
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        {profit == null ? (
                          <span className="text-sm text-slate-300">—</span>
                        ) : (
                          <span className={`text-sm font-extrabold ${profit >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                            {profit >= 0 ? "+" : ""}{inr(profit)}
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="whitespace-nowrap px-5 py-3.5 text-right sm:pr-6">
                        <span className="text-xs font-semibold text-blue-600">View →</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && filteredTrips.length > 0 && (
          <Paginator page={tripPage.page} totalPages={tripPage.totalPages} total={tripPage.total} pageSize={25} onPage={tripPage.setPage} />
        )}
      </div>

      {/* ── Create trip modal ── */}
      {createOpen && (
        <Modal
          title="Add Trip"
          subtitle="Assign an active driver and an available vehicle."
          onClose={() => setCreateOpen(false)}
          wide
          icon={<SvgIcon paths={["M12 5v14", "M5 12h14"]} size={18} />}
          footer={
            <>
              <button type="button" onClick={() => setCreateOpen(false)} className={ghostButton}>Cancel</button>
              <button type="submit" form="create-trip-form" disabled={saving || availableDrivers.length === 0 || vehicles.length === 0} className={primaryButton}>
                {saving ? "Creating…" : "Add Trip"}
              </button>
            </>
          }
        >
          <form id="create-trip-form" onSubmit={createTrip} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Driver *">
                <select required value={form.driverId} onChange={(e) => setForm((f) => ({ ...f, driverId: e.target.value }))} className={inputClass}>
                  <option value="">Select active driver</option>
                  {availableDrivers.map((d) => (
                    <option key={d.id} value={d.id}>{d.user.name} — {d.user.phone}</option>
                  ))}
                </select>
              </Field>
              <Field label="Vehicle *">
                <select required value={form.vehicleId} onChange={(e) => setForm((f) => ({ ...f, vehicleId: e.target.value }))} className={inputClass}>
                  <option value="">Select available vehicle</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.registrationNumber}{v.make || v.model ? ` — ${[v.make, v.model].filter(Boolean).join(" ")}` : ""}</option>
                  ))}
                </select>
              </Field>
              <Field label="Start location *">
                <input required maxLength={200} value={form.startLocation} onChange={(e) => setForm((f) => ({ ...f, startLocation: e.target.value }))} className={inputClass} placeholder="e.g. Bengaluru" />
              </Field>
              <Field label="Destination *">
                <input required maxLength={200} value={form.endLocation} onChange={(e) => setForm((f) => ({ ...f, endLocation: e.target.value }))} className={inputClass} placeholder="e.g. Chennai" />
              </Field>
              <Field label="Vendor (optional)">
                <select value={form.vendorId} onChange={(e) => setForm((f) => ({ ...f, vendorId: e.target.value }))} className={inputClass}>
                  <option value="">Own fleet / none</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}{v.vendorCode ? ` (${v.vendorCode})` : ""}</option>
                  ))}
                </select>
              </Field>
              <Field label="Scheduled date">
                <input type="date" value={form.scheduledDate} onChange={(e) => setForm((f) => ({ ...f, scheduledDate: e.target.value }))} className={inputClass} />
              </Field>
              <Field label="Vehicle type">
                <select value={form.vehicleType} onChange={(e) => setForm((f) => ({ ...f, vehicleType: e.target.value }))} className={inputClass}>
                  <option value="">Select…</option>
                  {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t.charAt(0) + t.slice(1).toLowerCase()}</option>)}
                </select>
              </Field>
              <Field label="Freight charges (₹)">
                <input type="number" min="0" step="0.01" value={form.freightCharges} onChange={(e) => setForm((f) => ({ ...f, freightCharges: e.target.value }))} className={inputClass} />
              </Field>
              <Field label="Loading charges (₹)">
                <input type="number" min="0" step="0.01" value={form.loadingCharges} onChange={(e) => setForm((f) => ({ ...f, loadingCharges: e.target.value }))} className={inputClass} />
              </Field>
              <Field label="Unloading charges (₹)">
                <input type="number" min="0" step="0.01" value={form.unloadingCharges} onChange={(e) => setForm((f) => ({ ...f, unloadingCharges: e.target.value }))} className={inputClass} />
              </Field>
              <Field label="Freight amount (₹)" className="sm:col-span-2">
                <input type="number" min="0" step="0.01" value={form.estimatedRevenue} onChange={(e) => setForm((f) => ({ ...f, estimatedRevenue: e.target.value }))} className={inputClass} placeholder="Estimated freight revenue" />
              </Field>
              <Field label="Notes" className="sm:col-span-2">
                <textarea maxLength={2000} rows={2} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} className={inputClass} placeholder="Optional instructions" />
              </Field>
            </div>
            {availableDrivers.length === 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">No eligible drivers available.</div>
            )}
            {vehicles.length === 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">No available vehicles.</div>
            )}
            {formError && <p className="text-sm text-red-600">{formError}</p>}
          </form>
        </Modal>
      )}

      {/* ── Trip detail modal ── */}
      {selectedTrip && (
        <Modal
          title={`Trip Details — ${selectedTrip.tripNumber}`}
          subtitle={`${selectedTrip.startLocation} → ${selectedTrip.endLocation}`}
          onClose={() => setSelectedTrip(null)}
          wide
          icon={<SvgIcon paths={["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"]} size={18} />}
          footer={
            <div className="flex items-center gap-3">
              {selectedTrip.status === "COMPLETED" && (
                <button
                  onClick={approveTrip}
                  disabled={completing}
                  className={primaryButton}
                >
                  {completing ? "Approving…" : "✓ Approve trip"}
                </button>
              )}
              <button onClick={() => setSelectedTrip(null)} className={ghostButton}>Close</button>
            </div>
          }
        >
          {/* Two-column layout: left = trip info, right = P&L */}
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start">

            {/* ── Left: trip info ── */}
            <div className="flex-1 space-y-5 min-w-0">

              {/* Route + key facts */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-5">
                <div className="mb-4">
                  <TripProgress status={selectedTrip.status} />
                </div>

                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">From</p>
                    <p className="mt-1 text-base font-bold text-slate-900">{selectedTrip.startLocation}</p>
                    <p className="mt-0.5 text-xs text-slate-400">{fmt(selectedTrip.startedAt)}</p>
                  </div>
                  <svg width="40" height="16" viewBox="0 0 50 16" fill="none" aria-hidden="true" className="text-slate-300 mx-2">
                    <path d="M1 8h45m-7-6 7 6-7 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 3" />
                  </svg>
                  <div className="text-right">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">To</p>
                    <p className="mt-1 text-base font-bold text-slate-900">{selectedTrip.endLocation}</p>
                    <p className="mt-0.5 text-xs text-slate-400">{fmt(selectedTrip.completedAt)}</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-200 pt-4 text-center">
                  {[
                    ["Start KM", `${fmtNum(selectedTrip.startOdometer)} km`],
                    ["End KM", selectedTrip.endOdometer == null ? "—" : `${fmtNum(selectedTrip.endOdometer)} km`],
                    ["Distance", selectedTrip.totalDistanceKm == null ? "—" : `${fmtNum(selectedTrip.totalDistanceKm)} km`],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
                      <p className="mt-1 text-sm font-bold text-slate-700">{value}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Driver + Vehicle */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-100 p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                      <SvgIcon paths={["M20 21a8 8 0 0 0-16 0", "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8"]} size={18} />
                    </div>
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Driver</p>
                      <p className="font-bold text-slate-900">{selectedTrip.driver.user.name}</p>
                      <p className="text-xs text-slate-400">{selectedTrip.driver.user.phone ?? "—"}</p>
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-100 p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                      <SvgIcon paths={["M3 7h12l3 4v7H3z", "M15 7v4h3", "M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z", "M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"]} size={18} />
                    </div>
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Vehicle</p>
                      <p className="font-bold text-slate-900">{selectedTrip.vehicle.registrationNumber}</p>
                      {duration(selectedTrip) && <p className="text-xs text-slate-400">Duration: {duration(selectedTrip)}</p>}
                    </div>
                  </div>
                </div>
              </div>

              {/* Complete trip action */}
              {selectedTrip.status === "IN_PROGRESS" && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
                  <p className="font-bold text-blue-900">Complete this trip</p>
                  <p className="mt-0.5 text-xs text-blue-700">Enter the final odometer reading to mark trip as completed.</p>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="number" min={Number(selectedTrip.startOdometer) || 0} step="0.01"
                      value={completionOdometer}
                      onChange={(e) => { setCompletionOdometer(e.target.value); setCompletionError(""); }}
                      className={inputClass + " flex-1"}
                      placeholder="Ending odometer (km)"
                      disabled={completing}
                    />
                    <button type="button" onClick={() => void completeTrip()} disabled={completing || !completionOdometer.trim()} className={primaryButton}>
                      {completing ? "Saving…" : "Complete Trip"}
                    </button>
                  </div>
                  {completionError && <p className="mt-2 text-sm text-red-700">{completionError}</p>}
                </div>
              )}

              {selectedTrip.notes && (
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400 mb-2">Notes</p>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap">{selectedTrip.notes}</p>
                </div>
              )}

              {/* Documents: LR and POD */}
              <div className="rounded-2xl border border-slate-100 p-5">
                <p className="mb-4 text-xs font-bold uppercase tracking-widest text-slate-400">Documents</p>
                <TripDocuments
                  key={selectedTrip.id}
                  basePath="trips"
                  trip={selectedTrip}
                  printHref={`/dashboard/trips/${selectedTrip.id}/lr`}
                  onSaved={refreshSelectedTrip}
                  confirmable
                />
              </div>

              {selectedTrip.vendor && (
                <div className="space-y-6 rounded-2xl border border-slate-100 p-5">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Vendor settlement · {selectedTrip.vendor.name}</p>
                  </div>
                  <TripSettlement
                    basePath="trips"
                    tripId={selectedTrip.id}
                    vendorId={selectedTrip.vendor.id}
                    canRecordPayment
                    canAddCharges
                    onChanged={refreshSelectedTrip}
                  />
                  <div className="border-t border-slate-100 pt-5">
                    <TripClaims
                      basePath="trips"
                      tripId={selectedTrip.id}
                      tripClosed={selectedTrip.status === "APPROVED" || selectedTrip.status === "CANCELLED"}
                      canRaise={false}
                      canReview
                      onChanged={refreshSelectedTrip}
                    />
                  </div>
                  <div className="border-t border-slate-100 pt-5">
                    <p className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">Financial ledger</p>
                    <TripLedger key={ledgerVersion} basePath="trips" tripId={selectedTrip.id} />
                  </div>
                </div>
              )}

              {/* Timeline */}
              {!loadingUpdates && tripUpdates.length > 0 && (
                <div>
                  <p className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">Driver updates</p>
                  <ol className="relative border-l-2 border-slate-100 pl-5 space-y-3">
                    {tripUpdates.map((u) => (
                      <li key={u.id} className="pb-3 last:pb-0">
                        <div className="absolute -left-[5px] mt-1 h-2.5 w-2.5 rounded-full border-2 border-blue-400 bg-white" />
                        <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-slate-800">{u.type.replaceAll("_", " ")}</p>
                            <time className="text-[10px] text-slate-400 shrink-0">{fmt(u.createdAt, true)}</time>
                          </div>
                          <p className="mt-1 text-sm text-slate-600">{u.description}</p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {u.driver.name}
                            {u.latitude != null && u.longitude != null ? ` · ${u.latitude.toFixed(4)}, ${u.longitude.toFixed(4)}` : ""}
                            {u.hasPhoto ? " · Photo attached" : ""}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>

            {/* ── Right: Trip P&L sidebar ── */}
            <div className="w-full lg:w-64 shrink-0 space-y-3">
              {/* Profit panel — mirrors TransportBook */}
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
                  <p className="text-sm font-bold text-slate-900">Trip Profit</p>
                </div>

                <div className="px-4 py-4 space-y-3">
                  {/* Revenue */}
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-700">(+) Revenue</span>
                      <span className="text-sm font-bold text-emerald-700">
                        {selRevenue == null ? "—" : inr(Number(selRevenue))}
                      </span>
                    </div>
                    {isEstimate && (
                      <p className="mt-0.5 text-[10px] text-slate-400">Based on estimate</p>
                    )}
                    <div className="mt-1.5 ml-3 space-y-1 border-l border-slate-100 pl-3">
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>Freight</span>
                        <span>{selectedTrip.estimatedRevenue == null ? "—" : inr(Number(selectedTrip.estimatedRevenue))}</span>
                      </div>
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>Actual collected</span>
                        <span>{selectedTrip.actualRevenue == null ? "Not set" : inr(Number(selectedTrip.actualRevenue))}</span>
                      </div>
                    </div>
                  </div>

                  {/* Fuel */}
                  <div className="border-t border-slate-100 pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-orange-600">(-) Fuel</span>
                      <span className="text-sm font-bold text-orange-600">{inr(selFuel)}</span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-400">Approved fuel entries</p>
                  </div>

                  {/* Expenses */}
                  <div className="border-t border-slate-100 pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-red-600">(-) Expense</span>
                      <span className="text-sm font-bold text-red-600">{inr(selExpense)}</span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-400">Approved expenses, excluding fuel</p>
                  </div>

                  {/* Profit */}
                  <div className={`rounded-xl px-4 py-3 border ${
                    selProfit == null ? "border-slate-100 bg-slate-50"
                    : selProfit >= 0 ? "border-emerald-100 bg-emerald-50"
                    : "border-red-100 bg-red-50"
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-700">Profit</span>
                      <span className={`text-lg font-extrabold ${
                        selProfit == null ? "text-slate-400"
                        : selProfit >= 0 ? "text-emerald-700"
                        : "text-red-700"
                      }`}>
                        {selProfit == null ? "—" : (selProfit >= 0 ? "+" : "") + inr(selProfit)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Record actual revenue */}
              {(selectedTrip.status === "COMPLETED" || selectedTrip.status === "IN_PROGRESS") && (
                <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                  <p className="text-xs font-bold text-slate-700">Record Actual Revenue</p>
                  <input
                    type="number" min="0" step="0.01"
                    value={actualRevenue}
                    onChange={(e) => { setActualRevenue(e.target.value); setRevenueError(""); }}
                    className={inputClass}
                    placeholder="₹ Actual freight amount"
                    disabled={savingRevenue}
                  />
                  {revenueError && <p className="text-xs text-red-600">{revenueError}</p>}
                  <button
                    type="button"
                    onClick={() => void saveActualRevenue()}
                    disabled={savingRevenue || !actualRevenue.trim()}
                    className={`${primaryButton} w-full justify-center`}
                  >
                    {savingRevenue ? "Saving…" : "Save Revenue"}
                  </button>
                </div>
              )}

              {/* Quick facts */}
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 border-b border-slate-100 px-4 py-2.5">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Trip info</p>
                </div>
                <div className="divide-y divide-slate-100">
                  {[
                    ["Trip #", selectedTrip.tripNumber],
                    ["Created by", selectedTrip.createdBy?.name ?? "—"],
                    ["Created", fmt(selectedTrip.createdAt)],
                    ["Started", fmt(selectedTrip.startedAt)],
                    ["Completed", fmt(selectedTrip.completedAt)],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between px-4 py-2.5 text-xs">
                      <span className="text-slate-500">{label}</span>
                      <span className="font-semibold text-slate-800 text-right">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
