"use client";

import { useCallback, useEffect, useState } from "react";

type Driver = {
  id: string;
  employeeCode: string;
  status: string;
  user: { name: string };
};

type Period = {
  id: string;
  year: number;
  month: number;
  status: "DRAFT" | "APPROVED" | "LOCKED";
  _count?: { entries: number };
};

type PayrollEntry = {
  id: string;
  driver: { id: string; employeeCode: string; user: { name: string } };
  baseAmount: string;
  incentiveAmount: string;
  bonusAmount: string;
  allowanceAmount: string;
  deductionAmount: string;
  advanceRepaymentAmount: string;
  grossAmount: string;
  netAmount: string;
  salaryBasis?: string;
  totalKm?: number | null;
  kmRate?: string | null;
  payableDays?: number | null;
  totalDays?: number | null;
  payments: { amount: string; reference: string; method?: string; paidAt?: string }[];
};

type Advance = {
  id: string;
  driver: { id: string; user: { name: string } };
  amount: string;
  reference: string;
  reason: string;
  repayments: { amount: string }[];
};

type AdvanceRequest = {
  id: string;
  driver: { id: string; employeeCode: string; user: { name: string; phone: string } };
  amount: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewNote: string | null;
  createdAt: string;
};

type Compensation = {
  id: string;
  basis: string;
  dailyWageMethod: string | null;
  kmRate: string | null;
  allowanceAmount: string | null;
  amount: string;
  effectiveFrom: string;
  driver: { user: { name: string } };
};

type AttendanceRecord = {
  id: string;
  attendanceDate: string;
  status: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  driver: { id: string; user: { name: string } };
};

type LeaveRequest = {
  id: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewReason: string | null;
  driver: {
    employeeCode: string;
    user: { name: string; phone: string };
  };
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
    const message =
      result && typeof result.message === "string"
        ? result.message
        : "Request failed. Please try again.";
    throw new Error(message);
  }
  return result;
}

function money(value: string | number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function dateLabel(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-IN");
}

function timeLabel(value: string | null) {
  return value ? new Date(value).toLocaleTimeString("en-IN") : "—";
}

function shiftDuration(record: AttendanceRecord) {
  if (!record.checkInAt) return "—";
  const end = record.checkOutAt
    ? new Date(record.checkOutAt).getTime()
    : Date.now();
  const minutes = Math.floor(
    (end - new Date(record.checkInAt).getTime()) / 60000,
  );
  if (minutes < 0) return "Invalid";
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m${record.checkOutAt ? "" : " · in progress"}`;
}

export default function PayrollClient({ role }: { role: string }) {
  const today = new Date();
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState("");
  const [periodData, setPeriodData] = useState<{
    status: Period["status"];
    entries: PayrollEntry[];
    adjustments: {
      id: string;
      type: string;
      amount: string;
      description: string;
      driver: { user: { name: string } };
    }[];
  } | null>(null);
  const [advances, setAdvances] = useState<Advance[]>([]);
  const [advanceRequests, setAdvanceRequests] = useState<AdvanceRequest[]>([]);
  const [compensations, setCompensations] = useState<Compensation[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<
    AttendanceRecord[]
  >([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [basis, setBasis] = useState("MONTHLY");
  const [month, setMonth] = useState(String(today.getMonth() + 1));
  const [year, setYear] = useState(String(today.getFullYear()));
  const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const [effectiveFrom, setEffectiveFrom] = useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`,
  );
  const [attendanceDate, setAttendanceDate] = useState(localToday);
  const isAttendanceManager = role === "SUPER_ADMIN" || role === "MANAGER";

  const loadOverview = useCallback(async () => {
    setError("");
    try {
      const [driverRows, periodRows, advanceRows, advanceRequestRows, compensationRows, leaveRows] =
        await Promise.all([
          apiRequest("drivers"),
          apiRequest("payroll/periods"),
          apiRequest("payroll/advances"),
          apiRequest("payroll/advance-requests").catch(() => []),
          apiRequest("payroll/compensations"),
          isAttendanceManager
            ? apiRequest("attendance/leaves")
            : Promise.resolve([]),
        ]);
      setDrivers(
        Array.isArray(driverRows) ? driverRows : (driverRows?.data ?? []),
      );
      setPeriods(Array.isArray(periodRows) ? periodRows : []);
      setAdvances(Array.isArray(advanceRows) ? advanceRows : []);
      setAdvanceRequests(Array.isArray(advanceRequestRows) ? advanceRequestRows : []);
      setCompensations(Array.isArray(compensationRows) ? compensationRows : []);
      setLeaveRequests(Array.isArray(leaveRows) ? leaveRows : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load payroll.");
    } finally {
      setLoading(false);
    }
  }, [
    isAttendanceManager,
    setError,
    setDrivers,
    setPeriods,
    setAdvances,
    setAdvanceRequests,
    setCompensations,
    setLeaveRequests,
  ]);

  const loadAttendance = useCallback(async () => {
    const selected = new Date(`${attendanceDate}T00:00:00`);
    const params = new URLSearchParams({
      year: String(selected.getFullYear()),
      month: String(selected.getMonth() + 1),
    });
    try {
      const rows = await apiRequest(`payroll/attendance?${params}`);
      setAttendanceRecords(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load attendance.",
      );
    }
  }, [attendanceDate, setAttendanceRecords, setError]);

  const loadPeriod = useCallback(
    async (id: string) => {
      if (!id) {
        setPeriodData(null);
        return;
      }
      try {
        const result = await apiRequest(`payroll/periods/${id}`);
        setPeriodData(result);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load payroll period.",
        );
      }
    },
    [setError, setPeriodData],
  );

  useEffect(() => {
    void Promise.resolve().then(loadOverview);
  }, [loadOverview]);

  useEffect(() => {
    void Promise.resolve().then(loadAttendance);
  }, [loadAttendance]);

  useEffect(() => {
    void Promise.resolve().then(() => loadPeriod(selectedPeriodId));
  }, [selectedPeriodId, loadPeriod]);

  async function mutate(
    path: string,
    method: string,
    body?: unknown,
    successMessage?: string,
  ) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await apiRequest(path, method, body);
      if (successMessage) setMessage(successMessage);
      await loadOverview();
      if (selectedPeriodId) await loadPeriod(selectedPeriodId);
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function createPeriod(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await mutate(
      "payroll/periods",
      "POST",
      { year: Number(year), month: Number(month) },
      "Payroll period created.",
    );
    if (result?.id) setSelectedPeriodId(result.id);
  }

  async function createCompensation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const dailyWageMethod = String(form.get("dailyWageMethod") ?? "");
    const kmRate = form.get("kmRate") ? Number(form.get("kmRate")) : undefined;
    const allowanceAmount = form.get("allowanceAmount") ? Number(form.get("allowanceAmount")) : undefined;
    await mutate(
      "payroll/compensations",
      "POST",
      {
        driverId: form.get("driverId"),
        basis,
        ...(basis === "DAILY" ? { dailyWageMethod } : {}),
        ...(basis === "KM_BASED" ? { kmRate } : {}),
        ...(allowanceAmount !== undefined ? { allowanceAmount } : {}),
        amount: Number(form.get("amount")),
        effectiveFrom,
        currency: "INR",
      },
      "Salary revision saved.",
    );
    formElement.reset();
  }

  async function reviewAdvanceRequest(requestId: string, action: "approve" | "reject") {
    const reviewNote =
      action === "reject"
        ? window.prompt("Reason for rejecting this advance request?")?.trim()
        : undefined;
    if (action === "reject" && !reviewNote) return;
    await mutate(
      `payroll/advance-requests/${requestId}/${action}`,
      "PATCH",
      action === "reject" ? { reviewNote } : {},
      `Advance request ${action === "approve" ? "approved and recorded" : "rejected"}.`,
    );
  }

  async function createAttendance(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await mutate(
      "payroll/attendance",
      "POST",
      {
        driverId: form.get("driverId"),
        attendanceDate,
        status: form.get("status"),
        note: form.get("note"),
        checkInAt: form.get("checkInAt")
          ? new Date(String(form.get("checkInAt"))).toISOString()
          : undefined,
        checkOutAt: form.get("checkOutAt")
          ? new Date(String(form.get("checkOutAt"))).toISOString()
          : undefined,
      },
      "Attendance recorded.",
    );
    formElement.reset();
    await loadAttendance();
  }

  async function reviewLeaveRequest(
    requestId: string,
    action: "approve" | "reject",
  ) {
    const reason =
      action === "reject"
        ? window.prompt("Reason for rejecting this leave request?")?.trim()
        : undefined;
    if (action === "reject" && !reason) return;
    await mutate(
      `attendance/leaves/${requestId}/${action}`,
      "PATCH",
      action === "reject" ? { reason } : {},
      `Leave request ${action === "approve" ? "approved" : "rejected"}.`,
    );
  }

  async function createAdjustment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await mutate(
      `payroll/periods/${selectedPeriodId}/adjustments`,
      "POST",
      {
        driverId: form.get("driverId"),
        type: form.get("type"),
        amount: Number(form.get("amount")),
        description: form.get("description"),
      },
      "Payroll adjustment added.",
    );
    formElement.reset();
  }

  async function createAdvance(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await mutate(
      "payroll/advances",
      "POST",
      {
        driverId: form.get("driverId"),
        amount: Number(form.get("amount")),
        reference: form.get("reference"),
        reason: form.get("reason"),
        currency: "INR",
        advanceRequestId: form.get("advanceRequestId") || undefined,
      },
      "Advance recorded.",
    );
    formElement.reset();
  }

  async function payEntry(
    entryId: string,
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const idempotencyKey = crypto.randomUUID();
    await mutate(
      `payroll/entries/${entryId}/payments`,
      "POST",
      {
        amount: Number(form.get("amount")),
        method: form.get("method"),
        reference: form.get("reference"),
        idempotencyKey,
      },
      "Payment recorded.",
    );
    formElement.reset();
  }

  async function reviewPeriod(action: "generate" | "approve" | "lock") {
    await mutate(
      `payroll/periods/${selectedPeriodId}/${action}`,
      "POST",
      {},
      `Payroll ${action === "generate" ? "generated" : action === "approve" ? "approved" : "locked"}.`,
    );
  }

  const activeDrivers = drivers.filter((driver) => driver.status === "ACTIVE");
  const periodStatus = periodData?.status;

  if (loading) {
    return (
      <main className="p-8 text-sm text-slate-500">Loading payroll...</main>
    );
  }

  return (
    <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8">
      <header className="mb-7">
        <h1 className="text-2xl font-bold text-slate-900">
          Payroll &amp; Advances
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Maintain salary revisions, attendance, monthly payroll, advances, and
          payment history.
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

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-bold">Salary revision</h2>
          <p className="mt-1 text-sm text-slate-500">
            Set fixed monthly or KM-based salary. Each revision is retained as history.
          </p>
          <form
            onSubmit={createCompensation}
            className="mt-4 grid gap-3 sm:grid-cols-2"
          >
            <select
              name="driverId"
              required
              className={inputClass}
              defaultValue=""
            >
              <option value="" disabled>
                Select driver
              </option>
              {activeDrivers.map((driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.user.name} · {driver.employeeCode}
                </option>
              ))}
            </select>
            <select
              value={basis}
              onChange={(event) => setBasis(event.target.value)}
              className={inputClass}
            >
              <option value="MONTHLY">Fixed monthly salary</option>
              <option value="KM_BASED">KM-based salary</option>
              <option value="DAILY">Daily wage</option>
            </select>
            {basis === "DAILY" && (
              <select name="dailyWageMethod" required className={inputClass}>
                <option value="ATTENDANCE">
                  Attendance based (half day = 50%)
                </option>
                <option value="PER_COMPLETED_TRIP">Per completed trip</option>
                <option value="PER_WORKING_DAY">
                  Per working day (full/half day)
                </option>
              </select>
            )}
            {basis === "KM_BASED" ? (
              <>
                <input
                  name="amount"
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Rate per KM (INR)"
                  className={inputClass}
                />
                <input
                  name="kmRate"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Same as rate per KM (auto-filled)"
                  className={inputClass}
                  style={{ display: "none" }}
                />
              </>
            ) : (
              <input
                name="amount"
                required
                type="number"
                min="0.01"
                step="0.01"
                placeholder={basis === "MONTHLY" ? "Monthly salary (INR)" : "Amount (INR)"}
                className={inputClass}
              />
            )}
            <input
              name="allowanceAmount"
              type="number"
              min="0"
              step="0.01"
              placeholder="Allowance per month (INR, optional)"
              className={inputClass}
            />
            <input
              required
              type="date"
              value={effectiveFrom}
              onChange={(event) => setEffectiveFrom(event.target.value)}
              className={inputClass}
            />
            <button disabled={busy} className={buttonClass}>
              Save salary revision
            </button>
          </form>
          {basis === "MONTHLY" && (
            <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">
              Fixed salary: system divides by 30 to get daily rate. Payable days are based on attendance records (full day = 1, half day = 0.5, absent = 0). Weekly offs and leaves reduce payable days.
            </p>
          )}
          {basis === "KM_BASED" && (
            <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">
              KM-based: salary = total KM driven × rate per KM. KM data is taken from trip odometer readings for the salary period.
            </p>
          )}
          <div className="mt-4 max-h-52 divide-y divide-slate-100 overflow-y-auto">
            {compensations.map((revision) => (
              <div key={revision.id} className="py-2 text-sm">
                <div className="flex justify-between gap-3">
                  <span>
                    {revision.driver.user.name} ·{" "}
                    {revision.basis === "KM_BASED" ? "KM-based" : revision.basis === "MONTHLY" ? "Fixed monthly" : revision.basis.replaceAll("_", " ")}
                  </span>
                  <span className="font-semibold">
                    {revision.basis === "KM_BASED"
                      ? `${money(revision.amount)}/km`
                      : money(revision.amount)}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {revision.dailyWageMethod?.replaceAll("_", " ") ?? (revision.basis === "KM_BASED" ? "KM rate" : "Fixed")}
                  {revision.allowanceAmount && Number(revision.allowanceAmount) > 0
                    ? ` · Allowance ${money(revision.allowanceAmount)}/mo`
                    : ""}
                  {" · Effective "}
                  {new Date(revision.effectiveFrom).toLocaleDateString("en-IN")}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div
          id="attendance"
          className="rounded-2xl border border-slate-200 bg-white p-6"
        >
          <h2 className="text-lg font-bold">Record attendance</h2>
          <p className="mt-1 text-sm text-slate-500">
            Attendance is the basis for daily payroll. Corrections are audit
            logged.
          </p>
          <form
            onSubmit={createAttendance}
            className="mt-4 grid gap-3 sm:grid-cols-2"
          >
            <select
              name="driverId"
              required
              className={inputClass}
              defaultValue=""
            >
              <option value="" disabled>
                Select driver
              </option>
              {activeDrivers.map((driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.user.name}
                </option>
              ))}
            </select>
            <input
              required
              type="date"
              value={attendanceDate}
              onChange={(event) => setAttendanceDate(event.target.value)}
              className={inputClass}
            />
            <select name="status" required className={inputClass}>
              <option value="FULL_DAY">Full day</option>
              <option value="HALF_DAY">Half day</option>
              <option value="ABSENT">Absent</option>
            </select>
            <input
              name="note"
              maxLength={500}
              placeholder="Note (optional)"
              className={inputClass}
            />
            <label className="text-xs text-slate-500">
              Check-in time (optional)
              <input
                name="checkInAt"
                type="datetime-local"
                className={inputClass + " mt-1"}
              />
            </label>
            <label className="text-xs text-slate-500">
              Check-out time (optional)
              <input
                name="checkOutAt"
                type="datetime-local"
                className={inputClass + " mt-1"}
              />
            </label>
            <button disabled={busy} className={buttonClass}>
              Save attendance
            </button>
          </form>
          <div className="mt-5 max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {attendanceRecords.length === 0 ? (
              <p className="py-4 text-sm text-slate-500">
                No attendance records for this month.
              </p>
            ) : (
              attendanceRecords.map((record) => (
                <div
                  key={record.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">{record.driver.user.name}</p>
                    <p className="text-xs text-slate-500">
                      {dateLabel(record.attendanceDate)} ·{" "}
                      {timeLabel(record.checkInAt)} –{" "}
                      {timeLabel(record.checkOutAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{record.status}</p>
                    <p className="text-xs text-slate-500">
                      {shiftDuration(record)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {isAttendanceManager && (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-bold">Leave requests</h2>
          <p className="mt-1 text-sm text-slate-500">
            Managers review driver requests. Approved leave does not change
            attendance classification or payroll status automatically.
          </p>
          {leaveRequests.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No leave requests.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {[...leaveRequests]
                .sort((left, right) => {
                  if (left.status === "PENDING" && right.status !== "PENDING") {
                    return -1;
                  }
                  if (right.status === "PENDING" && left.status !== "PENDING") {
                    return 1;
                  }
                  return left.startDate.localeCompare(right.startDate);
                })
                .map((request) => (
                  <div
                    key={request.id}
                    className="flex flex-wrap items-start justify-between gap-4 py-4"
                  >
                    <div>
                      <p className="font-semibold">
                        {request.driver.user.name}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        {dateLabel(request.startDate)} –{" "}
                        {dateLabel(request.endDate)}
                      </p>
                      <p className="mt-1 text-sm">{request.reason}</p>
                      {request.reviewReason && (
                        <p className="mt-1 text-xs text-slate-500">
                          Review note: {request.reviewReason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-600">
                        {request.status}
                      </span>
                      {request.status === "PENDING" && (
                        <>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void reviewLeaveRequest(request.id, "approve")
                            }
                            className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void reviewLeaveRequest(request.id, "reject")
                            }
                            className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>
      )}

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold">Driver advance requests</h2>
        <p className="mt-1 text-sm text-slate-500">
          Drivers submit these from the app. Approving automatically records the advance and notifies the driver.
        </p>
        {advanceRequests.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No advance requests.</p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {[...advanceRequests]
              .sort((a, b) => {
                if (a.status === "PENDING" && b.status !== "PENDING") return -1;
                if (b.status === "PENDING" && a.status !== "PENDING") return 1;
                return b.createdAt.localeCompare(a.createdAt);
              })
              .map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-start justify-between gap-4 py-4"
                >
                  <div>
                    <p className="font-semibold">{req.driver.user.name}</p>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {money(req.amount)} · {req.reason}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {new Date(req.createdAt).toLocaleString("en-IN")}
                      {req.reviewNote ? ` · Note: ${req.reviewNote}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        req.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-700"
                          : req.status === "REJECTED"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {req.status}
                    </span>
                    {req.status === "PENDING" && (
                      <>
                        <button
                          disabled={busy}
                          onClick={() => void reviewAdvanceRequest(req.id, "approve")}
                          className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => void reviewAdvanceRequest(req.id, "reject")}
                          className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
          </div>
        )}
      </section>

      <section className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold">Payroll periods</h2>
            <form onSubmit={createPeriod} className="mt-4 flex flex-wrap gap-3">
              <select
                value={month}
                onChange={(event) => setMonth(event.target.value)}
                className={inputClass + " w-40"}
              >
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    {new Date(2000, index).toLocaleString("en", {
                      month: "long",
                    })}
                  </option>
                ))}
              </select>
              <input
                value={year}
                onChange={(event) => setYear(event.target.value)}
                type="number"
                min="2000"
                max="2200"
                className={inputClass + " w-28"}
              />
              <button disabled={busy} className={buttonClass}>
                Create period
              </button>
            </form>
            <div className="mt-4 divide-y divide-slate-100">
              {periods.length === 0 && (
                <p className="py-4 text-sm text-slate-500">
                  No payroll periods created.
                </p>
              )}
              {periods.map((period) => (
                <button
                  key={period.id}
                  onClick={() => setSelectedPeriodId(period.id)}
                  className={`flex w-full items-center justify-between gap-3 py-3 text-left ${selectedPeriodId === period.id ? "text-blue-700" : "text-slate-800"}`}
                >
                  <span className="font-semibold">
                    {new Date(period.year, period.month - 1).toLocaleString(
                      "en-IN",
                      { month: "long", year: "numeric" },
                    )}
                  </span>
                  <span className="text-xs text-slate-500">
                    {period.status} · {period._count?.entries ?? 0} entries
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold">Driver advances</h2>
            <form onSubmit={createAdvance} className="mt-4 grid gap-3">
              <select
                name="driverId"
                required
                className={inputClass}
                defaultValue=""
              >
                <option value="" disabled>
                  Select driver
                </option>
                {activeDrivers.map((driver) => (
                  <option key={driver.id} value={driver.id}>
                    {driver.user.name}
                  </option>
                ))}
              </select>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  name="amount"
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Amount (INR)"
                  className={inputClass}
                />
                <input
                  name="reference"
                  required
                  maxLength={100}
                  placeholder="Unique reference"
                  className={inputClass}
                />
              </div>
              <input
                name="reason"
                required
                maxLength={500}
                placeholder="Reason"
                className={inputClass}
              />
              <select name="advanceRequestId" className={inputClass} defaultValue="">
                <option value="">Do not link to a driver request</option>
                {advanceRequests
                  .filter((request) => request.status === "PENDING")
                  .map((request) => (
                    <option key={request.id} value={request.id}>
                      Resolves: {request.driver.user.name} · ₹{request.amount} · {request.reason}
                    </option>
                  ))}
              </select>
              <button disabled={busy} className={buttonClass}>
                Record advance
              </button>
            </form>
            <div className="mt-4 max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {advances.map((advance) => {
                const balance =
                  Number(advance.amount) -
                  advance.repayments.reduce(
                    (sum, repayment) => sum + Number(repayment.amount),
                    0,
                  );
                return (
                  <div key={advance.id} className="py-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="font-semibold">
                        {advance.driver.user.name}
                      </span>
                      <span>{money(balance)} outstanding</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {advance.reason} · Ref {advance.reference}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          {!selectedPeriodId || !periodData ? (
            <p className="text-sm text-slate-500">
              Select a payroll period to review its entries.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">Payroll review</h2>
                  <p className="text-sm text-slate-500">{periodStatus}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {periodStatus === "DRAFT" &&
                    periodData.entries.length === 0 && (
                      <button
                        disabled={busy}
                        onClick={() => void reviewPeriod("generate")}
                        className={buttonClass}
                      >
                        Generate
                      </button>
                    )}
                  {periodStatus === "DRAFT" &&
                    periodData.entries.length > 0 && (
                      <button
                        disabled={busy}
                        onClick={() => void reviewPeriod("approve")}
                        className={buttonClass}
                      >
                        Approve
                      </button>
                    )}
                  {periodStatus === "APPROVED" && (
                    <button
                      disabled={busy}
                      onClick={() => void reviewPeriod("lock")}
                      className={buttonClass}
                    >
                      Lock payroll
                    </button>
                  )}
                </div>
              </div>

              {periodStatus === "DRAFT" && (
                <form
                  onSubmit={createAdjustment}
                  className="mt-5 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2"
                >
                  <h3 className="font-semibold sm:col-span-2">
                    Manual incentive, allowance, or deduction
                  </h3>
                  <select
                    name="driverId"
                    required
                    className={inputClass}
                    defaultValue=""
                  >
                    <option value="" disabled>
                      Select driver
                    </option>
                    {activeDrivers.map((driver) => (
                      <option key={driver.id} value={driver.id}>
                        {driver.user.name}
                      </option>
                    ))}
                  </select>
                  <select name="type" className={inputClass}>
                    <option value="INCENTIVE">Incentive</option>
                    <option value="BONUS">Bonus</option>
                    <option value="ALLOWANCE">Allowance</option>
                    <option value="DEDUCTION">Deduction</option>
                  </select>
                  <input
                    name="amount"
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="Amount (INR)"
                    className={inputClass}
                  />
                  <input
                    name="description"
                    required
                    maxLength={500}
                    placeholder="Description"
                    className={inputClass}
                  />
                  <button
                    disabled={busy}
                    className={buttonClass + " sm:col-span-2"}
                  >
                    Add adjustment
                  </button>
                  {periodData.adjustments.map((adjustment) => (
                    <p
                      key={adjustment.id}
                      className="text-xs text-slate-600 sm:col-span-2"
                    >
                      {adjustment.driver.user.name}: {adjustment.type}{" "}
                      {money(adjustment.amount)} — {adjustment.description}
                    </p>
                  ))}
                </form>
              )}

              <div className="mt-5 space-y-4">
                {periodData.entries.length === 0 && (
                  <p className="text-sm text-slate-500">
                    No entries generated yet.
                  </p>
                )}
                {periodData.entries.map((entry) => {
                  const paid = entry.payments.reduce(
                    (sum, payment) => sum + Number(payment.amount),
                    0,
                  );
                  const isCredited = paid >= Number(entry.netAmount) && Number(entry.netAmount) > 0;
                  const salaryLabel =
                    entry.salaryBasis === "KM_BASED"
                      ? `KM-based · ${entry.totalKm ?? 0} km × ${money(entry.kmRate ?? 0)}/km`
                      : entry.salaryBasis === "MONTHLY"
                      ? `Fixed monthly · ${entry.payableDays ?? 0}/${entry.totalDays ?? 30} payable days`
                      : entry.salaryBasis?.replaceAll("_", " ") ?? "Salary";
                  return (
                    <article
                      key={entry.id}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <div className="flex flex-wrap justify-between gap-2">
                        <div>
                          <h3 className="font-bold">
                            {entry.driver.user.name}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {entry.driver.employeeCode} · {salaryLabel}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold">
                            {money(entry.netAmount)} net
                          </p>
                          <p className="text-xs text-slate-500">
                            {isCredited ? (
                              <span className="text-emerald-600 font-semibold">✓ Salary credited</span>
                            ) : (
                              <>{money(paid)} paid</>
                            )}
                          </p>
                        </div>
                      </div>
                      <dl className="mt-3 divide-y divide-slate-100 text-sm">
                        <div className="flex justify-between py-1.5">
                          <span className="text-slate-600">Basic salary</span>
                          <span>{money(entry.baseAmount)}</span>
                        </div>
                        {Number(entry.allowanceAmount) > 0 && (
                          <div className="flex justify-between py-1.5">
                            <span className="text-slate-600">Allowance</span>
                            <span className="text-emerald-600">+{money(entry.allowanceAmount)}</span>
                          </div>
                        )}
                        {Number(entry.incentiveAmount) > 0 && (
                          <div className="flex justify-between py-1.5">
                            <span className="text-slate-600">Incentive</span>
                            <span className="text-emerald-600">+{money(entry.incentiveAmount)}</span>
                          </div>
                        )}
                        {Number(entry.bonusAmount) > 0 && (
                          <div className="flex justify-between py-1.5">
                            <span className="text-slate-600">Bonus</span>
                            <span className="text-emerald-600">+{money(entry.bonusAmount)}</span>
                          </div>
                        )}
                        {Number(entry.deductionAmount) > 0 && (
                          <div className="flex justify-between py-1.5">
                            <span className="text-slate-600">Other deductions</span>
                            <span className="text-red-600">−{money(entry.deductionAmount)}</span>
                          </div>
                        )}
                        {Number(entry.advanceRepaymentAmount) > 0 && (
                          <div className="flex justify-between py-1.5">
                            <span className="text-slate-600">Advance deducted</span>
                            <span className="text-red-600">−{money(entry.advanceRepaymentAmount)}</span>
                          </div>
                        )}
                        <div className="flex justify-between py-1.5 font-semibold">
                          <span>Net payable</span>
                          <span>{money(entry.netAmount)}</span>
                        </div>
                      </dl>
                      {periodStatus === "LOCKED" &&
                        paid < Number(entry.netAmount) && (
                          <form
                            onSubmit={(event) => void payEntry(entry.id, event)}
                            className="mt-4 grid gap-2 sm:grid-cols-4"
                          >
                            <input
                              name="amount"
                              required
                              type="number"
                              min="0.01"
                              max={(Number(entry.netAmount) - paid).toFixed(2)}
                              step="0.01"
                              placeholder="Payment amount"
                              className={inputClass}
                            />
                            <select name="method" className={inputClass}>
                              <option value="BANK_TRANSFER">
                                Bank transfer
                              </option>
                              <option value="UPI">UPI</option>
                              <option value="CASH">Cash</option>
                              <option value="OTHER">Other</option>
                            </select>
                            <input
                              name="reference"
                              required
                              maxLength={100}
                              placeholder="Payment reference"
                              className={inputClass}
                            />
                            <button disabled={busy} className={buttonClass}>
                              Mark salary credited
                            </button>
                          </form>
                        )}
                      {entry.payments.length > 0 && (
                        <div className="mt-3 space-y-1 text-xs text-slate-500">
                          <p className="font-medium text-slate-700">Payment history</p>
                          {entry.payments.map((payment) => (
                            <p key={payment.reference}>
                              {money(payment.amount)}
                              {payment.method ? ` · ${payment.method.replaceAll("_", " ")}` : ""}
                              {" · "}{payment.reference}
                              {payment.paidAt ? ` · ${new Date(payment.paidAt).toLocaleDateString("en-IN")}` : ""}
                            </p>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
