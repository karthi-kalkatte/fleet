'use client';

import { useMemo, useState } from 'react';
import { api, rows, useResource } from '@/lib/api';
import { inr, humanize } from '@/lib/format';
import { DataTable, EmptyState, ErrorBanner, Field, Modal, PageHeader, Paginator, Pill, SearchInput, Skeleton, StatTile, SvgIcon, inputClass, primaryButton, ghostButton, headerButton, usePagination } from '@/components/ui';

type Supplier = {
  id: string;
  name: string;
  category: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  gstin: string | null;
  pan: string | null;
  vendorCode: string | null;
  bankName: string | null;
  bankAccount: string | null;
  bankIfsc: string | null;
  linkedUserId: string | null;
  creditDays: number;
  openingBalance: string | number;
  status: 'ACTIVE' | 'INACTIVE';
  payable: number;
};

type Form = {
  name: string;
  category: string;
  vendorCode: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
  pan: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
  creditDays: string;
  openingBalance: string;
  status: 'ACTIVE' | 'INACTIVE';
};

const blank: Form = {
  name: '', category: '', vendorCode: '', contactPerson: '', phone: '', email: '',
  address: '', city: '', state: '', pincode: '', gstin: '', pan: '',
  bankName: '', bankAccount: '', bankIfsc: '',
  creditDays: '30', openingBalance: '0', status: 'ACTIVE',
};

const CATEGORIES = ['Fuel', 'Tyres', 'Spares & repairs', 'Insurance', 'Tolls & permits', 'Other'];

export default function SuppliersClient({ canEdit }: { canEdit: boolean }) {
  const { data, error, loading, reload } = useResource<Supplier[]>('suppliers');
  const suppliers = useMemo(() => rows<Supplier>(data), [data]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [portalName, setPortalName] = useState('');
  const [portalPhone, setPortalPhone] = useState('');
  const [portalError, setPortalError] = useState('');
  const [portalSaving, setPortalSaving] = useState(false);

  const filtered = suppliers.filter((s) =>
    `${s.name} ${s.category ?? ''} ${s.city ?? ''}`.toLowerCase().includes(query.toLowerCase()),
  );
  const supplierPage = usePagination(filtered, 25);
  const totalPayable = suppliers.reduce((sum, s) => sum + s.payable, 0);

  function openEdit(s: Supplier) {
    setForm({
      name: s.name,
      category: s.category ?? '',
      vendorCode: s.vendorCode ?? '',
      contactPerson: s.contactPerson ?? '',
      phone: s.phone ?? '',
      email: s.email ?? '',
      address: s.address ?? '',
      city: s.city ?? '',
      state: s.state ?? '',
      pincode: s.pincode ?? '',
      gstin: s.gstin ?? '',
      pan: s.pan ?? '',
      bankName: s.bankName ?? '',
      bankAccount: s.bankAccount ?? '',
      bankIfsc: s.bankIfsc ?? '',
      creditDays: String(s.creditDays),
      openingBalance: String(s.openingBalance),
      status: s.status,
    });
    setFormError('');
    setPortalError('');
    setPortalName(s.name);
    setPortalPhone(s.phone ?? '');
    setEditing(s);
  }

  async function createPortalLogin() {
    if (!editing || editing === 'new') return;
    setPortalSaving(true);
    setPortalError('');
    try {
      await api(`suppliers/${(editing as Supplier).id}/portal-user`, 'POST', {
        name: portalName.trim(),
        phone: portalPhone.trim(),
      });
      setEditing(null);
      reload();
    } catch (err) {
      setPortalError(err instanceof Error ? err.message : 'Could not create vendor login.');
    } finally {
      setPortalSaving(false);
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    const clean = (v: string) => (v.trim() === '' ? undefined : v.trim());
    const payload = {
      name: form.name.trim(),
      category: clean(form.category),
      contactPerson: clean(form.contactPerson),
      phone: clean(form.phone),
      email: clean(form.email),
      vendorCode: clean(form.vendorCode)?.toUpperCase(),
      address: clean(form.address),
      city: clean(form.city),
      state: clean(form.state),
      pincode: clean(form.pincode),
      gstin: clean(form.gstin)?.toUpperCase(),
      pan: clean(form.pan)?.toUpperCase(),
      bankName: clean(form.bankName),
      bankAccount: clean(form.bankAccount),
      bankIfsc: clean(form.bankIfsc)?.toUpperCase(),
      creditDays: Number(form.creditDays || 0),
      openingBalance: Number(form.openingBalance || 0),
      status: form.status,
    };
    try {
      if (editing === 'new') await api('suppliers', 'POST', payload);
      else if (editing) await api(`suppliers/${(editing as Supplier).id}`, 'PATCH', payload);
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save supplier.');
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
        title="Suppliers"
        description="Fuel pumps, tyre shops, workshops and other vendors you pay."
        icon={<SvgIcon paths={["M3 7l9-4 9 4v10l-9 4-9-4z", "M3 7l9 4 9-4", "M12 11v10"]} size={24} />}
        action={canEdit && (
          <button onClick={() => { setForm(blank); setFormError(''); setEditing('new'); }} className={headerButton}>
            + Add supplier
          </button>
        )}
      />

      <ErrorBanner message={error} onRetry={reload} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Suppliers"
          value={suppliers.length}
          hint={`${suppliers.filter((s) => s.status === 'ACTIVE').length} active`}
          icon={<SvgIcon paths={["M3 7l9-4 9 4v10l-9 4-9-4z", "M3 7l9 4 9-4", "M12 11v10"]} />}
        />
        <StatTile
          label="Total payable"
          value={inr(totalPayable)}
          tone="red"
          hint="Bills minus payments"
          icon={<SvgIcon paths={["M3 6h18v13H3z", "M3 10h18", "M7 15h3", "M17 15h1"]} />}
        />
        <StatTile
          label="Suppliers to pay"
          value={suppliers.filter((s) => s.payable > 0).length}
          tone="amber"
          hint="With an open balance"
          icon={<SvgIcon paths={["M12 9v4", "M12 17h.01", "M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0z"]} />}
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search name, category or city"
            className="w-full max-w-sm"
          />
          <span className="text-xs text-slate-400">{filtered.length} shown</span>
        </div>

        {loading ? (
          <div className="space-y-3 p-6">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : filtered.length === 0 ? (
          <EmptyState title={suppliers.length ? 'No matches' : 'No suppliers yet'} hint={suppliers.length ? 'Try another search.' : 'Add the vendors you pay for fuel, tyres and repairs.'} />
        ) : (
          <DataTable head={['Supplier', 'Category', 'Contact', 'Terms', 'Payable', 'Status']}>
            {supplierPage.slice.map((s) => (
              <tr key={s.id} onClick={() => canEdit && openEdit(s)} className={`transition hover:bg-slate-50/70 ${canEdit ? 'cursor-pointer' : ''}`}>
                <td className="px-5 py-4 sm:pl-6">
                  <p className="font-semibold text-slate-900">{s.name}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{[s.city, s.gstin].filter(Boolean).join(' · ') || '—'}</p>
                </td>
                <td className="px-5 py-4">{s.category ? <Pill tone="violet">{s.category}</Pill> : <span className="text-slate-400">—</span>}</td>
                <td className="px-5 py-4">
                  <p className="text-slate-700">{s.contactPerson ?? '—'}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{s.phone ?? ''}</p>
                </td>
                <td className="px-5 py-4 text-slate-600">{s.creditDays} days</td>
                <td className="px-5 py-4">
                  <span className={`font-bold ${s.payable > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{inr(s.payable)}</span>
                </td>
                <td className="px-5 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <Pill tone={s.status === 'ACTIVE' ? 'green' : 'slate'}>{humanize(s.status)}</Pill>
                    {canEdit && <button onClick={(e) => { e.stopPropagation(); openEdit(s); }} className="text-xs font-semibold text-blue-700 hover:underline">Edit</button>}
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
        <Paginator page={supplierPage.page} totalPages={supplierPage.totalPages} total={supplierPage.total} pageSize={25} onPage={supplierPage.setPage} />
      </div>

      {editing && (
        <Modal
          wide
          title={editing === 'new' ? 'Add supplier' : 'Edit supplier'}
          subtitle="Record vendors so their bills and payments can be tracked."
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" onClick={() => setEditing(null)} className={ghostButton}>Cancel</button>
              <button type="submit" form="supplier-form" disabled={saving} className={primaryButton}>{saving ? 'Saving…' : 'Save supplier'}</button>
            </>
          }
        >
          <form id="supplier-form" onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Supplier name *" className="sm:col-span-2">
                <input required maxLength={160} value={form.name} onChange={set('name')} className={inputClass} />
              </Field>
              <Field label="Category">
                <select value={form.category} onChange={set('category')} className={inputClass}>
                  <option value="">Select…</option>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Vendor code"><input maxLength={30} value={form.vendorCode} onChange={set('vendorCode')} className={inputClass} /></Field>
              <Field label="Contact person"><input value={form.contactPerson} onChange={set('contactPerson')} className={inputClass} /></Field>
              <Field label="Phone"><input value={form.phone} onChange={set('phone')} className={inputClass} /></Field>
              <Field label="Email"><input type="email" value={form.email} onChange={set('email')} className={inputClass} /></Field>
              <Field label="Address" className="sm:col-span-2"><input maxLength={300} value={form.address} onChange={set('address')} className={inputClass} /></Field>
              <Field label="City"><input value={form.city} onChange={set('city')} className={inputClass} /></Field>
              <Field label="State"><input value={form.state} onChange={set('state')} className={inputClass} /></Field>
              <Field label="Pincode"><input maxLength={10} value={form.pincode} onChange={set('pincode')} className={inputClass} /></Field>
              <Field label="GSTIN"><input maxLength={20} value={form.gstin} onChange={set('gstin')} className={inputClass} /></Field>
              <Field label="PAN"><input maxLength={10} value={form.pan} onChange={set('pan')} className={inputClass} /></Field>
              <Field label="Bank name"><input value={form.bankName} onChange={set('bankName')} className={inputClass} /></Field>
              <Field label="Account number"><input value={form.bankAccount} onChange={set('bankAccount')} className={inputClass} /></Field>
              <Field label="IFSC"><input maxLength={20} value={form.bankIfsc} onChange={set('bankIfsc')} className={inputClass} /></Field>
              <Field label="Payment terms (days)">
                <input type="number" min={0} max={365} value={form.creditDays} onChange={set('creditDays')} className={inputClass} />
              </Field>
              <Field label="Opening payable (₹)">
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
          {editing !== 'new' && (
            <div className="mt-6 rounded-lg border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-800">Vendor portal login</p>
              {(editing as Supplier).linkedUserId ? (
                <p className="mt-1 text-sm text-emerald-600">Active. The vendor signs in at /login with this vendor&apos;s mobile number.</p>
              ) : (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Contact name"><input value={portalName} onChange={(e) => setPortalName(e.target.value)} className={inputClass} /></Field>
                  <Field label="Login mobile number"><input value={portalPhone} onChange={(e) => setPortalPhone(e.target.value)} className={inputClass} /></Field>
                  <div className="sm:col-span-2 flex items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">Vendors sign in with OTP on this mobile number.</p>
                    <button type="button" onClick={createPortalLogin} disabled={portalSaving || !portalName.trim() || !portalPhone.trim()} className={primaryButton}>
                      {portalSaving ? 'Creating…' : 'Create vendor login'}
                    </button>
                  </div>
                  {portalError && <p className="sm:col-span-2 text-sm text-red-600">{portalError}</p>}
                </div>
              )}
            </div>
          )}
        </Modal>
      )}
    </section>
  );
}
