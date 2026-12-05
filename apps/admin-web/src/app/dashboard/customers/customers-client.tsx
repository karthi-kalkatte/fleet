'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { api, rows, useResource } from '@/lib/api';
import { inr, humanize } from '@/lib/format';
import { DataTable, EmptyState, ErrorBanner, Field, Modal, PageHeader, Paginator, Pill, SearchInput, Skeleton, StatTile, SvgIcon, inputClass, primaryButton, ghostButton, headerButton, usePagination } from '@/components/ui';

type Customer = {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  gstin: string | null;
  pan: string | null;
  creditDays: number;
  openingBalance: string | number;
  status: 'ACTIVE' | 'INACTIVE';
  outstanding: number;
  bookingCount: number;
};

type Form = {
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
  pan: string;
  address: string;
  creditDays: string;
  openingBalance: string;
  status: 'ACTIVE' | 'INACTIVE';
};

const blank: Form = {
  name: '', contactPerson: '', phone: '', email: '', city: '', state: '', pincode: '',
  gstin: '', pan: '', address: '', creditDays: '30', openingBalance: '0', status: 'ACTIVE',
};

function toPayload(form: Form) {
  const clean = (v: string) => (v.trim() === '' ? undefined : v.trim());
  return {
    name: form.name.trim(),
    contactPerson: clean(form.contactPerson),
    phone: clean(form.phone),
    email: clean(form.email),
    city: clean(form.city),
    state: clean(form.state),
    pincode: clean(form.pincode),
    gstin: clean(form.gstin)?.toUpperCase(),
    pan: clean(form.pan)?.toUpperCase(),
    address: clean(form.address),
    creditDays: Number(form.creditDays || 0),
    openingBalance: Number(form.openingBalance || 0),
    status: form.status,
  };
}

export default function CustomersClient({ canEdit }: { canEdit: boolean }) {
  const { data, error, loading, reload } = useResource<Customer[]>('customers');
  const customers = useMemo(() => rows<Customer>(data), [data]);
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const filtered = customers.filter((c) =>
    `${c.name} ${c.city ?? ''} ${c.phone ?? ''} ${c.gstin ?? ''}`.toLowerCase().includes(query.toLowerCase()),
  );
  const customerPage = usePagination(filtered, 25);
  const totalOutstanding = customers.reduce((sum, c) => sum + c.outstanding, 0);
  const overdueCustomers = customers.filter((c) => c.outstanding > 0).length;

  function openNew() {
    setForm(blank);
    setFormError('');
    setEditing('new');
  }

  function openEdit(c: Customer) {
    setForm({
      name: c.name,
      contactPerson: c.contactPerson ?? '',
      phone: c.phone ?? '',
      email: c.email ?? '',
      city: c.city ?? '',
      state: c.state ?? '',
      pincode: c.pincode ?? '',
      gstin: c.gstin ?? '',
      pan: c.pan ?? '',
      address: c.address ?? '',
      creditDays: String(c.creditDays),
      openingBalance: String(c.openingBalance),
      status: c.status,
    });
    setFormError('');
    setEditing(c);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = toPayload(form);
      if (editing === 'new') await api('customers', 'POST', payload);
      else if (editing) await api(`customers/${(editing as Customer).id}`, 'PATCH', payload);
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save customer.');
    } finally {
      setSaving(false);
    }
  }

  const set = (key: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <section className="ft-page-enter mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Commercial"
        title="Customers"
        description="Every consignor you bill, with credit terms and what they still owe you."
        icon={<SvgIcon paths={["M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2", "M9 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0", "M23 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"]} size={24} />}
        action={canEdit && (
          <button onClick={openNew} className={headerButton}>+ Add customer</button>
        )}
      />

      <ErrorBanner message={error} onRetry={reload} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Customers"
          value={customers.length}
          hint={`${customers.filter((c) => c.status === 'ACTIVE').length} active`}
          icon={<SvgIcon paths={["M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8", "M22 21v-2a4 4 0 0 0-3-3.9", "M16 3.1a4 4 0 0 1 0 7.8"]} />}
        />
        <StatTile
          label="Total outstanding"
          value={inr(totalOutstanding)}
          tone="amber"
          hint="Invoices minus payments"
          icon={<SvgIcon paths={["M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"]} />}
        />
        <StatTile
          label="Customers owing"
          value={overdueCustomers}
          tone="red"
          hint="With an open balance"
          icon={<SvgIcon paths={["M12 9v4", "M12 17h.01", "M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0z"]} />}
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search name, city, phone or GSTIN"
            className="w-full max-w-sm"
          />
          <span className="text-xs text-slate-400">{filtered.length} shown</span>
        </div>

        {loading ? (
          <div className="space-y-3 p-6">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : filtered.length === 0 ? (
          <EmptyState title={customers.length ? 'No matches' : 'No customers yet'} hint={customers.length ? 'Try another search.' : 'Add your first customer to start booking trips.'} />
        ) : (
          <DataTable head={['Customer', 'Contact', 'Credit', 'Bookings', 'Outstanding', 'Status']}>
            {customerPage.slice.map((c) => (
              <tr key={c.id} onClick={() => router.push(`/dashboard/customers/${c.id}`)} className="cursor-pointer transition hover:bg-blue-50/40">
                <td className="px-5 py-4 sm:pl-6">
                  <Link href={`/dashboard/customers/${c.id}`} className="font-semibold text-slate-900 hover:text-blue-700 hover:underline">{c.name}</Link>
                  <p className="mt-0.5 text-xs text-slate-400">{[c.city, c.gstin].filter(Boolean).join(' · ') || '—'}</p>
                </td>
                <td className="px-5 py-4">
                  <p className="text-slate-700">{c.contactPerson ?? '—'}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{c.phone ?? ''}</p>
                </td>
                <td className="px-5 py-4 text-slate-600">{c.creditDays} days</td>
                <td className="px-5 py-4 text-slate-600">{c.bookingCount}</td>
                <td className="px-5 py-4">
                  <span className={`font-bold ${c.outstanding > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>{inr(c.outstanding)}</span>
                </td>
                <td className="px-5 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <Pill tone={c.status === 'ACTIVE' ? 'green' : 'slate'}>{humanize(c.status)}</Pill>
                    {canEdit && (
                      <button onClick={(e) => { e.stopPropagation(); openEdit(c); }} className="text-xs font-semibold text-blue-700 hover:underline">Edit</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
        <Paginator page={customerPage.page} totalPages={customerPage.totalPages} total={customerPage.total} pageSize={25} onPage={customerPage.setPage} />
      </div>

      {editing && (
        <Modal
          wide
          title={editing === 'new' ? 'Add customer' : 'Edit customer'}
          subtitle="Credit days set the default due date on new invoices."
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" onClick={() => setEditing(null)} className={ghostButton}>Cancel</button>
              <button type="submit" form="customer-form" disabled={saving} className={primaryButton}>{saving ? 'Saving…' : 'Save customer'}</button>
            </>
          }
        >
          <form id="customer-form" onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Company name *" className="sm:col-span-2">
                <input required maxLength={160} value={form.name} onChange={set('name')} className={inputClass} />
              </Field>
              <Field label="Contact person"><input value={form.contactPerson} onChange={set('contactPerson')} className={inputClass} /></Field>
              <Field label="Phone"><input value={form.phone} onChange={set('phone')} className={inputClass} /></Field>
              <Field label="Email"><input type="email" value={form.email} onChange={set('email')} className={inputClass} /></Field>
              <Field label="Address" className="sm:col-span-2"><input maxLength={300} value={form.address} onChange={set('address')} className={inputClass} /></Field>
              <Field label="City"><input value={form.city} onChange={set('city')} className={inputClass} /></Field>
              <Field label="State"><input value={form.state} onChange={set('state')} className={inputClass} /></Field>
              <Field label="Pincode"><input maxLength={10} value={form.pincode} onChange={set('pincode')} className={inputClass} /></Field>
              <Field label="GSTIN"><input maxLength={20} value={form.gstin} onChange={set('gstin')} className={inputClass} /></Field>
              <Field label="PAN"><input maxLength={10} value={form.pan} onChange={set('pan')} className={inputClass} /></Field>
              <Field label="Credit days">
                <input type="number" min={0} max={365} value={form.creditDays} onChange={set('creditDays')} className={inputClass} />
              </Field>
              <Field label="Opening balance (₹)">
                <input type="number" step="0.01" value={form.openingBalance} onChange={set('openingBalance')} className={inputClass} />
              </Field>
              <Field label="Status">
                <select value={form.status} onChange={set('status')} className={inputClass}>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </Field>
            </div>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
          </form>
        </Modal>
      )}
    </section>
  );
}
