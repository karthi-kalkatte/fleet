'use client';

import { useMemo, useState } from 'react';
import { api, rows, useResource } from '@/lib/api';
import { humanize, shortDate, toLocalInput } from '@/lib/format';
import {
  Card, DataTable, EmptyState, ErrorBanner, Field, Modal, PageHeader, Paginator, Pill, Skeleton, StatTile, SvgIcon, Tabs, Tone,
  inputClass, primaryButton, ghostButton, headerButton, usePagination,
} from '@/components/ui';

type Vehicle = { id: string; registrationNumber: string; make: string | null; model: string | null };
type Doc = {
  id: string;
  type: string;
  documentNumber: string | null;
  issueDate: string | null;
  expiryDate: string;
  notes: string | null;
  daysToExpiry: number;
  vehicle: Vehicle;
};

const DOC_TYPES = [
  { value: 'RC', label: 'Registration (RC)' },
  { value: 'INSURANCE', label: 'Insurance' },
  { value: 'PERMIT', label: 'National permit' },
  { value: 'FITNESS', label: 'Fitness certificate' },
  { value: 'PUC', label: 'Pollution (PUC)' },
  { value: 'ROAD_TAX', label: 'Road tax' },
  { value: 'OTHER', label: 'Other' },
];

/** Traffic-light status: always paired with a text label, never colour alone. */
function urgency(days: number): { tone: Tone; label: string } {
  if (days < 0) return { tone: 'red', label: `Expired ${Math.abs(days)}d ago` };
  if (days <= 30) return { tone: 'amber', label: `Expires in ${days}d` };
  return { tone: 'green', label: `Valid · ${days}d` };
}

export default function DocumentsClient() {
  const docs = useResource<Doc[]>('vehicle-documents');
  const vehicles = useResource<Vehicle[]>('vehicles');
  const [filter, setFilter] = useState<'all' | 'attention'>('attention');
  const [editing, setEditing] = useState<Doc | 'new' | null>(null);
  const [form, setForm] = useState({ vehicleId: '', type: 'INSURANCE', documentNumber: '', issueDate: '', expiryDate: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const all = useMemo(() => rows<Doc>(docs.data), [docs.data]);
  const expired = all.filter((d) => d.daysToExpiry < 0).length;
  const soon = all.filter((d) => d.daysToExpiry >= 0 && d.daysToExpiry <= 30).length;
  const shown = filter === 'attention' ? all.filter((d) => d.daysToExpiry <= 30) : all;
  const docPage = usePagination(shown, 25);
  const typeLabel = (t: string) => DOC_TYPES.find((x) => x.value === t)?.label ?? humanize(t);

  function openNew() {
    setForm({ vehicleId: '', type: 'INSURANCE', documentNumber: '', issueDate: '', expiryDate: '', notes: '' });
    setFormError('');
    setEditing('new');
  }

  function openEdit(d: Doc) {
    setForm({
      vehicleId: d.vehicle.id,
      type: d.type,
      documentNumber: d.documentNumber ?? '',
      issueDate: d.issueDate ? toLocalInput(new Date(d.issueDate), false) : '',
      expiryDate: toLocalInput(new Date(d.expiryDate), false),
      notes: d.notes ?? '',
    });
    setFormError('');
    setEditing(d);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    const payload = {
      vehicleId: form.vehicleId,
      type: form.type,
      documentNumber: form.documentNumber.trim() || undefined,
      issueDate: form.issueDate ? new Date(form.issueDate).toISOString() : undefined,
      expiryDate: new Date(form.expiryDate).toISOString(),
      notes: form.notes.trim() || undefined,
    };
    try {
      if (editing === 'new') await api('vehicle-documents', 'POST', payload);
      else if (editing) await api(`vehicle-documents/${editing.id}`, 'PATCH', payload);
      setEditing(null);
      docs.reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save document.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(d: Doc) {
    if (!window.confirm(`Delete this ${typeLabel(d.type)} record for ${d.vehicle.registrationNumber}?`)) return;
    try {
      await api(`vehicle-documents/${d.id}`, 'DELETE');
      docs.reload();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Could not delete.');
    }
  }

  return (
    <section className="ft-page-enter mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Compliance"
        title="Vehicle documents"
        description="RC, insurance, permits, fitness and PUC for every vehicle, with expiry tracking so nothing lapses."
        icon={<SvgIcon paths={["M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z", "M14 3v6h6", "M8 13h8", "M8 17h5"]} size={24} />}
        action={<button onClick={openNew} className={headerButton}>+ Add document</button>}
      />

      <ErrorBanner message={docs.error} onRetry={docs.reload} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Expired"
          value={expired}
          tone="red"
          hint="Renew immediately"
          icon={<SvgIcon paths={["M12 9v4", "M12 17h.01", "M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0z"]} />}
        />
        <StatTile
          label="Expiring soon"
          value={soon}
          tone="amber"
          hint="Within 30 days — plan renewal"
          icon={<SvgIcon paths={["M8 2v4", "M16 2v4", "M3 10h18", "M5 4h14a2 2 0 0 1 2 2v13H3V6a2 2 0 0 1 2-2Z"]} />}
        />
        <StatTile
          label="Tracked documents"
          value={all.length}
          hint={`${rows<Vehicle>(vehicles.data).length} vehicles monitored`}
          icon={<SvgIcon paths={["M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z", "M14 3v6h6", "M8 13h8", "M8 17h5"]} />}
        />
      </div>

      <Card className="overflow-hidden" bodyClass="">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
          <Tabs
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'attention', label: 'Needs attention' },
              { value: 'all', label: 'All documents' },
            ]}
          />
        </div>

        {docs.loading ? (
          <div className="space-y-3 p-6">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : shown.length === 0 ? (
          <EmptyState
            title={all.length ? 'Nothing needs attention' : 'No documents yet'}
            hint={all.length ? 'Every tracked document is valid for more than 30 days.' : 'Add the RC, insurance and permits for each vehicle.'}
          />
        ) : (
          <DataTable head={['Vehicle', 'Document', 'Number', 'Expiry', 'Status', '']}>
            {docPage.slice.map((d) => {
              const u = urgency(d.daysToExpiry);
              return (
                <tr key={d.id} onClick={() => openEdit(d)} className="cursor-pointer transition hover:bg-slate-50/70">
                  <td className="px-5 py-4 sm:pl-6">
                    <p className="font-semibold text-slate-900">{d.vehicle.registrationNumber}</p>
                    <p className="mt-0.5 text-xs text-slate-400">{[d.vehicle.make, d.vehicle.model].filter(Boolean).join(' ') || '—'}</p>
                  </td>
                  <td className="px-5 py-4 text-slate-800">{typeLabel(d.type)}</td>
                  <td className="px-5 py-4 font-mono text-xs text-slate-600">{d.documentNumber ?? '—'}</td>
                  <td className="px-5 py-4 text-slate-700">{shortDate(d.expiryDate)}</td>
                  <td className="px-5 py-4"><Pill tone={u.tone}>{u.label}</Pill></td>
                  <td className="whitespace-nowrap px-5 py-4 text-right text-xs font-semibold">
                    <button onClick={(e) => { e.stopPropagation(); openEdit(d); }} className="text-blue-700 hover:underline">Edit</button>
                    <button onClick={(e) => { e.stopPropagation(); void remove(d); }} className="ml-3 text-rose-600 hover:underline">Delete</button>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}
        <Paginator page={docPage.page} totalPages={docPage.totalPages} total={docPage.total} pageSize={25} onPage={docPage.setPage} />
      </Card>

      {editing && (
        <Modal
          title={editing === 'new' ? 'Add vehicle document' : 'Edit vehicle document'}
          subtitle="Set the expiry date. Alerts appear 30 days before it."
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" onClick={() => setEditing(null)} className={ghostButton}>Cancel</button>
              <button type="submit" form="doc-form" disabled={saving} className={primaryButton}>{saving ? 'Saving…' : 'Save document'}</button>
            </>
          }
        >
          <form id="doc-form" onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Vehicle *" className="sm:col-span-2">
                <select required value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })} className={inputClass}>
                  <option value="">Select vehicle…</option>
                  {rows<Vehicle>(vehicles.data).map((v) => <option key={v.id} value={v.id}>{v.registrationNumber}</option>)}
                </select>
              </Field>
              <Field label="Document type *">
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={inputClass}>
                  {DOC_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </Field>
              <Field label="Document number">
                <input maxLength={80} value={form.documentNumber} onChange={(e) => setForm({ ...form, documentNumber: e.target.value })} className={inputClass} />
              </Field>
              <Field label="Issue date">
                <input type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} className={inputClass} />
              </Field>
              <Field label="Expiry date *">
                <input required type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className={inputClass} />
              </Field>
              <Field label="Notes" className="sm:col-span-2">
                <input maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inputClass} />
              </Field>
            </div>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
          </form>
        </Modal>
      )}
    </section>
  );
}
