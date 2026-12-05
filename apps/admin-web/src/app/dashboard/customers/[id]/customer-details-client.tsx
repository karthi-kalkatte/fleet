"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ErrorBanner, Field, Modal, Paginator, Pill, SearchInput, Skeleton, SvgIcon, Tabs, inputClass, primaryButton, ghostButton, usePagination, headerButton } from "@/components/ui";

// ─── Types ───────────────────────────────────────────────────────────────────

type Customer = {
  id: string; name: string; contactPerson: string | null; phone: string | null;
  email: string | null; city: string | null; gstin: string | null; address?: string | null;
  creditDays: number; openingBalance: number | string; status: string; outstanding: number;
};

type Booking = {
  id: string; bookingNumber: string; pickupLocation: string; dropLocation: string;
  freightAmount: number | string; scheduledStart: string; status: string;
  customer: { id: string; name: string };
  vehicle: { registrationNumber: string } | null;
  driver: { user: { name: string } } | null;
  trip: { tripNumber: string; status: string } | null;
};

type Invoice = {
  id: string; invoiceNumber: string; total: number | string; paidAmount: number | string;
  issueDate: string; status: string; customer: { id: string; name: string };
};

type Payment = {
  id: string; amount: number | string; paidAt: string; method: string; reference: string | null;
  customer: { id: string; name: string }; invoice: { invoiceNumber: string } | null;
};

type PassbookRow = {
  id: string; date: string; particulars: string; debit: number; credit: number; balance: number; kind: "opening" | "invoice" | "payment";
};

type Tab = "trips" | "passbook" | "details";

const OPEN_STATUSES = ["REQUESTED", "SCHEDULED", "IN_TRANSIT"];

// ─── Helpers ─────────────────────────────────────────────────────────────────

const inr = (v: number | string | null | undefined) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(v ?? 0));

const shortDate = (iso?: string | null) =>
  iso ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso)) : "—";

const METHOD_LABEL: Record<string, string> = { BANK_TRANSFER: "Bank transfer", UPI: "UPI", CASH: "Cash", OTHER: "Other" };

function unwrap<T>(r: unknown): T[] {
  if (Array.isArray(r)) return r as T[];
  if (r && typeof r === "object" && "data" in r && Array.isArray((r as { data: unknown }).data)) return (r as { data: T[] }).data;
  return [];
}

async function apiFetch(path: string, method = "GET", body?: unknown) {
  const res = await fetch(`/api/backend/${path}`, {
    method, cache: "no-store",
    ...(body !== undefined ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data?.message;
    throw new Error(Array.isArray(msg) ? msg.join(", ") : msg ?? "Request failed");
  }
  return data;
}

/** Party-facing status: trip status when a trip exists, else booking status. */
function tripStatus(b: Booking): { label: string; tone: "green" | "blue" | "amber" | "red" | "slate"; dot: boolean } {
  const s = b.trip?.status ?? b.status;
  switch (s) {
    case "IN_PROGRESS": return { label: "Started", tone: "blue", dot: true };
    case "COMPLETED": case "DELIVERED": case "INVOICED": return { label: "Completed", tone: "green", dot: true };
    case "CREATED": case "SCHEDULED": return { label: "Scheduled", tone: "amber", dot: true };
    case "REQUESTED": return { label: "Requested", tone: "amber", dot: true };
    case "IN_TRANSIT": return { label: "In transit", tone: "blue", dot: true };
    case "CANCELLED": return { label: "Cancelled", tone: "red", dot: true };
    default: return { label: s, tone: "slate", dot: false };
  }
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function CustomerDetailsClient({ customerId }: { customerId: string }) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("trips");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [paying, setPaying] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("BANK_TRANSFER");
  const [payRef, setPayRef] = useState("");
  const [payError, setPayError] = useState("");
  const [paySaving, setPaySaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [c, allBookings, allInvoices, allPayments] = await Promise.all([
        apiFetch(`customers/${customerId}`),
        apiFetch("bookings"),
        apiFetch("billing/invoices"),
        apiFetch("billing/payments/customer"),
      ]);
      setCustomer(c as Customer);
      setBookings(unwrap<Booking>(allBookings).filter((b) => b.customer.id === customerId));
      setInvoices(unwrap<Invoice>(allInvoices).filter((i) => i.customer.id === customerId));
      setPayments(unwrap<Payment>(allPayments).filter((p) => p.customer.id === customerId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load customer.");
    } finally { setLoading(false); }
  }, [customerId]);

  useEffect(() => { void load(); }, [load]);

  const activeTrips = bookings.filter((b) => OPEN_STATUSES.includes(b.status) || b.trip?.status === "IN_PROGRESS");
  const totalFreight = bookings.filter((b) => b.status !== "CANCELLED").reduce((s, b) => s + Number(b.freightAmount), 0);
  const collected = payments.reduce((s, p) => s + Number(p.amount), 0);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings
      .filter((b) => {
        const st = tripStatus(b).label;
        const matchStatus = statusFilter === "ALL" || st === statusFilter;
        const matchSearch = !q || [b.bookingNumber, b.trip?.tripNumber ?? "", b.vehicle?.registrationNumber ?? "", b.pickupLocation, b.dropLocation, b.driver?.user.name ?? ""]
          .some((v) => v.toLowerCase().includes(q));
        return matchStatus && matchSearch;
      })
      .sort((a, b) => new Date(b.scheduledStart).getTime() - new Date(a.scheduledStart).getTime());
  }, [bookings, search, statusFilter]);

  const tripPage = usePagination(filteredBookings, 25);

  const passbook: PassbookRow[] = useMemo(() => {
    const opening = Number(customer?.openingBalance ?? 0);
    const entries = [
      ...invoices.map((i) => ({ id: `inv-${i.id}`, date: i.issueDate, particulars: `Invoice ${i.invoiceNumber}`, debit: Number(i.total), credit: 0, kind: "invoice" as const })),
      ...payments.map((p) => ({
        id: `pay-${p.id}`, date: p.paidAt,
        particulars: `Payment · ${METHOD_LABEL[p.method] ?? p.method}${p.invoice ? ` against ${p.invoice.invoiceNumber}` : ""}${p.reference ? ` · ${p.reference}` : ""}`,
        debit: 0, credit: Number(p.amount), kind: "payment" as const,
      })),
    ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let running = opening;
    const rows: PassbookRow[] = [{ id: "opening", date: "", particulars: "Opening balance", debit: 0, credit: 0, balance: opening, kind: "opening" }];
    for (const e of entries) {
      running += e.debit - e.credit;
      rows.push({ ...e, balance: running });
    }
    return rows;
  }, [customer, invoices, payments]);

  const passPage = usePagination([...passbook].reverse(), 25);

  async function recordPayment() {
    const amount = Number(payAmount);
    if (!payAmount.trim() || !Number.isFinite(amount) || amount <= 0) { setPayError("Enter a valid amount."); return; }
    setPaySaving(true); setPayError("");
    try {
      await apiFetch("billing/payments/customer", "POST", {
        customerId, amount, method: payMethod, reference: payRef.trim() || undefined,
      });
      setPaying(false); setPayAmount(""); setPayRef("");
      await load();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Could not record payment.");
    } finally { setPaySaving(false); }
  }

  if (loading) return (
    <div className="mx-auto max-w-[1300px] space-y-4 px-4 py-8 sm:px-7">
      <Skeleton className="h-20 rounded-2xl" />
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );

  if (!customer) return (
    <div className="mx-auto max-w-[1300px] px-4 py-16 text-center sm:px-7">
      <p className="text-slate-500">{error || "Customer not found."}</p>
      <Link href="/dashboard/customers" className="mt-4 inline-block text-sm font-semibold text-blue-600 hover:underline">← Back to customers</Link>
    </div>
  );

  const owes = Number(customer.outstanding) > 0;

  return (
    <div className="ft-page-enter mx-auto max-w-[1300px] space-y-5 px-4 py-6 sm:px-7">
      <nav className="flex items-center gap-2 text-sm text-slate-400">
        <Link href="/dashboard/customers" className="hover:text-slate-700">Customers</Link>
        <span>/</span>
        <span className="font-semibold text-slate-700">{customer.name}</span>
      </nav>

      <ErrorBanner message={error} onRetry={load} />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-5 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-100 to-indigo-100 text-base font-bold text-blue-700 ring-1 ring-blue-200/60">
            {customer.name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">{customer.name}</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              {[customer.city, customer.gstin ? `GSTIN ${customer.gstin}` : null, `${customer.creditDays} days credit`].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Pill tone={customer.status === "ACTIVE" ? "green" : "slate"} dot>{customer.status === "ACTIVE" ? "Active" : "Inactive"}</Pill>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { setPayError(""); setPaying(true); }} className={primaryButton}>+ Record payment</button>
          <Link href="/dashboard/bookings" className={ghostButton}>+ New booking</Link>
        </div>
      </div>

      {/* Balance tiles */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total party balance", value: inr(customer.outstanding), cls: owes ? "text-amber-700" : "text-emerald-700", hint: owes ? "Amount to collect" : "Nothing outstanding" },
          { label: "Active trips", value: String(activeTrips.length), cls: "text-blue-700", hint: `${bookings.length} bookings in total` },
          { label: "Total freight", value: inr(totalFreight), cls: "text-slate-900", hint: "Excluding cancelled bookings" },
          { label: "Collected", value: inr(collected), cls: "text-emerald-700", hint: `${payments.length} payments received` },
        ].map(({ label, value, cls, hint }) => (
          <div key={label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
            <p className={`mt-2 text-2xl font-extrabold tracking-tight ${cls}`}>{value}</p>
            <p className="mt-1 text-xs text-slate-400">{hint}</p>
          </div>
        ))}
      </div>

      {/* Tabs + content */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 pt-3">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { value: "trips", label: "Trips", count: bookings.length },
              { value: "passbook", label: "Passbook", count: invoices.length + payments.length },
              { value: "details", label: "Party details" },
            ]}
          />
        </div>

        {tab === "trips" && (
          <>
            <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4 sm:p-5">
              <SearchInput value={search} onChange={setSearch} placeholder="Search trip, truck, route or driver…" className="flex-1 min-w-48 max-w-md" />
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                <option value="ALL">All trips</option>
                <option value="Started">Started</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Requested">Requested</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
            {filteredBookings.length === 0 ? (
              <div className="px-6 py-16 text-center text-sm text-slate-400">
                {bookings.length === 0 ? "No bookings for this party yet." : "No trips match your filters."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    <tr>
                      <th className="px-5 py-3 sm:pl-6">Start date</th>
                      <th className="px-5 py-3">Truck no</th>
                      <th className="px-5 py-3">Route</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Freight</th>
                      <th className="px-5 py-3 text-center sm:pr-6">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tripPage.slice.map((b) => {
                      const st = tripStatus(b);
                      return (
                        <tr key={b.id} className="transition hover:bg-slate-50/60">
                          <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-slate-900 sm:pl-6">{shortDate(b.scheduledStart)}</td>
                          <td className="whitespace-nowrap px-5 py-3.5">
                            {b.vehicle ? (
                              <span className="font-bold text-blue-700">{b.vehicle.registrationNumber}</span>
                            ) : (
                              <span className="text-xs text-slate-400">Unassigned</span>
                            )}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-800">{b.pickupLocation}</span>
                              <svg width="18" height="8" viewBox="0 0 28 8" fill="none" className="shrink-0 text-slate-300" aria-hidden="true">
                                <path d="M1 4h24m-4-3 4 3-4 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                              <span className="font-semibold text-slate-800">{b.dropLocation}</span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400">{b.bookingNumber}{b.driver ? ` · ${b.driver.user.name}` : ""}</p>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5">
                            <div className="flex items-center gap-1.5">
                              <span className={`h-2 w-2 rounded-full ${st.tone === "blue" ? "bg-blue-500" : st.tone === "green" ? "bg-emerald-500" : st.tone === "amber" ? "bg-amber-400" : st.tone === "red" ? "bg-red-500" : "bg-slate-400"}`} />
                              <span className={`text-xs font-bold ${st.tone === "blue" ? "text-blue-600" : st.tone === "green" ? "text-emerald-600" : st.tone === "amber" ? "text-amber-600" : st.tone === "red" ? "text-red-600" : "text-slate-500"}`}>{st.label}</span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right font-bold text-slate-900">{inr(Number(b.freightAmount))}</td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-center sm:pr-6">
                            <Link href={b.trip ? "/dashboard/trips" : "/dashboard/bookings"}
                              className="inline-flex rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
                              {b.trip ? "View trip" : "View booking"}
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <Paginator page={tripPage.page} totalPages={tripPage.totalPages} total={tripPage.total} pageSize={25} onPage={tripPage.setPage} />
          </>
        )}

        {tab === "passbook" && (
          <>
            {passbook.length <= 1 ? (
              <div className="px-6 py-16 text-center text-sm text-slate-400">No invoices or payments yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    <tr>
                      <th className="px-5 py-3 sm:pl-6">Date</th>
                      <th className="px-5 py-3">Particulars</th>
                      <th className="px-5 py-3 text-right">Debit (billed)</th>
                      <th className="px-5 py-3 text-right">Credit (received)</th>
                      <th className="px-5 py-3 text-right sm:pr-6">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {passPage.slice.map((r) => (
                      <tr key={r.id} className={r.kind === "opening" ? "bg-slate-50/60" : "hover:bg-slate-50/60"}>
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500 sm:pl-6">{r.kind === "opening" ? "" : shortDate(r.date)}</td>
                        <td className="px-5 py-3.5 font-semibold text-slate-800">{r.particulars}</td>
                        <td className="px-5 py-3.5 text-right text-slate-700">{r.debit ? inr(r.debit) : ""}</td>
                        <td className="px-5 py-3.5 text-right font-semibold text-emerald-700">{r.credit ? inr(r.credit) : ""}</td>
                        <td className={`px-5 py-3.5 text-right font-extrabold sm:pr-6 ${r.balance > 0 ? "text-amber-700" : "text-emerald-700"}`}>{inr(r.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Paginator page={passPage.page} totalPages={passPage.totalPages} total={passPage.total} pageSize={25} onPage={passPage.setPage} />
          </>
        )}

        {tab === "details" && (
          <div className="grid gap-x-8 gap-y-5 p-6 sm:grid-cols-2">
            {[
              ["Contact person", customer.contactPerson],
              ["Phone", customer.phone],
              ["Email", customer.email],
              ["City", customer.city],
              ["GSTIN", customer.gstin],
              ["Address", customer.address],
              ["Credit period", `${customer.creditDays} days`],
              ["Opening balance", inr(Number(customer.openingBalance))],
            ].map(([label, value]) => (
              <div key={label as string} className="border-b border-slate-100 pb-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
                <p className="mt-1 text-sm font-semibold text-slate-800">{value || "—"}</p>
              </div>
            ))}
            <p className="text-xs text-slate-400 sm:col-span-2">To edit these details, use Edit on the <Link href="/dashboard/customers" className="font-semibold text-blue-600 hover:underline">customers list</Link>.</p>
          </div>
        )}
      </div>

      {paying && (
        <Modal
          title="Record payment"
          subtitle={`Payment from ${customer.name}. Applied against the party balance.`}
          onClose={() => setPaying(false)}
          footer={
            <>
              <button type="button" onClick={() => setPaying(false)} className={ghostButton}>Cancel</button>
              <button type="submit" form="customer-payment-form" disabled={paySaving} className={primaryButton}>{paySaving ? "Saving…" : "Record payment"}</button>
            </>
          }
        >
          <form id="customer-payment-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); void recordPayment(); }}>
            <Field label="Amount (₹) *">
              <input required type="number" min={0.01} step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Method">
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className={inputClass}>
                {Object.entries(METHOD_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Reference">
              <input value={payRef} onChange={(e) => setPayRef(e.target.value)} className={inputClass} placeholder="UTR, cheque no. or note" />
            </Field>
            {payError && <p className="text-sm text-red-600">{payError}</p>}
          </form>
        </Modal>
      )}
    </div>
  );
}
