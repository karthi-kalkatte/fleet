'use client';

import { useMemo, useState } from 'react';
import { AreaChart, chartColors } from '@/components/charts';
import { api, rows, useResource } from '@/lib/api';
import { humanize, inr, shortDate } from '@/lib/format';
import {
  Card, DataTable, EmptyState, ErrorBanner, Field, Modal, PageHeader, Paginator, Pill, Skeleton, StatTile, SvgIcon, Tabs,
  Tone, inputClass, primaryButton, ghostButton, headerButton, usePagination,
} from '@/components/ui';

type Summary = {
  receivable: number;
  overdue: number;
  payable: number;
  aging: { label: string; amount: number }[];
  months: { label: string; billed: number; collected: number }[];
};
type Party = { id: string; name: string };
type Invoice = {
  id: string;
  invoiceNumber: string;
  total: string | number;
  paidAmount: string | number;
  dueDate: string;
  issueDate: string;
  status: string;
  customer: Party;
};
type Bill = {
  id: string;
  billNumber: string;
  total: string | number;
  paidAmount: string | number;
  dueDate: string;
  status: string;
  supplier: Party;
};
type Booking = { id: string; bookingNumber: string; freightAmount: string | number; customer: Party; status: string };
type Supplier = { id: string; name: string };

const statusTone: Record<string, Tone> = {
  UNPAID: 'amber',
  PARTIALLY_PAID: 'blue',
  PAID: 'green',
  CANCELLED: 'slate',
};

type Tab = 'receivables' | 'payables' | 'payments';
type ModalKind = 'invoice' | 'bill' | 'customer-payment' | 'supplier-payment' | null;

export default function BillingClient() {
  const [tab, setTab] = useState<Tab>('receivables');
  const summary = useResource<Summary>('billing/summary');
  const invoices = useResource<Invoice[]>('billing/invoices');
  const bills = useResource<Bill[]>('billing/bills');
  const customerPayments = useResource<unknown[]>('billing/payments/customer');
  const supplierPayments = useResource<unknown[]>('billing/payments/supplier');
  const bookings = useResource<Booking[]>('bookings');
  const customers = useResource<Party[]>('customers');
  const suppliers = useResource<Supplier[]>('suppliers');

  const [modal, setModal] = useState<ModalKind>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [target, setTarget] = useState<Invoice | Bill | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});

  const summaryData = summary.data;
  const invoiceRows = useMemo(() => rows<Invoice>(invoices.data), [invoices.data]);
  const billRows = useMemo(() => rows<Bill>(bills.data), [bills.data]);
  const invoicePage = usePagination(invoiceRows, 25);
  const billPage = usePagination(billRows, 25);
  const billable = rows<Booking>(bookings.data).filter((b) => b.status === 'DELIVERED');

  function reloadAll() {
    summary.reload();
    invoices.reload();
    bills.reload();
    customerPayments.reload();
    supplierPayments.reload();
    bookings.reload();
  }

  function open(kind: ModalKind, extra: Record<string, string> = {}, t: Invoice | Bill | null = null) {
    setFormError('');
    setForm({ amount: '', method: 'BANK_TRANSFER', reference: '', ...extra });
    setTarget(t);
    setModal(kind);
  }

  function set(key: string, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (modal === 'invoice') {
        await api('billing/invoices', 'POST', {
          bookingId: form.bookingId || undefined,
          customerId: form.customerId || undefined,
          subtotal: form.subtotal ? Number(form.subtotal) : undefined,
          taxPercent: form.taxPercent ? Number(form.taxPercent) : 0,
          notes: form.notes || undefined,
        });
      } else if (modal === 'bill') {
        await api('billing/bills', 'POST', {
          supplierId: form.supplierId,
          billNumber: form.billNumber.trim(),
          subtotal: Number(form.subtotal),
          taxPercent: form.taxPercent ? Number(form.taxPercent) : 0,
          dueDate: new Date(form.dueDate).toISOString(),
          description: form.description || undefined,
        });
      } else if (modal === 'customer-payment') {
        await api('billing/payments/customer', 'POST', {
          customerId: (target as Invoice | null)?.customer.id ?? form.customerId,
          invoiceId: (target as Invoice | null)?.id || undefined,
          amount: Number(form.amount),
          method: form.method,
          reference: form.reference || undefined,
        });
      } else if (modal === 'supplier-payment') {
        await api('billing/payments/supplier', 'POST', {
          supplierId: (target as Bill | null)?.supplier.id ?? form.supplierId,
          billId: (target as Bill | null)?.id || undefined,
          amount: Number(form.amount),
          method: form.method,
          reference: form.reference || undefined,
        });
      }
      setModal(null);
      reloadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  async function cancel(path: string) {
    setActionError('');
    try {
      await api(path, 'POST');
      reloadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not cancel.');
    }
  }

  const monthly = summaryData?.months.map((m) => ({ label: m.label, value: m.collected })) ?? [];
  const agingMax = Math.max(...(summaryData?.aging.map((a) => a.amount) ?? [0]), 1);
  const agingColor = [chartColors.blue, '#f2a600', '#f47230', '#ec4647', '#8b1e1e'];

  return (
    <section className="ft-page-enter mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Finance"
        title="Billing & payments"
        description="Invoice customers from delivered bookings, track what is owed to you, and record what you owe suppliers."
        icon={<SvgIcon paths={["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M9 13h6", "M9 17h4"]} size={24} />}
        action={
          <div className="flex flex-wrap gap-2">
            <button onClick={() => open('bill', { supplierId: '' })} className={headerButton}>+ Supplier bill</button>
            <button onClick={() => open('invoice', { bookingId: '', customerId: '', subtotal: '', taxPercent: '18', notes: '' })} className={headerButton}>+ Customer invoice</button>
          </div>
        }
      />

      <ErrorBanner message={summary.error || invoices.error || bills.error} onRetry={reloadAll} />
      {actionError && <ErrorBanner message={actionError} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Receivable"
          value={summaryData ? inr(summaryData.receivable) : '…'}
          hint="Owed to you by customers"
          tone="blue"
          icon={<SvgIcon paths={["M4 4h16v13H4z", "M4 9h16", "M8 14h3", "M4 20l2-2 2 2 2-2 2 2 2-2 2 2 2-2 2 2"]} />}
        />
        <StatTile
          label="Overdue"
          value={summaryData ? inr(summaryData.overdue) : '…'}
          hint="Past due date"
          tone="red"
          icon={<SvgIcon paths={["M12 9v4", "M12 17h.01", "M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0z"]} />}
        />
        <StatTile
          label="Payable"
          value={summaryData ? inr(summaryData.payable) : '…'}
          hint="You owe suppliers"
          tone="amber"
          icon={<SvgIcon paths={["M3 6h18v13H3z", "M3 10h18", "M7 15h3", "M17 15h1"]} />}
        />
        <StatTile
          label="Net position"
          value={summaryData ? inr(summaryData.receivable - summaryData.payable) : '…'}
          hint="Receivable minus payable"
          tone={summaryData && summaryData.receivable >= summaryData.payable ? 'green' : 'red'}
          icon={<SvgIcon paths={["M18 20V10", "M12 20V4", "M6 20v-6"]} />}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-5">
        <Card title="Billed vs collected" description="Last six months" className="xl:col-span-3">
          {summary.loading ? <Skeleton className="h-56" /> : (
            <>
              <AreaChart
                title="Amount collected per month"
                data={monthly}
                color={chartColors.aqua}
                height={200}
                format={(v) => (v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : `₹${Math.round(v / 1000)}k`)}
              />
              <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 text-xs">
                <div><p className="text-slate-400">Billed (6 mo)</p><p className="mt-1 font-bold text-slate-900">{inr(summaryData?.months.reduce((s, m) => s + m.billed, 0) ?? 0)}</p></div>
                <div><p className="text-slate-400">Collected (6 mo)</p><p className="mt-1 font-bold text-emerald-700">{inr(summaryData?.months.reduce((s, m) => s + m.collected, 0) ?? 0)}</p></div>
                <div><p className="text-slate-400">Collection rate</p><p className="mt-1 font-bold text-slate-900">{(() => { const b = summaryData?.months.reduce((s, m) => s + m.billed, 0) ?? 0; const c = summaryData?.months.reduce((s, m) => s + m.collected, 0) ?? 0; return b ? `${Math.round((c / b) * 100)}%` : '—'; })()}</p></div>
              </div>
            </>
          )}
        </Card>

        <Card title="Receivable aging" description="Outstanding invoices by days overdue" className="xl:col-span-2">
          {summary.loading ? <Skeleton className="h-56" /> : (
            <ul className="space-y-3.5">
              {summaryData?.aging.map((bucket, i) => (
                <li key={bucket.label}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{bucket.label}</span>
                    <span className="font-bold text-slate-900">{inr(bucket.amount)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(bucket.amount / agingMax) * 100}%`, background: agingColor[i] }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'receivables', label: 'Customer invoices', count: invoiceRows.length },
            { value: 'payables', label: 'Supplier bills', count: billRows.length },
            { value: 'payments', label: 'Payments' },
          ]}
        />
      </div>

      {tab === 'receivables' && (
        <Card className="overflow-hidden" bodyClass="">
          {invoices.loading ? <div className="p-6"><Skeleton className="h-32" /></div> : invoiceRows.length === 0 ? (
            <EmptyState title="No invoices yet" hint={billable.length ? `${billable.length} delivered booking(s) are ready to invoice.` : 'Invoices are created from delivered bookings.'} action={billable.length > 0 && <button onClick={() => open('invoice', { bookingId: billable[0].id, customerId: '', subtotal: '', taxPercent: '18', notes: '' })} className={primaryButton}>Invoice {billable[0].bookingNumber}</button>} />
          ) : (
            <DataTable head={['Invoice', 'Customer', 'Issued', 'Due', 'Total', 'Balance', 'Status', '']}>
              {invoicePage.slice.map((inv) => {
                const balance = Number(inv.total) - Number(inv.paidAmount);
                const overdue = inv.status !== 'PAID' && inv.status !== 'CANCELLED' && new Date(inv.dueDate) < new Date();
                return (
                  <tr key={inv.id} onClick={() => { if (inv.status !== 'PAID' && inv.status !== 'CANCELLED') open('customer-payment', { amount: String(balance.toFixed(2)) }, inv); }} className={`transition hover:bg-slate-50/70 ${inv.status !== 'PAID' && inv.status !== 'CANCELLED' ? 'cursor-pointer' : ''}`}>
                    <td className="px-5 py-4 font-semibold text-slate-900 sm:pl-6">{inv.invoiceNumber}</td>
                    <td className="px-5 py-4 text-slate-800">{inv.customer.name}</td>
                    <td className="px-5 py-4 text-slate-600">{shortDate(inv.issueDate)}</td>
                    <td className={`px-5 py-4 ${overdue ? 'font-semibold text-rose-600' : 'text-slate-600'}`}>
                      {shortDate(inv.dueDate)}{overdue && <span className="ml-2"><Pill tone="red">Overdue</Pill></span>}
                    </td>
                    <td className="px-5 py-4 font-medium text-slate-900">{inr(Number(inv.total))}</td>
                    <td className="px-5 py-4 font-bold text-slate-900">{inr(balance)}</td>
                    <td className="px-5 py-4"><Pill tone={statusTone[inv.status] ?? 'slate'}>{humanize(inv.status)}</Pill></td>
                    <td className="whitespace-nowrap px-5 py-4 text-right text-xs font-semibold">
                      {inv.status !== 'PAID' && inv.status !== 'CANCELLED' && (
                        <button onClick={(e) => { e.stopPropagation(); open('customer-payment', { amount: String(balance.toFixed(2)) }, inv); }} className="text-emerald-700 hover:underline">Record payment</button>
                      )}
                      {inv.status === 'UNPAID' && (
                        <button onClick={(e) => { e.stopPropagation(); void cancel(`billing/invoices/${inv.id}/cancel`); }} className="ml-3 text-rose-600 hover:underline">Void</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </DataTable>
          )}
          <Paginator page={invoicePage.page} totalPages={invoicePage.totalPages} total={invoicePage.total} pageSize={25} onPage={invoicePage.setPage} />
        </Card>
      )}

      {tab === 'payables' && (
        <Card className="overflow-hidden" bodyClass="">
          {bills.loading ? <div className="p-6"><Skeleton className="h-32" /></div> : billRows.length === 0 ? (
            <EmptyState title="No supplier bills" hint="Record vendor bills to track what you owe." />
          ) : (
            <DataTable head={['Bill', 'Supplier', 'Due', 'Total', 'Balance', 'Status', '']}>
              {billPage.slice.map((bill) => {
                const balance = Number(bill.total) - Number(bill.paidAmount);
                return (
                  <tr key={bill.id} onClick={() => { if (bill.status !== 'PAID' && bill.status !== 'CANCELLED') open('supplier-payment', { amount: balance.toFixed(2) }, bill); }} className={`transition hover:bg-slate-50/70 ${bill.status !== 'PAID' && bill.status !== 'CANCELLED' ? 'cursor-pointer' : ''}`}>
                    <td className="px-5 py-4 font-semibold text-slate-900 sm:pl-6">{bill.billNumber}</td>
                    <td className="px-5 py-4 text-slate-800">{bill.supplier.name}</td>
                    <td className="px-5 py-4 text-slate-600">{shortDate(bill.dueDate)}</td>
                    <td className="px-5 py-4 font-medium text-slate-900">{inr(Number(bill.total))}</td>
                    <td className="px-5 py-4 font-bold text-slate-900">{inr(balance)}</td>
                    <td className="px-5 py-4"><Pill tone={statusTone[bill.status] ?? 'slate'}>{humanize(bill.status)}</Pill></td>
                    <td className="whitespace-nowrap px-5 py-4 text-right text-xs font-semibold">
                      {bill.status !== 'PAID' && bill.status !== 'CANCELLED' && (
                        <button onClick={(e) => { e.stopPropagation(); open('supplier-payment', { amount: balance.toFixed(2) }, bill); }} className="text-emerald-700 hover:underline">Pay</button>
                      )}
                      {bill.status === 'UNPAID' && (
                        <button onClick={(e) => { e.stopPropagation(); void cancel(`billing/bills/${bill.id}/cancel`); }} className="ml-3 text-rose-600 hover:underline">Void</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </DataTable>
          )}
          <Paginator page={billPage.page} totalPages={billPage.totalPages} total={billPage.total} pageSize={25} onPage={billPage.setPage} />
        </Card>
      )}

      {tab === 'payments' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Customer payments" action={<button onClick={() => open('customer-payment', { customerId: '' })} className="text-xs font-semibold text-blue-700 hover:underline">+ Record</button>}>
            <PaymentList rows={rows<{ id: string; amount: string | number; paidAt: string; method: string; customer: Party; invoice: { invoiceNumber: string } | null }>(customerPayments.data)} kind="customer" />
          </Card>
          <Card title="Supplier payments" action={<button onClick={() => open('supplier-payment', { supplierId: '' })} className="text-xs font-semibold text-blue-700 hover:underline">+ Record</button>}>
            <PaymentList rows={rows<{ id: string; amount: string | number; paidAt: string; method: string; supplier: Party; bill: { billNumber: string } | null }>(supplierPayments.data)} kind="supplier" />
          </Card>
        </div>
      )}

      {modal && (
        <Modal
          wide={modal === 'invoice'}
          title={
            modal === 'invoice' ? 'New customer invoice'
              : modal === 'bill' ? 'New supplier bill'
              : modal === 'customer-payment' ? 'Record customer payment'
              : 'Record supplier payment'
          }
          subtitle={
            modal === 'invoice' ? 'Pick a delivered booking to use its freight amount. Due date follows the customer\'s credit days.'
              : modal === 'bill' ? 'Enter the vendor\'s bill. Tax is added on top of the subtotal.'
              : 'Payments are applied to the selected document and cannot exceed its balance.'
          }
          onClose={() => setModal(null)}
          footer={
            <>
              <button type="button" onClick={() => setModal(null)} className={ghostButton}>Cancel</button>
              <button type="submit" form="billing-form" disabled={saving} className={primaryButton}>{saving ? 'Saving…' : 'Save'}</button>
            </>
          }
        >
          <form id="billing-form" onSubmit={submit} className="space-y-5">
            {modal === 'invoice' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Delivered booking" className="sm:col-span-2">
                  <select value={form.bookingId ?? ''} onChange={(e) => set('bookingId', e.target.value)} className={inputClass}>
                    <option value="">Not linked to a booking</option>
                    {billable.map((b) => <option key={b.id} value={b.id}>{b.bookingNumber} · {b.customer.name} · {inr(Number(b.freightAmount))}</option>)}
                  </select>
                </Field>
                {!form.bookingId && (
                  <Field label="Customer *">
                    <select required value={form.customerId ?? ''} onChange={(e) => set('customerId', e.target.value)} className={inputClass}>
                      <option value="">Select…</option>
                      {rows<Party>(customers.data).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </Field>
                )}
                {!form.bookingId && (
                  <Field label="Amount before tax (₹) *">
                    <input required type="number" min={0.01} step="0.01" value={form.subtotal ?? ''} onChange={(e) => set('subtotal', e.target.value)} className={inputClass} />
                  </Field>
                )}
                <Field label="GST %">
                  <select value={form.taxPercent ?? '0'} onChange={(e) => set('taxPercent', e.target.value)} className={inputClass}>
                    <option value="0">No tax</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                  </select>
                </Field>
                <Field label="Notes">
                  <input value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} className={inputClass} />
                </Field>
              </div>
            )}

            {modal === 'bill' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Supplier *" className="sm:col-span-2">
                  <select required value={form.supplierId ?? ''} onChange={(e) => set('supplierId', e.target.value)} className={inputClass}>
                    <option value="">Select…</option>
                    {rows<Supplier>(suppliers.data).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </Field>
                <Field label="Bill number *"><input required value={form.billNumber ?? ''} onChange={(e) => set('billNumber', e.target.value)} className={inputClass} /></Field>
                <Field label="Due date *"><input required type="date" value={form.dueDate ?? ''} onChange={(e) => set('dueDate', e.target.value)} className={inputClass} /></Field>
                <Field label="Subtotal (₹) *"><input required type="number" min={0.01} step="0.01" value={form.subtotal ?? ''} onChange={(e) => set('subtotal', e.target.value)} className={inputClass} /></Field>
                <Field label="Tax %">
                  <select value={form.taxPercent ?? '0'} onChange={(e) => set('taxPercent', e.target.value)} className={inputClass}>
                    <option value="0">No tax</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option>
                  </select>
                </Field>
                <Field label="Description" className="sm:col-span-2"><input value={form.description ?? ''} onChange={(e) => set('description', e.target.value)} className={inputClass} /></Field>
              </div>
            )}

            {(modal === 'customer-payment' || modal === 'supplier-payment') && (
              <div className="grid gap-4 sm:grid-cols-2">
                {target ? (
                  <div className="rounded-xl bg-slate-50 p-4 text-sm sm:col-span-2">
                    <p className="text-xs text-slate-400">{modal === 'customer-payment' ? 'Invoice' : 'Bill'}</p>
                    <p className="font-semibold text-slate-900">{modal === 'customer-payment' ? (target as Invoice).invoiceNumber : (target as Bill).billNumber}</p>
                    <p className="mt-1 text-xs text-slate-500">Balance {inr(Number(target.total) - Number(target.paidAmount))}</p>
                  </div>
                ) : (
                  <Field label={modal === 'customer-payment' ? 'Customer *' : 'Supplier *'} className="sm:col-span-2">
                    <select required value={form.customerId ?? form.supplierId ?? ''} onChange={(e) => set(modal === 'customer-payment' ? 'customerId' : 'supplierId', e.target.value)} className={inputClass}>
                      <option value="">Select…</option>
                      {(modal === 'customer-payment' ? rows<Party>(customers.data) : rows<Supplier>(suppliers.data)).map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </Field>
                )}
                <Field label="Amount (₹) *"><input required type="number" min={0.01} step="0.01" value={form.amount ?? ''} onChange={(e) => set('amount', e.target.value)} className={inputClass} /></Field>
                <Field label="Method">
                  <select value={form.method ?? 'BANK_TRANSFER'} onChange={(e) => set('method', e.target.value)} className={inputClass}>
                    <option value="BANK_TRANSFER">Bank transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="CASH">Cash</option>
                    <option value="OTHER">Other</option>
                  </select>
                </Field>
                <Field label="Reference" className="sm:col-span-2"><input value={form.reference ?? ''} onChange={(e) => set('reference', e.target.value)} className={inputClass} /></Field>
              </div>
            )}

            {formError && <p className="text-sm text-red-600">{formError}</p>}
          </form>
        </Modal>
      )}
    </section>
  );
}

function PaymentList({
  rows: items,
  kind,
}: {
  rows: {
    id: string;
    amount: string | number;
    paidAt: string;
    method: string;
    customer?: Party;
    supplier?: Party;
    invoice?: { invoiceNumber: string } | null;
    bill?: { billNumber: string } | null;
  }[];
  kind: 'customer' | 'supplier';
}) {
  if (items.length === 0) return <EmptyState title="No payments yet" hint="Recorded payments will appear here." />;
  return (
    <ul className="divide-y divide-slate-100">
      {items.slice(0, 12).map((p) => {
        const party = kind === 'customer' ? p.customer?.name : p.supplier?.name;
        const doc = kind === 'customer' ? p.invoice?.invoiceNumber : p.bill?.billNumber;
        return (
          <li key={p.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{party}</p>
              <p className="mt-0.5 text-xs text-slate-400">{doc ?? 'Unallocated'} · {humanize(p.method.replaceAll('_', ' '))} · {shortDate(p.paidAt)}</p>
            </div>
            <p className={`whitespace-nowrap text-sm font-bold ${kind === 'customer' ? 'text-emerald-700' : 'text-slate-900'}`}>
              {kind === 'customer' ? '+' : '−'}{inr(Number(p.amount))}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
