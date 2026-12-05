'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, EmptyState, ErrorBanner, Modal, PageHeader, Skeleton, SvgIcon, headerButton, inputClass, primaryButton } from '@/components/ui';

type StaffRole = 'MANAGER' | 'ACCOUNTANT' | 'PARTNER';
type StaffUser = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  role: 'SUPER_ADMIN' | StaffRole;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  createdAt: string;
};

const roleOptions: { value: StaffRole; label: string }[] = [
  { value: 'MANAGER', label: 'Manager' },
  { value: 'ACCOUNTANT', label: 'Accountant' },
  { value: 'PARTNER', label: 'Partner' },
];

const emptyForm = { name: '', phone: '', email: '', role: 'MANAGER' as StaffRole };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/backend/${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    throw new Error(message ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export default function UsersClient() {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await api<StaffUser[]>('users'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function closeAdd() {
    setAddOpen(false);
    setForm(emptyForm);
    setFormError('');
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const created = await api<StaffUser>('users', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || undefined,
          role: form.role,
        }),
      });
      setUsers((prev) => [...prev, created]);
      closeAdd();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setSaving(false);
    }
  }

  async function patchUser(user: StaffUser, body: Partial<Pick<StaffUser, 'role' | 'status'>>) {
    setBusyId(user.id);
    setError('');
    try {
      const updated = await api<StaffUser>(`users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="ft-page-enter mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Settings"
        title="User Management"
        description="Create staff accounts and assign roles. Partners sign in to a separate portal and only see available vehicles and routes."
        icon={<SvgIcon paths={['M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z']} size={24} />}
        action={
          <button type="button" onClick={() => setAddOpen(true)} className={headerButton}>
            + Add user
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={load} />

      <Card>
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
          </div>
        ) : users.length === 0 ? (
          <EmptyState title="No staff users yet" hint="Add managers, accountants or partners to give them access." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {users.map((user) => {
              const isSuperAdmin = user.role === 'SUPER_ADMIN';
              const busy = busyId === user.id;
              return (
                <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-800">{user.name}</p>
                    <p className="text-xs text-slate-500">{user.phone}{user.email ? ` · ${user.email}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isSuperAdmin ? (
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">Super admin</span>
                    ) : (
                      <select
                        aria-label={`Role for ${user.name}`}
                        value={user.role}
                        disabled={busy}
                        onChange={(e) => patchUser(user, { role: e.target.value as StaffRole })}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700"
                      >
                        {roleOptions.map((r) => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        user.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {user.status === 'ACTIVE' ? 'Active' : 'Suspended'}
                    </span>
                    {!isSuperAdmin && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => patchUser(user, { status: user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' })}
                        className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
                      >
                        {user.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {addOpen && (
        <Modal
          onClose={closeAdd}
          title="Add user"
          footer={
            <button type="submit" form="add-user-form" disabled={saving} className={primaryButton}>
              {saving ? 'Adding…' : 'Add user'}
            </button>
          }
        >
          <form id="add-user-form" onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Full name</label>
              <input
                className={inputClass}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                minLength={2}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Mobile number</label>
              <input
                className={inputClass}
                inputMode="numeric"
                placeholder="10-digit mobile number"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Email (optional)</label>
              <input
                type="email"
                className={inputClass}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Role</label>
              <select
                className={inputClass}
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as StaffRole })}
              >
                {roleOptions.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
          </form>
        </Modal>
      )}
    </section>
  );
}
