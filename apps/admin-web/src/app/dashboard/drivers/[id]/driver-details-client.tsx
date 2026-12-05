"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Document = {
  id: string;
  type: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  expiresAt: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
};

type ChangeRequest = {
  id: string;
  requestedChanges: Record<string, string>;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewNote: string | null;
  createdAt: string;
  reviewedBy?: { name: string };
};

type Driver = {
  id: string;
  employeeCode: string;
  licenseNumber: string;
  licenseExpiry: string;
  emergencyContact: string | null;
  address: string | null;
  status: string;
  user: { name: string; phone: string };
};

type Amount = number | string;

type Overview = {
  driver: Driver & {
    assignedVehicles: {
      id: string;
      registrationNumber: string;
      make: string;
      model: string;
      status: string;
      currentOdometer: Amount;
    }[];
  };
  summary: {
    tripCount: number;
    completedTripCount: number;
    completedDistanceKm: Amount;
    attendance: { status: string; _count: { _all: number } }[];
    payrollEntryCount: number;
    payrollNetAmount: Amount;
    recordedPaymentCount: number;
    recordedPaymentAmount: Amount;
    totalAdvanceRepayments: Amount;
    fuel: {
      approvedPurchaseCost: Amount;
      approvedLitres: Amount;
      countsByStatus: { status: string; _count: { _all: number } }[];
    };
    fuelEfficiencyKmPerLiter: Amount | null;
    latestFuelTrip: {
      tripNumber: string;
      distanceKm: Amount;
      fuelLitres: Amount;
      kmPerLiter: Amount | null;
    } | null;
    expenses: {
      approvedAmount: Amount;
      countsByStatus: {
        status: string;
        _count: { _all: number };
        _sum: { amount: Amount | null };
      }[];
    };
  };
  trips: {
    id: string;
    tripNumber: string;
    startLocation: string;
    endLocation: string;
    status: string;
    totalDistanceKm: Amount | null;
    createdAt: string;
    startedAt: string | null;
    completedAt: string | null;
    vehicle: { registrationNumber: string; make: string; model: string };
  }[];
  attendance: {
    id: string;
    attendanceDate: string;
    status: string;
    checkInAt: string | null;
    checkOutAt: string | null;
    note: string | null;
  }[];
  leaveRequests: {
    id: string;
    startDate: string;
    endDate: string;
    reason: string;
    status: string;
    reviewReason: string | null;
    createdAt: string;
  }[];
  compensations: {
    id: string;
    basis: string;
    dailyWageMethod: string | null;
    amount: Amount;
    currency: string;
    effectiveFrom: string;
  }[];
  payrollEntries: {
    id: string;
    baseAmount: Amount;
    incentiveAmount: Amount;
    bonusAmount: Amount;
    allowanceAmount: Amount;
    deductionAmount: Amount;
    advanceRepaymentAmount: Amount;
    grossAmount: Amount;
    netAmount: Amount;
    payrollPeriod: { year: number; month: number; status: string };
    compensation: { basis: string; amount: Amount; currency: string } | null;
    payments: {
      id: string;
      amount: Amount;
      method: string;
      reference: string | null;
      paidAt: string;
    }[];
  }[];
  advances: {
    id: string;
    amount: Amount;
    currency: string;
    reference: string;
    reason: string;
    grantedAt: string;
    repayments: { id: string; amount: Amount; createdAt: string }[];
  }[];
  fuelEntries: {
    id: string;
    volumeLiters: Amount;
    unitPrice: Amount;
    totalCost: Amount;
    fuelStation: string | null;
    odometer: Amount;
    isFullTank: boolean;
    status: string;
    createdAt: string;
    trip: { tripNumber: string };
    vehicle: { registrationNumber: string };
  }[];
  expenses: {
    id: string;
    category: string;
    amount: Amount;
    currency: string;
    description: string | null;
    status: string;
    createdAt: string;
    trip: { tripNumber: string; startLocation: string; endLocation: string };
  }[];
};

function money(value: Amount | null | undefined, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0));
}

function date(value: string | null | undefined) {
  return value ? new Date(value).toLocaleDateString("en-IN") : "—";
}

function dateTime(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString("en-IN") : "—";
}

function amountNumber(value: Amount | null | undefined) {
  return Number(value ?? 0);
}

function statusCounts(rows: { status: string; _count: { _all: number } }[]) {
  return (
    rows
      .map((row) => `${row.status.replaceAll("_", " ")}: ${row._count._all}`)
      .join(" · ") || "No records"
  );
}

async function apiRequest(path: string, method = "GET", body?: unknown) {
  const response = await fetch(`/api/backend/${path}`, {
    method,
    cache: "no-store",
    ...(body !== undefined
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      result && typeof result.message === "string"
        ? result.message
        : "Request failed. Please try again.";
    throw new Error(message);
  }
  return result;
}

function statusClass(status: string) {
  if (status === "APPROVED") return "bg-emerald-50 text-emerald-700";
  if (status === "REJECTED") return "bg-red-50 text-red-700";
  return "bg-amber-50 text-amber-700";
}


function getLatestTrip(trips: Overview["trips"]) {
  return [...trips].sort((a, b) => {
    const aTime = new Date(a.startedAt || a.createdAt).getTime();
    const bTime = new Date(b.startedAt || b.createdAt).getTime();
    return bTime - aTime;
  })[0];
}

function tripDuration(start: string | null, end: string | null) {
  if (!start || !end) return null;
  const minutes = Math.max(0, Math.round(
    (new Date(end).getTime() - new Date(start).getTime()) / 60000
  ));
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours > 0 ? `${hours}h ${remaining}m` : `${remaining}m`;
}

export default function DriverDetailsClient() {
  const { id } = useParams<{ id: string }>();
  const [driver, setDriver] = useState<Driver | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [requests, setRequests] = useState<ChangeRequest[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [overviewData, documentRows, requestRows] = await Promise.all([
        apiRequest(`drivers/${id}/overview`),
        apiRequest(`drivers/${id}/documents`),
        apiRequest(`drivers/${id}/profile-change-requests`),
      ]);
      const data = overviewData as Overview;
      setOverview(data);
      setDriver(data.driver);
      setDocuments(documentRows);
      setRequests(requestRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load driver.");
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void load();
    });

    return () => {
      cancelled = true;
    };
  }, [load]);

  async function reviewDocument(
    documentId: string,
    status: "APPROVED" | "REJECTED",
  ) {
    const rejectionReason =
      status === "REJECTED"
        ? window.prompt("Reason for rejecting this document?")?.trim()
        : undefined;
    if (status === "REJECTED" && !rejectionReason) return;

    setBusy(documentId);
    try {
      await apiRequest(`drivers/documents/${documentId}/review`, "PATCH", {
        status,
        ...(rejectionReason ? { rejectionReason } : {}),
      });
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to review document.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function reviewChangeRequest(
    requestId: string,
    status: "APPROVED" | "REJECTED",
  ) {
    const reviewNote =
      status === "REJECTED"
        ? window.prompt("Reason for rejecting this change request?")?.trim()
        : undefined;
    if (status === "REJECTED" && !reviewNote) return;

    setBusy(requestId);
    try {
      await apiRequest(
        `drivers/${id}/profile-change-requests/${requestId}/review`,
        "PATCH",
        { status, ...(reviewNote ? { reviewNote } : {}) },
      );
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to review request.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function openDocument(documentId: string) {
    try {
      const { downloadUrl } = await apiRequest(
        `drivers/documents/${documentId}/download-url`,
      );
      window.open(downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open document.");
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/dashboard/drivers"
          className="text-sm font-medium text-blue-600 hover:underline"
        >
          ← Back to drivers
        </Link>
        {error && (
          <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}
        {!driver ? (
          <p className="mt-8 text-sm text-slate-500">
            {error ? "Driver details unavailable." : "Loading driver..."}
          </p>
        ) : (
          <>
            <header className="mt-5 overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-[0_8px_35px_rgba(15,23,42,0.06)]">
              <div className="relative overflow-hidden bg-[#101c2f] px-6 py-7 text-white sm:px-8">
                <div className="pointer-events-none absolute -right-12 -top-28 h-72 w-72 rounded-full border border-white/10" />
                <div className="pointer-events-none absolute -right-2 -top-16 h-52 w-52 rounded-full border border-white/10" />
                <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-xl font-bold text-white shadow-inner">
                      {driver.user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "DR"}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{driver.user.name}</h1>
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                          driver.status === "ACTIVE"
                            ? "bg-emerald-400/15 text-emerald-300"
                            : driver.status === "INACTIVE"
                              ? "bg-slate-400/15 text-slate-300"
                              : "bg-red-400/15 text-red-300"
                        }`}>{driver.status}</span>
                      </div>
                      <p className="mt-2 text-sm text-slate-300">{driver.employeeCode} <span className="mx-1.5 text-slate-500">·</span> {driver.user.phone}</p>
                      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-300">
                        <span className="inline-flex items-center gap-2">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4 text-blue-300"><path d="M3 7h11v11H3zM14 11h4l3 3v4h-7zM7.5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17.5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4"/></svg>
                          {overview?.driver.assignedVehicles[0]?.registrationNumber || "No vehicle assigned"}
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4 text-blue-300"><path d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2z"/></svg>
                          Licence expires {date(driver.licenseExpiry)}
                        </span>
                      </div>
                    </div>
                  </div>
                  {overview?.driver.assignedVehicles[0] && (
                    <div className="relative min-w-0 rounded-2xl border border-white/10 bg-white/[0.07] p-4 lg:min-w-[250px]">
                      <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">Primary assigned vehicle</p>
                      <p className="mt-2 text-lg font-bold tracking-wide">{overview.driver.assignedVehicles[0].registrationNumber}</p>
                      <p className="mt-1 text-xs text-slate-300">{overview.driver.assignedVehicles[0].make} {overview.driver.assignedVehicles[0].model}</p>
                      <p className="mt-3 text-xs text-slate-400">Odometer <span className="font-semibold text-white">{amountNumber(overview.driver.assignedVehicles[0].currentOdometer).toLocaleString("en-IN")} km</span></p>
                    </div>
                  )}
                </div>
              </div>
              <div className="grid gap-4 px-6 py-5 text-sm sm:grid-cols-2 lg:grid-cols-4 sm:px-8">
                <div>
                  <p className="text-xs font-medium text-slate-400">Driving licence</p>
                  <p className="mt-1 font-semibold text-slate-800">{driver.licenseNumber}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-400">Emergency contact</p>
                  <p className="mt-1 font-semibold text-slate-800">{driver.emergencyContact || "Not provided"}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs font-medium text-slate-400">Address</p>
                  <p className="mt-1 font-semibold text-slate-800">{driver.address || "Not provided"}</p>
                </div>
              </div>
            </header>

            {overview && (
              <>
                <section className="mt-7">
                  <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600">Driver analytics</p>
                      <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">Overall performance</h2>
                      <p className="mt-1 text-sm text-slate-500">A summary of this driver&apos;s recorded operational history.</p>
                    </div>
                    <span className="text-xs text-slate-400">All-time recorded data</span>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                    {[
                      { label: "Total trips", value: overview.summary.tripCount.toLocaleString("en-IN"), note: "Trips recorded", icon: "route", tone: "blue" },
                      { label: "Completed trips", value: overview.summary.completedTripCount.toLocaleString("en-IN"), note: `${overview.summary.tripCount ? Math.round((overview.summary.completedTripCount / overview.summary.tripCount) * 100) : 0}% completion rate`, icon: "check", tone: "emerald" },
                      { label: "Distance covered", value: `${amountNumber(overview.summary.completedDistanceKm).toLocaleString("en-IN")} km`, note: "From completed trips", icon: "gauge", tone: "violet" },
                      { label: "Attendance records", value: overview.attendance.length.toLocaleString("en-IN"), note: statusCounts(overview.summary.attendance), icon: "calendar", tone: "amber" },
                      { label: "Recorded payments", value: money(overview.summary.recordedPaymentAmount), note: `${overview.summary.recordedPaymentCount} payment records`, icon: "wallet", tone: "cyan" },
                    ].map((item) => {
                      const tones: Record<string, string> = {
                        blue: "bg-blue-50 text-blue-600",
                        emerald: "bg-emerald-50 text-emerald-600",
                        violet: "bg-violet-50 text-violet-600",
                        amber: "bg-amber-50 text-amber-600",
                        cyan: "bg-cyan-50 text-cyan-700",
                      };
                      const icons: Record<string, string> = {
                        route: "M4 6h5l3 6h8M17 9l3 3-3 3M4 18h5l2-4",
                        check: "M20 6 9 17l-5-5",
                        gauge: "M12 14l4-4M20.5 15a9 9 0 1 0-17 0",
                        calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2z",
                        wallet: "M3 6h18v14H3zM3 6l2-3h14l2 3M16 13h5",
                      };
                      return (
                        <article key={item.label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.025)] transition hover:-translate-y-0.5 hover:shadow-md">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-500">{item.label}</p>
                            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tones[item.tone]}`}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d={icons[item.icon]} /></svg>
                            </span>
                          </div>
                          <p className="mt-4 text-2xl font-bold tracking-tight text-slate-900">{item.value}</p>
                          <p className="mt-2 line-clamp-2 text-[11px] text-slate-400">{item.note}</p>
                        </article>
                      );
                    })}
                  </div>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <article className="relative overflow-hidden rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-white p-5 shadow-sm">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">All-trip fuel efficiency</p>
                          <p className="mt-2 text-3xl font-extrabold tracking-tight text-emerald-800">
                            {overview.summary.fuelEfficiencyKmPerLiter == null
                              ? "—"
                              : `${amountNumber(overview.summary.fuelEfficiencyKmPerLiter).toFixed(2)} km/L`}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">Completed trips with approved fuel records</p>
                        </div>
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
                            <path d="M3 20h18M5 17l4-5 3 2 6-8" />
                            <path d="M15 6h3v3" />
                          </svg>
                        </span>
                      </div>
                    </article>
                    <article className="relative overflow-hidden rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 via-white to-white p-5 shadow-sm">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold uppercase tracking-wider text-blue-700">Latest trip efficiency</p>
                          <p className="mt-2 text-3xl font-extrabold tracking-tight text-blue-800">
                            {overview.summary.latestFuelTrip?.kmPerLiter == null
                              ? "—"
                              : `${amountNumber(overview.summary.latestFuelTrip.kmPerLiter).toFixed(2)} km/L`}
                          </p>
                          <p className="mt-1 truncate text-xs text-slate-500">
                            {overview.summary.latestFuelTrip
                              ? `${overview.summary.latestFuelTrip.tripNumber} · ${amountNumber(overview.summary.latestFuelTrip.distanceKm).toLocaleString("en-IN")} km · ${amountNumber(overview.summary.latestFuelTrip.fuelLitres).toLocaleString("en-IN")} L`
                              : "No completed trip with approved fuel"}
                          </p>
                        </div>
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M12 7v5l3 2" />
                          </svg>
                        </span>
                      </div>
                    </article>
                  </div>
                  <div className="mt-4 grid gap-4 lg:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-slate-500">Trip completion</p>
                          <p className="mt-1 text-sm text-slate-400">Completed trips compared with all recorded trips</p>
                        </div>
                        <p className="text-2xl font-bold text-slate-900">{overview.summary.tripCount ? Math.round((overview.summary.completedTripCount / overview.summary.tripCount) * 100) : 0}%</p>
                      </div>
                      <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${overview.summary.tripCount ? Math.min(100, (overview.summary.completedTripCount / overview.summary.tripCount) * 100) : 0}%` }} />
                      </div>
                      <div className="mt-3 flex justify-between text-xs text-slate-400">
                        <span>{overview.summary.completedTripCount} completed</span>
                        <span>{Math.max(0, overview.summary.tripCount - overview.summary.completedTripCount)} other / in progress</span>
                      </div>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-semibold text-slate-500">Financial and fuel summary</p>
                      <div className="mt-4 grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-[11px] text-slate-400">Payroll net</p>
                          <p className="mt-1 text-lg font-bold text-slate-900">{money(overview.summary.payrollNetAmount)}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-400">Approved expenses</p>
                          <p className="mt-1 text-lg font-bold text-slate-900">{money(overview.summary.expenses.approvedAmount)}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-400">Approved fuel purchases</p>
                          <p className="mt-1 text-lg font-bold text-slate-900">{money(overview.summary.fuel.approvedPurchaseCost)}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-400">Approved fuel volume</p>
                          <p className="mt-1 text-lg font-bold text-slate-900">{amountNumber(overview.summary.fuel.approvedLitres).toLocaleString("en-IN")} L</p>
                        </div>
                      </div>
                      <p className="mt-3 text-[10px] leading-5 text-slate-400">Fuel figures represent approved purchases, not measured fuel consumption. Payroll net and recorded payments are separate figures.</p>
                    </div>
                  </div>
                </section>

                <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
                  <h2 className="text-lg font-bold text-slate-900">
                    Assigned vehicles
                  </h2>
                  {overview.driver.assignedVehicles.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">
                      No vehicles currently assigned.
                    </p>
                  ) : (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {overview.driver.assignedVehicles.map((vehicle) => (
                        <article
                          key={vehicle.id}
                          className="rounded-xl border border-slate-200 p-4"
                        >
                          <p className="font-semibold text-slate-900">
                            {vehicle.registrationNumber}
                          </p>
                          <p className="mt-1 text-sm text-slate-600">
                            {vehicle.make} {vehicle.model}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {vehicle.status} · Odometer{" "}
                            {amountNumber(
                              vehicle.currentOdometer,
                            ).toLocaleString("en-IN")}{" "}
                            km
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                <section className="mt-7">
                  <div className="mb-4">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600">Latest activity</p>
                    <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">Latest trip performance</h2>
                    <p className="mt-1 text-sm text-slate-500">The most recent trip recorded for this driver.</p>
                  </div>
                  {(() => {
                    const trip = getLatestTrip(overview.trips);
                    if (!trip) {
                      return (
                        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-7 w-7"><path d="M3 7h11v11H3zM14 11h4l3 3v4h-7zM7.5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17.5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4"/></svg>
                          </div>
                          <p className="mt-3 font-semibold text-slate-800">No trip activity yet</p>
                          <p className="mt-1 text-sm text-slate-500">The latest trip will appear here when one is recorded.</p>
                        </div>
                      );
                    }
                    const duration = tripDuration(trip.startedAt, trip.completedAt);
                    return (
                      <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_5px_25px_rgba(15,23,42,0.04)]">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-7">
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">Trip reference</p>
                            <p className="mt-1 text-lg font-bold text-slate-900">{trip.tripNumber}</p>
                          </div>
                          <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide ${statusClass(trip.status)}`}>{trip.status.replaceAll("_", " ")}</span>
                        </div>
                        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_230px]">
                          <div>
                            <div className="grid gap-5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                              <div className="min-w-0">
                                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Origin</p>
                                <p className="mt-2 break-words text-lg font-bold text-slate-900">{trip.startLocation}</p>
                              </div>
                              <div className="flex items-center text-blue-500 sm:pt-4">
                                <div className="hidden h-px w-10 bg-blue-200 sm:block" />
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                                <div className="hidden h-px w-10 bg-blue-200 sm:block" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Destination</p>
                                <p className="mt-2 break-words text-lg font-bold text-slate-900">{trip.endLocation}</p>
                              </div>
                            </div>
                            <div className="mt-7 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4">
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Vehicle</p>
                                <p className="mt-1 text-sm font-bold text-slate-800">{trip.vehicle.registrationNumber}</p>
                                <p className="mt-0.5 text-[10px] text-slate-400">{trip.vehicle.make} {trip.vehicle.model}</p>
                              </div>
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Distance</p>
                                <p className="mt-1 text-sm font-bold text-slate-800">{trip.totalDistanceKm == null ? "Not recorded" : `${amountNumber(trip.totalDistanceKm).toLocaleString("en-IN")} km`}</p>
                              </div>
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Trip duration</p>
                                <p className="mt-1 text-sm font-bold text-slate-800">{duration || "Not available"}</p>
                              </div>
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Created</p>
                                <p className="mt-1 text-sm font-bold text-slate-800">{date(trip.createdAt)}</p>
                              </div>
                            </div>
                          </div>
                          <aside className="rounded-2xl bg-[#101c2f] p-5 text-white">
                            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">Trip timeline</p>
                            <div className="mt-5 space-y-5">
                              <div className="flex gap-3">
                                <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-400 ring-4 ring-blue-400/15" />
                                <div>
                                  <p className="text-xs font-semibold">Trip created</p>
                                  <p className="mt-1 text-[11px] text-slate-400">{dateTime(trip.createdAt)}</p>
                                </div>
                              </div>
                              <div className="flex gap-3">
                                <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${trip.startedAt ? "bg-emerald-400 ring-4 ring-emerald-400/15" : "bg-slate-500"}`} />
                                <div>
                                  <p className="text-xs font-semibold">Trip started</p>
                                  <p className="mt-1 text-[11px] text-slate-400">{dateTime(trip.startedAt)}</p>
                                </div>
                              </div>
                              <div className="flex gap-3">
                                <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${trip.completedAt ? "bg-emerald-400 ring-4 ring-emerald-400/15" : "bg-slate-500"}`} />
                                <div>
                                  <p className="text-xs font-semibold">Trip completed</p>
                                  <p className="mt-1 text-[11px] text-slate-400">{dateTime(trip.completedAt)}</p>
                                </div>
                              </div>
                            </div>
                          </aside>
                        </div>
                      </article>
                    );
                  })()}
                </section>

                <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">Recent trip history</h2>
                      <p className="mt-1 text-xs text-slate-400">Latest recorded trips and their outcomes.</p>
                    </div>
                    <span className="text-xs text-slate-400">{overview.trips.length} records</span>
                  </div>
                  {overview.trips.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">No trips recorded.</p>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[650px] text-left text-sm">
                        <thead className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          <tr>
                            <th className="pb-3 pr-4">Trip</th>
                            <th className="pb-3 pr-4">Route</th>
                            <th className="pb-3 pr-4">Vehicle</th>
                            <th className="pb-3 pr-4">Distance</th>
                            <th className="pb-3 pr-4">Date</th>
                            <th className="pb-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {[...overview.trips].sort((a, b) => new Date(b.startedAt || b.createdAt).getTime() - new Date(a.startedAt || a.createdAt).getTime()).map((trip) => (
                            <tr key={trip.id}>
                              <td className="py-3 pr-4 font-semibold text-slate-800">{trip.tripNumber}</td>
                              <td className="max-w-[240px] py-3 pr-4 text-xs text-slate-600">{trip.startLocation} <span className="text-blue-500">→</span> {trip.endLocation}</td>
                              <td className="py-3 pr-4 text-xs font-medium text-slate-600">{trip.vehicle.registrationNumber}</td>
                              <td className="py-3 pr-4 text-xs text-slate-600">{trip.totalDistanceKm == null ? "—" : `${amountNumber(trip.totalDistanceKm).toLocaleString("en-IN")} km`}</td>
                              <td className="py-3 pr-4 text-xs text-slate-500">{date(trip.startedAt || trip.createdAt)}</td>
                              <td className="py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${statusClass(trip.status)}`}>{trip.status}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
                  <h2 className="text-lg font-bold text-slate-900">
                    Attendance and leave
                  </h2>
                  <p className="mt-2 text-xs text-slate-500">
                    {statusCounts(overview.summary.attendance)}
                  </p>
                  <h3 className="mt-5 text-sm font-semibold text-slate-800">
                    Recent attendance
                  </h3>
                  {overview.attendance.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">
                      No attendance records.
                    </p>
                  ) : (
                    <div className="mt-2 divide-y divide-slate-100">
                      {overview.attendance.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex flex-wrap justify-between gap-2 py-3 text-sm"
                        >
                          <span>{date(entry.attendanceDate)}</span>
                          <span className="font-medium">
                            {entry.status.replaceAll("_", " ")}
                          </span>
                          <span className="text-xs text-slate-500">
                            {dateTime(entry.checkInAt)} –{" "}
                            {dateTime(entry.checkOutAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <h3 className="mt-5 text-sm font-semibold text-slate-800">
                    Leave requests
                  </h3>
                  {overview.leaveRequests.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">
                      No leave requests.
                    </p>
                  ) : (
                    <div className="mt-2 divide-y divide-slate-100">
                      {overview.leaveRequests.map((leave) => (
                        <article key={leave.id} className="py-3 text-sm">
                          <div className="flex flex-wrap justify-between gap-2">
                            <span>
                              {date(leave.startDate)} – {date(leave.endDate)}
                            </span>
                            <span className="font-medium">{leave.status}</span>
                          </div>
                          <p className="mt-1 text-slate-600">{leave.reason}</p>
                          {leave.reviewReason && (
                            <p className="mt-1 text-xs text-slate-500">
                              Review: {leave.reviewReason}
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
                  <h2 className="text-lg font-bold text-slate-900">
                    Compensation and payroll
                  </h2>
                  <h3 className="mt-4 text-sm font-semibold text-slate-800">
                    Compensation history
                  </h3>
                  {overview.compensations.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">
                      No compensation configured.
                    </p>
                  ) : (
                    <div className="mt-2 divide-y divide-slate-100">
                      {overview.compensations.map((comp) => (
                        <div
                          key={comp.id}
                          className="flex flex-wrap justify-between gap-2 py-3 text-sm"
                        >
                          <div>
                            <p className="font-medium">
                              {money(comp.amount, comp.currency)} · {comp.basis}
                            </p>
                            <p className="text-xs text-slate-500">
                              {comp.dailyWageMethod?.replaceAll("_", " ") ||
                                "—"}
                            </p>
                          </div>
                          <span className="text-xs text-slate-500">
                            Effective {date(comp.effectiveFrom)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <h3 className="mt-5 text-sm font-semibold text-slate-800">
                    Recent payroll
                  </h3>
                  {overview.payrollEntries.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">
                      No payroll entries.
                    </p>
                  ) : (
                    <div className="mt-2 divide-y divide-slate-100">
                      {overview.payrollEntries.map((entry) => {
                        const paid = entry.payments.reduce(
                          (sum, payment) => sum + amountNumber(payment.amount),
                          0,
                        );
                        return (
                          <article key={entry.id} className="py-4">
                            <div className="flex flex-wrap justify-between gap-2">
                              <p className="font-semibold">
                                {String(entry.payrollPeriod.month).padStart(
                                  2,
                                  "0",
                                )}
                                /{entry.payrollPeriod.year}
                              </p>
                              <span className="text-xs text-slate-500">
                                {entry.payrollPeriod.status}
                              </span>
                            </div>
                            <div className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
                              <p>
                                Gross:{" "}
                                <strong>{money(entry.grossAmount)}</strong>
                              </p>
                              <p>
                                Net: <strong>{money(entry.netAmount)}</strong>
                              </p>
                              <p>
                                Paid: <strong>{money(paid)}</strong>
                              </p>
                            </div>
                            {entry.payments.length > 0 && (
                              <div className="mt-2 text-xs text-slate-500">
                                {entry.payments
                                  .map(
                                    (payment) =>
                                      `${money(payment.amount)} via ${payment.method} on ${date(payment.paidAt)}`,
                                  )
                                  .join(" · ")}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
                  <h2 className="text-lg font-bold text-slate-900">
                    Advances and repayments
                  </h2>
                  {overview.advances.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">
                      No advances recorded.
                    </p>
                  ) : (
                    <div className="mt-4 divide-y divide-slate-100">
                      {overview.advances.map((advance) => {
                        const repaid = advance.repayments.reduce(
                          (sum, item) => sum + amountNumber(item.amount),
                          0,
                        );
                        return (
                          <article key={advance.id} className="py-3 text-sm">
                            <div className="flex flex-wrap justify-between gap-2">
                              <p className="font-semibold">
                                {money(advance.amount, advance.currency)}
                              </p>
                              <span className="text-xs text-slate-500">
                                {date(advance.grantedAt)}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-600">
                              {advance.reason || "No reason provided"}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Repaid {money(repaid, advance.currency)} ·
                              Remaining{" "}
                              {money(
                                Math.max(
                                  0,
                                  amountNumber(advance.amount) - repaid,
                                ),
                                advance.currency,
                              )}
                            </p>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
                  <h2 className="text-lg font-bold text-slate-900">
                    Fuel purchases
                  </h2>
                  <p className="mt-2 text-xs text-slate-500">
                    {statusCounts(overview.summary.fuel.countsByStatus)}
                  </p>
                  {overview.fuelEntries.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">
                      No fuel purchases recorded.
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-slate-100">
                      {overview.fuelEntries.map((fuel) => (
                        <article key={fuel.id} className="py-3 text-sm">
                          <div className="flex flex-wrap justify-between gap-2">
                            <p className="font-semibold">
                              {money(fuel.totalCost)} ·{" "}
                              {amountNumber(fuel.volumeLiters)} L
                            </p>
                            <span className="text-xs text-slate-500">
                              {fuel.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {fuel.vehicle.registrationNumber} ·{" "}
                            {fuel.trip.tripNumber} · Odometer{" "}
                            {amountNumber(fuel.odometer).toLocaleString(
                              "en-IN",
                            )}{" "}
                            km · {date(fuel.createdAt)}
                            {fuel.isFullTank ? " · Full tank" : ""}
                          </p>
                          {fuel.fuelStation && (
                            <p className="mt-1 text-xs text-slate-500">
                              {fuel.fuelStation}
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
                  <h2 className="text-lg font-bold text-slate-900">
                    Trip expenses
                  </h2>
                  <p className="mt-2 text-xs text-slate-500">
                    {statusCounts(overview.summary.expenses.countsByStatus)}
                  </p>
                  {overview.expenses.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">
                      No trip expenses recorded.
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-slate-100">
                      {overview.expenses.map((expense) => (
                        <article key={expense.id} className="py-3 text-sm">
                          <div className="flex flex-wrap justify-between gap-2">
                            <p className="font-semibold">
                              {expense.category.replaceAll("_", " ")} ·{" "}
                              {money(expense.amount, expense.currency)}
                            </p>
                            <span className="text-xs text-slate-500">
                              {expense.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {expense.trip.tripNumber} ·{" "}
                            {expense.trip.startLocation} →{" "}
                            {expense.trip.endLocation} ·{" "}
                            {date(expense.createdAt)}
                          </p>
                          {expense.description && (
                            <p className="mt-1 text-slate-600">
                              {expense.description}
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold text-slate-900">Documents</h2>
              <div className="mt-4 divide-y divide-slate-100">
                {documents.length === 0 && (
                  <p className="py-5 text-sm text-slate-500">
                    No documents submitted.
                  </p>
                )}
                {documents.map((document) => (
                  <article
                    key={document.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-4"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">
                        {document.fileName}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {document.type.replaceAll("_", " ")} ·{" "}
                        {Math.ceil(document.sizeBytes / 1024)} KB
                        {document.expiresAt
                          ? ` · Expires ${new Date(document.expiresAt).toLocaleDateString("en-IN")}`
                          : ""}
                      </p>
                      {document.rejectionReason && (
                        <p className="mt-1 text-xs text-red-600">
                          {document.rejectionReason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(document.status)}`}
                      >
                        {document.status}
                      </span>
                      <button
                        onClick={() => void openDocument(document.id)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold"
                      >
                        Open
                      </button>
                      {document.status === "PENDING" && (
                        <>
                          <button
                            disabled={busy === document.id}
                            onClick={() =>
                              void reviewDocument(document.id, "APPROVED")
                            }
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            disabled={busy === document.id}
                            onClick={() =>
                              void reviewDocument(document.id, "REJECTED")
                            }
                            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold text-slate-900">
                Profile change requests
              </h2>
              <div className="mt-4 divide-y divide-slate-100">
                {requests.length === 0 && (
                  <p className="py-5 text-sm text-slate-500">
                    No change requests.
                  </p>
                )}
                {requests.map((request) => (
                  <article key={request.id} className="py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-800">
                          Requested changes
                        </p>
                        <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                          {Object.entries(request.requestedChanges).map(
                            ([field, value]) => (
                              <div key={field} className="flex gap-2">
                                <dt className="text-slate-500">
                                  {field.replaceAll(/([A-Z])/g, " $1")}:
                                </dt>
                                <dd className="font-medium">{value || "—"}</dd>
                              </div>
                            ),
                          )}
                        </dl>
                        {request.reviewNote && (
                          <p className="mt-2 text-sm text-red-600">
                            Note: {request.reviewNote}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(request.status)}`}
                        >
                          {request.status}
                        </span>
                        {request.status === "PENDING" && (
                          <>
                            <button
                              disabled={busy === request.id}
                              onClick={() =>
                                void reviewChangeRequest(request.id, "APPROVED")
                              }
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              Approve
                            </button>
                            <button
                              disabled={busy === request.id}
                              onClick={() =>
                                void reviewChangeRequest(request.id, "REJECTED")
                              }
                              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
