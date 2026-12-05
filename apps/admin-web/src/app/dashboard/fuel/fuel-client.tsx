"use client";

import { useCallback, useEffect, useState } from "react";

type Vehicle = { id: string; registrationNumber: string };
type FuelTrip = {
  id: string;
  tripNumber: string;
  status: "CREATED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  startOdometer: string | number | null;
  endOdometer?: string | number | null;
  startLocation: string;
  endLocation: string;
  driver: { user: { name: string } };
  vehicle: { registrationNumber: string };
};
type FuelEntry = {
  id: string;
  volumeLiters: string;
  unitPrice: string;
  totalCost: string;
  fuelStation: string | null;
  odometer: string | null;
  receiptKey: string | null;
  isFullTank: boolean;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason: string | null;
  createdAt: string;
  trip: { tripNumber: string; startLocation: string; endLocation: string };
  vehicle: { id: string; registrationNumber: string };
  driver: { user: { name: string; phone: string | null } };
};
type Summary = {
  totalApprovedFuelPurchases: number;
  totalPurchaseCost: string;
  completedTripDistanceKm: number;
  purchaseCostPerKm: number | null;
  byVehicle: {
    vehicleId: string;
    registrationNumber: string;
    purchaseCost: string;
    distanceKm: number;
    purchaseCostPerKm: number | null;
  }[];
};
type VehicleHistory = {
  vehicle: Vehicle;
  entries: FuelEntry[];
  intervals: {
    startOdometer: number;
    endOdometer: number;
    distanceKm: number;
    fuelPurchasedLiters: number;
    purchaseCost: string;
    fullTankMileageKmPerLiter: number;
    purchaseCostPerKm: number;
  }[];
  latestFullTankMileageKmPerLiter: number | null;
  fuelEfficiencyAlert: boolean;
};

const buttonClass =
  "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";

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
    throw new Error(
      result && typeof result.message === "string"
        ? result.message
        : "Request failed. Please try again.",
    );
  }
  return result;
}

function currency(value: string | number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function statusClass(status: string) {
  if (status === "APPROVED") return "bg-emerald-50 text-emerald-700";
  if (status === "REJECTED") return "bg-red-50 text-red-700";
  return "bg-amber-50 text-amber-700";
}

function unwrapRows<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  if (
    result &&
    typeof result === "object" &&
    "data" in result &&
    Array.isArray(result.data)
  ) {
    return result.data as T[];
  }
  throw new Error("Unexpected list response from the API.");
}

export default function FuelClient() {
  const [entries, setEntries] = useState<FuelEntry[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [trips, setTrips] = useState<FuelTrip[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [createTripId, setCreateTripId] = useState("");
  const [createVolume, setCreateVolume] = useState("");
  const [createUnitPrice, setCreateUnitPrice] = useState("100");
  const [createOdometer, setCreateOdometer] = useState("");
  const [createStation, setCreateStation] = useState("");
  const [createFullTank, setCreateFullTank] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editEntry, setEditEntry] = useState<FuelEntry | null>(null);
  const [editVolume, setEditVolume] = useState("");
  const [editUnitPrice, setEditUnitPrice] = useState("");
  const [editOdometer, setEditOdometer] = useState("");
  const [editStation, setEditStation] = useState("");
  const [editFullTank, setEditFullTank] = useState(false);
  const [editing, setEditing] = useState(false);
  const [history, setHistory] = useState<VehicleHistory | null>(null);
  const [historyVehicleId, setHistoryVehicleId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [status, setStatus] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status !== "ALL") params.set("status", status);
      if (vehicleId) params.set("vehicleId", vehicleId);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const summaryParams = new URLSearchParams();
      if (from) summaryParams.set("from", from);
      if (to) summaryParams.set("to", to);
      const [entryRows, vehicleRows, summaryData, tripRows] = await Promise.all([
        apiRequest(`fuel/entries?${params}`),
        apiRequest("vehicles"),
        apiRequest(`fuel/summary?${summaryParams}`),
        apiRequest("trips"),
      ]);
      setEntries(unwrapRows<FuelEntry>(entryRows));
      setVehicles(unwrapRows<Vehicle>(vehicleRows));
      setTrips(unwrapRows<FuelTrip>(tripRows));
      setSummary(summaryData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load fuel records.",
      );
    } finally {
      setLoading(false);
    }
  }, [status, vehicleId, from, to]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void load();
    });

    return () => {
      cancelled = true;
    };
  }, [load]);

  useEffect(() => {
    if (!vehicleId) {
      return;
    }
    let cancelled = false;
    void apiRequest(`fuel/vehicles/${vehicleId}/history`)
      .then((result) => {
        if (!cancelled) {
          setHistory(result);
          setHistoryVehicleId(vehicleId);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load fuel history.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [vehicleId]);

  const eligibleTrips = trips.filter(
    (trip) =>
      (trip.status === "IN_PROGRESS" || trip.status === "COMPLETED") &&
      trip.startOdometer !== null &&
      (trip.status !== "COMPLETED" || trip.endOdometer != null),
  );

  async function createFuelEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const volumeLiters = Number(createVolume);
    const unitPrice = Number(createUnitPrice);
    const odometer = Number(createOdometer);

    if (!createTripId) {
      setError("Select a trip for this fuel entry.");
      return;
    }
    if (!Number.isFinite(volumeLiters) || volumeLiters <= 0 || volumeLiters > 5000) {
      setError("Enter a valid fuel quantity.");
      return;
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0.01) {
      setError("Enter a valid price per litre.");
      return;
    }
    if (!Number.isFinite(odometer) || odometer < 0) {
      setError("Enter a valid fuel odometer reading.");
      return;
    }

    setCreating(true);
    try {
      await apiRequest("fuel/entries", "POST", {
        tripId: createTripId,
        volumeLiters,
        unitPrice,
        odometer,
        ...(createStation.trim() ? { fuelStation: createStation.trim() } : {}),
        isFullTank: createFullTank,
      });
      setCreateTripId("");
      setCreateVolume("");
      setCreateUnitPrice("100");
      setCreateOdometer("");
      setCreateStation("");
      setCreateFullTank(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create fuel entry.");
    } finally {
      setCreating(false);
    }
  }

  async function review(entryId: string, action: "approve" | "reject") {
    const reason =
      action === "reject"
        ? window.prompt("Reason for rejecting this fuel entry?")?.trim()
        : undefined;
    if (action === "reject" && !reason) return;
    setBusy(entryId);
    setError("");
    try {
      await apiRequest(
        `fuel/entries/${entryId}/${action}`,
        "PATCH",
        action === "reject" ? { reason } : {},
      );
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to review fuel entry.",
      );
    } finally {
      setBusy(null);
    }
  }

  function openEdit(entry: FuelEntry) {
    setEditEntry(entry);
    setEditVolume(entry.volumeLiters);
    setEditUnitPrice(entry.unitPrice);
    setEditOdometer(entry.odometer ?? "");
    setEditStation(entry.fuelStation ?? "");
    setEditFullTank(entry.isFullTank);
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editEntry) return;
    const volumeLiters = Number(editVolume);
    const unitPrice = Number(editUnitPrice);
    const odometer = Number(editOdometer);
    if (!Number.isFinite(volumeLiters) || volumeLiters <= 0) return;
    if (!Number.isFinite(unitPrice) || unitPrice < 0.01) return;
    if (!Number.isFinite(odometer) || odometer < 0) return;
    setEditing(true);
    setError("");
    try {
      await apiRequest(`fuel/entries/${editEntry.id}`, "PATCH", {
        volumeLiters,
        unitPrice,
        odometer,
        fuelStation: editStation.trim() || null,
        isFullTank: editFullTank,
      });
      setEditEntry(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update fuel entry.");
    } finally {
      setEditing(false);
    }
  }

  async function openReceipt(entryId: string) {
    try {
      const { downloadUrl } = await apiRequest(
        `fuel/entries/${entryId}/receipt-url`,
      );
      window.open(downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open receipt.");
    }
  }

  return (
    <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Fuel management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Verify purchases and review vehicle-level, full-tank mileage.
        </p>
      </header>
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-slate-900">Add fuel entry</h2>
        <p className="mt-1 text-sm text-slate-500">
          Record a fuel purchase on behalf of a driver. The entry will remain
          pending verification.
        </p>
        <form onSubmit={createFuelEntry} className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <label className="text-sm font-medium text-slate-700">
            Trip *
            <select
              required
              value={createTripId}
              onChange={(event) => setCreateTripId(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
            >
              <option value="">Select active or completed trip</option>
              {eligibleTrips.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.tripNumber} · {trip.driver.user.name} · {trip.vehicle.registrationNumber}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">
            Quantity (litres) *
            <input
              required
              type="number"
              min="0.001"
              max="5000"
              step="0.001"
              value={createVolume}
              onChange={(event) => setCreateVolume(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Price per litre (₹) *
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={createUnitPrice}
              onChange={(event) => setCreateUnitPrice(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Fuel odometer (km) *
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={createOdometer}
              onChange={(event) => setCreateOdometer(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Fuel station
            <input
              maxLength={200}
              value={createStation}
              onChange={(event) => setCreateStation(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
              placeholder="Optional"
            />
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={createFullTank}
              onChange={(event) => setCreateFullTank(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Full tank
          </label>
          <div className="flex items-center justify-between gap-3 md:col-span-2 xl:col-span-3">
            <p className="text-xs text-slate-500">
              Entries created here are attributed to your admin account and require review.
            </p>
            <button
              type="submit"
              disabled={creating || eligibleTrips.length === 0}
              className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {creating ? "Saving..." : "Add fuel entry"}
            </button>
          </div>
          {eligibleTrips.length === 0 && (
            <p className="text-xs text-amber-700 md:col-span-2 xl:col-span-3">
              No started or completed trips with valid odometer readings are available.
            </p>
          )}
        </form>
      </section>

      <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Approved purchases", summary?.totalApprovedFuelPurchases ?? 0],
          ["Fuel purchase spend", currency(summary?.totalPurchaseCost ?? 0)],
          [
            "Trip distance",
            `${Number(summary?.completedTripDistanceKm ?? 0).toLocaleString("en-IN")} km`,
          ],
          [
            "Purchase cost / km",
            summary?.purchaseCostPerKm == null
              ? "—"
              : `${currency(summary.purchaseCostPerKm)} / km`,
          ],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-xl border border-slate-200 bg-white p-5"
          >
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
          </div>
        ))}
      </section>

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="grid gap-3 md:grid-cols-4">
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
          >
            <option value="PENDING">Pending verification</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="ALL">All statuses</option>
          </select>
          <select
            value={vehicleId}
            onChange={(event) => setVehicleId(event.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
          >
            <option value="">All vehicles</option>
            {vehicles.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.registrationNumber}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
            aria-label="From date"
          />
          <div className="flex gap-2">
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
              aria-label="To date"
            />
            <button onClick={() => void load()} className={buttonClass}>
              Refresh
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <p className="p-10 text-center text-sm text-slate-500">
            Loading fuel entries...
          </p>
        ) : entries.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">
            No fuel entries match these filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">Trip / vehicle</th>
                  <th className="px-4 py-3">Fuel</th>
                  <th className="px-4 py-3">Odometer</th>
                  <th className="px-4 py-3">Station / receipt</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="whitespace-nowrap px-4 py-4">
                      <p className="font-semibold">{entry.driver.user.name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{entry.driver.user.phone}</p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-medium">{entry.vehicle.registrationNumber}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{entry.trip.tripNumber}</p>
                      <p className="mt-0.5 max-w-[200px] truncate text-xs text-slate-400">
                        {entry.trip.startLocation} → {entry.trip.endLocation}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4">
                      <p>
                        {entry.volumeLiters} L × {currency(entry.unitPrice)}/L
                      </p>
                      <p className="mt-1 font-semibold">
                        {currency(entry.totalCost)}
                        {entry.isFullTank ? " · Full tank" : ""}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4">
                      {entry.odometer ? `${entry.odometer} km` : "—"}
                    </td>
                    <td className="px-4 py-4">
                      <p>{entry.fuelStation || "—"}</p>
                      {entry.receiptKey && (
                        <button
                          onClick={() => void openReceipt(entry.id)}
                          className="mt-1 text-xs font-semibold text-blue-600 hover:underline"
                        >
                          View receipt
                        </button>
                      )}
                      {entry.rejectionReason && (
                        <p className="mt-1 text-xs text-red-600">
                          {entry.rejectionReason}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">
                      {new Date(entry.createdAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(entry.status)}`}
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-right">
                      {entry.status === "PENDING" && (
                        <div className="flex justify-end gap-2">
                          <button
                            disabled={busy === entry.id}
                            onClick={() => openEdit(entry)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Edit
                          </button>
                          <button
                            disabled={busy === entry.id}
                            onClick={() => void review(entry.id, "approve")}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            disabled={busy === entry.id}
                            onClick={() => void review(entry.id, "reject")}
                            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>


      {vehicleId && history && historyVehicleId === vehicleId && (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">
                Full-tank mileage · {history.vehicle.registrationNumber}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Mileage uses successive approved full-tank entries; this is a
                consumption estimate, separate from purchase cost per km.
              </p>
            </div>
            {history.fuelEfficiencyAlert && (
              <span className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                Mileage is below the vehicle&apos;s recent baseline
              </span>
            )}
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {history.intervals.length === 0 && (
              <p className="py-4 text-sm text-slate-500">
                Two approved full-tank odometer readings are required to
                calculate mileage.
              </p>
            )}
            {history.intervals.map((interval, index) => (
              <div
                key={`${interval.startOdometer}-${interval.endOdometer}-${index}`}
                className="flex flex-wrap justify-between gap-3 py-3 text-sm"
              >
                <span>
                  {interval.startOdometer} → {interval.endOdometer} km
                </span>
                <span>{interval.fuelPurchasedLiters.toFixed(2)} L bought</span>
                <span className="font-semibold">
                  {interval.fullTankMileageKmPerLiter.toFixed(2)} km/L
                </span>
                <span>{currency(interval.purchaseCostPerKm)} purchase/km</span>
              </div>
            ))}
          </div>
        </section>
      )}
      {editEntry && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="mb-4 text-lg font-bold text-slate-900">Edit fuel entry</h2>
            <p className="mb-4 text-sm text-slate-500">
              {editEntry.driver.user.name} · {editEntry.trip.tripNumber} · {editEntry.vehicle.registrationNumber}
            </p>
            <form onSubmit={(e) => void saveEdit(e)} className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">
                Quantity (litres) *
                <input
                  required type="number" min="0.001" max="5000" step="0.001"
                  value={editVolume}
                  onChange={(e) => setEditVolume(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
                />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Price per litre (₹) *
                <input
                  required type="number" min="0.01" step="0.01"
                  value={editUnitPrice}
                  onChange={(e) => setEditUnitPrice(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
                />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Odometer (km) *
                <input
                  required type="number" min="0" step="0.01"
                  value={editOdometer}
                  onChange={(e) => setEditOdometer(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
                />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Fuel station
                <input
                  maxLength={200}
                  value={editStation}
                  onChange={(e) => setEditStation(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
                  placeholder="Optional"
                />
              </label>
              <label className="flex items-center gap-2 self-end pb-1 text-sm text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={editFullTank}
                  onChange={(e) => setEditFullTank(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Full tank
              </label>
              {editVolume && editUnitPrice && (
                <p className="text-sm font-semibold text-slate-700 sm:col-span-2">
                  Total: ₹{(Number(editVolume) * Number(editUnitPrice)).toFixed(2)}
                </p>
              )}
              <div className="flex justify-end gap-3 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setEditEntry(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editing}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {editing ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
