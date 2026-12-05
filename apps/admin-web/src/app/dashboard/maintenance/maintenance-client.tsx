"use client";

import { useCallback, useEffect, useState } from "react";

type Vehicle = {
  id: string;
  registrationNumber: string;
  status: string;
  currentOdometer: string | number;
};
type MaintenanceRecord = {
  id: string;
  type: string;
  title: string;
  description: string | null;
  vendor: string | null;
  status: "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  scheduledAt: string | null;
  dueOdometer: string | null;
  completedAt: string | null;
  odometer: string | null;
  cost: string | null;
  nextDueAt: string | null;
  nextDueOdometer: string | null;
  vehicle: Vehicle;
  createdBy: { name: string };
};

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm";
const buttonClass =
  "rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50";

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

function dateLabel(value: string | null) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-IN");
}

function money(value: string | number | null) {
  if (value == null) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function isDueSoon(record: MaintenanceRecord) {
  if (record.status !== "SCHEDULED") return false;
  const dateDueSoon =
    record.scheduledAt !== null &&
    new Date(record.scheduledAt).getTime() <=
      Date.now() + 30 * 24 * 60 * 60 * 1000;
  const odometerDue =
    record.dueOdometer !== null &&
    Number(record.dueOdometer) <= Number(record.vehicle.currentOdometer);
  return dateDueSoon || odometerDue;
}

export default function MaintenanceClient() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [filterVehicleId, setFilterVehicleId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [completingRecord, setCompletingRecord] =
    useState<MaintenanceRecord | null>(null);

  const load = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterVehicleId) params.set("vehicleId", filterVehicleId);
      const [vehicleRows, maintenanceRows] = await Promise.all([
        apiRequest("vehicles"),
        apiRequest(`maintenance?${params}`),
      ]);
      setVehicles(unwrapRows<Vehicle>(vehicleRows));
      setRecords(unwrapRows<MaintenanceRecord>(maintenanceRows));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load maintenance records.",
      );
    } finally {
      setLoading(false);
    }
  }, [filterVehicleId]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function createRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const scheduledAt = String(form.get("scheduledAt") ?? "");
    const dueOdometer = String(form.get("dueOdometer") ?? "");
    if (!scheduledAt && !dueOdometer) {
      setError("Enter a scheduled date, a due odometer, or both.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiRequest("maintenance", "POST", {
        vehicleId: form.get("vehicleId"),
        type: form.get("type"),
        title: form.get("title"),
        description: form.get("description"),
        vendor: form.get("vendor"),
        ...(scheduledAt ? { scheduledAt } : {}),
        ...(dueOdometer ? { dueOdometer: Number(dueOdometer) } : {}),
      });
      setMessage("Maintenance schedule created.");
      formElement.reset();
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create schedule.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(
    record: MaintenanceRecord,
    action: "start" | "cancel",
  ) {
    if (
      action === "cancel" &&
      !window.confirm(
        `Cancel ${record.title} for ${record.vehicle.registrationNumber}?`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiRequest(`maintenance/${record.id}/${action}`, "PATCH", {});
      setMessage(
        action === "start"
          ? "Maintenance started; the vehicle is marked unavailable."
          : "Maintenance record cancelled.",
      );
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update maintenance.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function completeRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!completingRecord) return;
    const form = new FormData(event.currentTarget);
    const cost = String(form.get("cost") ?? "");
    const nextDueAt = String(form.get("nextDueAt") ?? "");
    const nextDueOdometer = String(form.get("nextDueOdometer") ?? "");
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiRequest(`maintenance/${completingRecord.id}/complete`, "PATCH", {
        odometer: Number(form.get("odometer")),
        ...(cost ? { cost: Number(cost) } : {}),
        ...(nextDueAt ? { nextDueAt } : {}),
        ...(nextDueOdometer
          ? { nextDueOdometer: Number(nextDueOdometer) }
          : {}),
      });
      setCompletingRecord(null);
      setMessage(
        "Maintenance completed. Review the vehicle status before assigning it again.",
      );
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to complete maintenance.",
      );
    } finally {
      setBusy(false);
    }
  }

  const dueSoonCount = records.filter(isDueSoon).length;
  const inProgressCount = records.filter(
    (record) => record.status === "IN_PROGRESS",
  ).length;
  const completedCount = records.filter(
    (record) => record.status === "COMPLETED",
  ).length;
  const trackedCount = dueSoonCount + inProgressCount + completedCount;

  return (
    <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">
          Vehicle maintenance
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Schedule service, repairs, tyres, batteries and inspections; maintain
          odometer and cost history.
        </p>
      </header>
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <section aria-label="Maintenance summary" className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: "Due soon", value: dueSoonCount, color: "bg-amber-500", text: "text-amber-700" },
          { label: "In progress", value: inProgressCount, color: "bg-blue-500", text: "text-blue-700" },
          { label: "Completed", value: completedCount, color: "bg-emerald-500", text: "text-emerald-700" },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-slate-500">{item.label}</p>
              <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} aria-hidden="true" />
            </div>
            <p className={`mt-2 text-3xl font-bold tracking-tight ${item.text}`}>{item.value}</p>
            <div
              className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-label={`${item.label} share of tracked records`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={trackedCount ? Math.round((item.value / trackedCount) * 100) : 0}
            >
              <div
                className={`h-full rounded-full ${item.color}`}
                style={{ width: `${trackedCount ? (item.value / trackedCount) * 100 : 0}%` }}
              />
            </div>
          </div>
        ))}
      </section>

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold">Schedule maintenance</h2>
        <p className="mt-1 text-sm text-slate-500">
          Add a date, odometer threshold or both. Starting work marks an active
          vehicle as in maintenance; availability must be restored explicitly
          after completion.
        </p>
        <form
          onSubmit={createRecord}
          className="mt-4 grid gap-3 md:grid-cols-3"
        >
          <select
            name="vehicleId"
            required
            defaultValue=""
            className={inputClass}
          >
            <option value="" disabled>
              Select vehicle
            </option>
            {vehicles.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.registrationNumber}
              </option>
            ))}
          </select>
          <select name="type" required className={inputClass}>
            <option value="SCHEDULED_SERVICE">Scheduled service</option>
            <option value="REPAIR">Repair</option>
            <option value="TYRE">Tyre</option>
            <option value="BATTERY">Battery</option>
            <option value="INSPECTION">Inspection</option>
            <option value="OTHER">Other</option>
          </select>
          <input
            name="title"
            required
            minLength={2}
            maxLength={200}
            placeholder="Service / work title"
            className={inputClass}
          />
          <label className="text-xs text-slate-500">
            Due date (optional)
            <input
              name="scheduledAt"
              type="date"
              className={inputClass + " mt-1"}
            />
          </label>
          <label className="text-xs text-slate-500">
            Due odometer in km (optional)
            <input
              name="dueOdometer"
              type="number"
              min="0"
              step="0.01"
              className={inputClass + " mt-1"}
            />
          </label>
          <input
            name="vendor"
            maxLength={200}
            placeholder="Workshop / vendor (optional)"
            className={inputClass}
          />
          <textarea
            name="description"
            maxLength={2000}
            placeholder="Notes (optional)"
            className={inputClass + " md:col-span-2"}
          />
          <button
            disabled={busy || vehicles.length === 0}
            className={buttonClass}
          >
            Create schedule
          </button>
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 className="text-lg font-bold">Maintenance history</h2>
            <p className="mt-1 text-sm text-slate-500">
              Upcoming schedules and completed service records
            </p>
          </div>
          <div className="flex gap-2">
            <select
              value={filterVehicleId}
              onChange={(event) => setFilterVehicleId(event.target.value)}
              className={inputClass + " w-52"}
            >
              <option value="">All vehicles</option>
              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.registrationNumber}
                </option>
              ))}
            </select>
            <button onClick={() => void load()} className={buttonClass}>
              Refresh
            </button>
          </div>
        </div>
        {loading ? (
          <p className="p-10 text-center text-sm text-slate-500">
            Loading maintenance records...
          </p>
        ) : records.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">
            No maintenance records found.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {records.map((record) => (
              <article
                key={record.id}
                className="flex flex-wrap items-start justify-between gap-4 p-5"
              >
                <div className="min-w-[220px] flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-900">
                      {record.title}
                    </h3>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                      {record.status.replaceAll("_", " ")}
                    </span>
                    {isDueSoon(record) && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                        Due soon / overdue
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {record.vehicle.registrationNumber} ·{" "}
                    {record.type.replaceAll("_", " ")}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Due{" "}
                    {record.scheduledAt
                      ? dateLabel(record.scheduledAt)
                      : "date not set"}
                    {record.dueOdometer
                      ? ` · ${Number(record.dueOdometer).toLocaleString("en-IN")} km`
                      : ""}
                    {record.vendor ? ` · ${record.vendor}` : ""}
                  </p>
                  {record.description && (
                    <p className="mt-2 text-sm text-slate-600">
                      {record.description}
                    </p>
                  )}
                  {record.status === "COMPLETED" && (
                    <p className="mt-2 text-xs text-slate-500">
                      Completed {dateLabel(record.completedAt)} · Odometer{" "}
                      {record.odometer ?? "—"} km · Cost {money(record.cost)}
                      {record.nextDueAt
                        ? ` · Next date ${dateLabel(record.nextDueAt)}`
                        : ""}
                      {record.nextDueOdometer
                        ? ` · Next odometer ${record.nextDueOdometer} km`
                        : ""}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    Vehicle status: {record.vehicle.status.replaceAll("_", " ")}{" "}
                    · Current odometer:{" "}
                    {Number(record.vehicle.currentOdometer).toLocaleString(
                      "en-IN",
                    )}{" "}
                    km
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {record.status === "SCHEDULED" && (
                    <button
                      disabled={busy}
                      onClick={() => void changeStatus(record, "start")}
                      className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Start work
                    </button>
                  )}
                  {record.status === "IN_PROGRESS" && (
                    <button
                      disabled={busy}
                      onClick={() => setCompletingRecord(record)}
                      className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Complete
                    </button>
                  )}
                  {(record.status === "SCHEDULED" ||
                    record.status === "IN_PROGRESS") && (
                    <button
                      disabled={busy}
                      onClick={() => void changeStatus(record, "cancel")}
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {completingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <form
            onSubmit={completeRecord}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold">Complete maintenance</h2>
            <p className="mt-1 text-sm text-slate-500">
              {completingRecord.vehicle.registrationNumber} ·{" "}
              {completingRecord.title}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-slate-500">
                Service odometer (km)
                <input
                  name="odometer"
                  type="number"
                  required
                  min={Number(completingRecord.vehicle.currentOdometer)}
                  step="0.01"
                  defaultValue={completingRecord.vehicle.currentOdometer}
                  className={inputClass + " mt-1"}
                />
              </label>
              <label className="text-xs text-slate-500">
                Cost (INR, optional)
                <input
                  name="cost"
                  type="number"
                  min="0"
                  step="0.01"
                  className={inputClass + " mt-1"}
                />
              </label>
              <label className="text-xs text-slate-500">
                Next due date (optional)
                <input
                  name="nextDueAt"
                  type="date"
                  className={inputClass + " mt-1"}
                />
              </label>
              <label className="text-xs text-slate-500">
                Next due odometer (optional)
                <input
                  name="nextDueOdometer"
                  type="number"
                  min="0"
                  step="0.01"
                  className={inputClass + " mt-1"}
                />
              </label>
            </div>
            <p className="mt-3 text-xs text-amber-800">
              The vehicle remains marked as in maintenance. Restore its
              availability in Vehicles after it is ready.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setCompletingRecord(null)}
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Close
              </button>
              <button disabled={busy} className={buttonClass}>
                {busy ? "Saving..." : "Save completion"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
