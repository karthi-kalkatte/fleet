'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ErrorBanner, PageHeader, Paginator, SvgIcon, Tabs, headerButton, primaryButton, usePagination } from '@/components/ui';

type Admin = {
  id: string;
  name?: string;
  role: string;
};

type Expense = {
  id: string;
  tripId: string;
  submittedById: string;
  approvedById?: string | null;
  category: string;
  amount: number | string;
  currency: string;
  description?: string | null;
  receiptUrl?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
  trip: {
    id: string;
    tripNumber: string;
    startLocation: string;
    endLocation: string;
  };
  submittedBy: {
    id: string;
    name: string;
  };
  approvedBy?: {
    id: string;
    name: string;
  } | null;
};

type Filter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

type Group = 'ALL' | 'TRUCK' | 'TRIP' | 'FUEL';

const GROUP_CATEGORIES: Record<Exclude<Group, 'ALL'>, string[]> = {
  TRUCK: ['REPAIR', 'MAINTENANCE'],
  TRIP: ['TOLL', 'FOOD', 'LOADING', 'UNLOADING', 'PARKING', 'DRIVER_ADVANCE', 'OTHER'],
  FUEL: ['FUEL'],
};

const CATEGORY_CARDS: {
  key: Exclude<Group, 'ALL'>;
  title: string;
  desc: string;
  paths: string[];
  tile: string;
}[] = [
  {
    key: 'TRUCK',
    title: 'Truck expenses',
    desc: 'Repairs and maintenance for vehicles',
    paths: ['M3 7h12l3 4v7H3z', 'M15 7v4h3', 'M7 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z', 'M16 18a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z'],
    tile: 'from-blue-400 to-indigo-600',
  },
  {
    key: 'TRIP',
    title: 'Trip expenses',
    desc: 'Tolls, food, loading, parking and advances',
    paths: ['M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z', 'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],
    tile: 'from-emerald-400 to-teal-600',
  },
  {
    key: 'FUEL',
    title: 'Fuel',
    desc: 'Diesel and fuel purchases on trips',
    paths: ['M3 22V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17', 'M3 22h12', 'M15 10h2a2 2 0 0 1 2 2v5a1 1 0 0 0 2 0V7l-3-3'],
    tile: 'from-orange-400 to-amber-500',
  },
];

const monthKeyOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const sumAmount = (rows: Expense[]) => rows.reduce((total, e) => total + Number(e.amount), 0);

function buildMonthOptions() {
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return {
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    };
  });
}

function formatCurrency(amount: number | string, currency: string) {
  const value = Number(amount);

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency || 'INR',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function statusClasses(status: string) {
  switch (status) {
    case 'APPROVED':
      return 'bg-emerald-50 text-emerald-700';
    case 'REJECTED':
      return 'bg-red-50 text-red-700';
    default:
      return 'bg-amber-50 text-amber-700';
  }
}

export default function ExpensesClient({ user }: { user: Admin }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Expense | null>(null);
  const [rejecting, setRejecting] = useState<Expense | null>(null);
  const [reason, setReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [receiptLoading, setReceiptLoading] = useState(false);

  const canReview =
    user.role === 'SUPER_ADMIN' ||
    user.role === 'MANAGER' ||
    user.role === 'ACCOUNTANT';

  const loadExpenses = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);

    setError('');

    try {
      const response = await fetch('/api/backend/expenses', {
        cache: 'no-store',
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(payload?.message || 'Unable to load expenses.');
      }

      const rows = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
          ? payload.data
          : [];

      setExpenses(rows);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load expenses.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (!cancelled) void loadExpenses();
    });

    return () => {
      cancelled = true;
    };
  }, [loadExpenses]);

  const monthOptions = useMemo(() => buildMonthOptions(), []);
  const [month, setMonth] = useState(monthOptions[0].key);
  const [group, setGroup] = useState<Group>('ALL');

  const monthExpenses = useMemo(
    () => expenses.filter((e) => monthKeyOf(e.createdAt) === month),
    [expenses, month],
  );

  const monthSummary = useMemo(() => {
    const approved = monthExpenses.filter((e) => e.status === 'APPROVED');
    const pending = monthExpenses.filter((e) => e.status === 'PENDING');
    const rejected = monthExpenses.filter((e) => e.status === 'REJECTED');
    return {
      total: sumAmount(monthExpenses),
      count: monthExpenses.length,
      approved: sumAmount(approved),
      approvedCount: approved.length,
      pending: sumAmount(pending),
      pendingCount: pending.length,
      rejectedCount: rejected.length,
      rejected: sumAmount(rejected),
    };
  }, [monthExpenses]);

  const groupSummary = (key: Exclude<Group, 'ALL'>) => {
    const rows = monthExpenses.filter((e) => GROUP_CATEGORIES[key].includes(e.category));
    return {
      total: sumAmount(rows),
      count: rows.length,
      pendingCount: rows.filter((e) => e.status === 'PENDING').length,
    };
  };

  const groupExpenses = useMemo(
    () => (group === 'ALL' ? monthExpenses : monthExpenses.filter((e) => GROUP_CATEGORIES[group].includes(e.category))),
    [monthExpenses, group],
  );

  const statusCounts = useMemo(() => ({
    ALL: groupExpenses.length,
    PENDING: groupExpenses.filter((e) => e.status === 'PENDING').length,
    APPROVED: groupExpenses.filter((e) => e.status === 'APPROVED').length,
    REJECTED: groupExpenses.filter((e) => e.status === 'REJECTED').length,
  }), [groupExpenses]);

  const visibleExpenses = useMemo(() => {
    const term = search.trim().toLowerCase();

    return groupExpenses.filter((expense) => {
      const matchesFilter =
        filter === 'ALL' || expense.status === filter;

      const matchesSearch =
        !term ||
        expense.trip?.tripNumber?.toLowerCase().includes(term) ||
        expense.submittedBy?.name?.toLowerCase().includes(term) ||
        expense.category?.toLowerCase().includes(term) ||
        expense.description?.toLowerCase().includes(term) ||
        expense.status.toLowerCase().includes(term);

      return matchesFilter && matchesSearch;
    });
  }, [groupExpenses, filter, search]);

  const expPage = usePagination(visibleExpenses, 25);

  async function reviewExpense(
    expense: Expense,
    action: 'approve' | 'reject',
    rejectionReason?: string,
  ) {
    setActionLoading(true);
    setActionError('');

    try {
      const response = await fetch(
        `/api/backend/expenses/${expense.id}/${action}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          ...(action === 'reject'
            ? { body: JSON.stringify({ reason: rejectionReason }) }
            : {}),
        },
      );

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          payload?.message ||
            `Unable to ${action} this expense.`,
        );
      }

      setSelected(null);
      setRejecting(null);
      setReason('');
      await loadExpenses(true);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'The action failed.',
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function openReceipt(expense: Expense) {
    setReceiptLoading(true);
    setActionError('');

    try {
      const response = await fetch(
        `/api/backend/expenses/${expense.id}/receipt-url`,
        { cache: 'no-store' },
      );

      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload?.downloadUrl) {
        throw new Error(
          payload?.message || 'Unable to generate receipt link.',
        );
      }

      window.open(payload.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to open receipt.',
      );
    } finally {
      setReceiptLoading(false);
    }
  }

  return (
    <section className="ft-page-enter mx-auto max-w-[1500px] space-y-6 px-4 py-6 sm:px-7 lg:px-8">
      <PageHeader
        eyebrow="Finance"
        title="Expenses"
        description="Driver expense submissions by category, with review, receipts and reimbursement status."
        icon={<SvgIcon paths={['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M9 13h6', 'M9 17h4']} size={24} />}
        action={
          <button type="button" onClick={() => void loadExpenses(true)} disabled={refreshing} className={headerButton}>
            {refreshing ? 'Refreshing…' : '↻ Refresh'}
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={() => void loadExpenses()} />

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <label className="flex items-center gap-3">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Month</span>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              {monthOptions.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
          </label>
          <Link href="/dashboard/reports" className={primaryButton}>View report</Link>
        </div>

        <div className="grid grid-cols-2 divide-x divide-slate-100 lg:grid-cols-4">
          {[
            { label: 'Total this month', value: formatCurrency(monthSummary.total, 'INR'), hint: `${monthSummary.count} submissions`, cls: 'text-slate-900' },
            { label: 'Approved', value: formatCurrency(monthSummary.approved, 'INR'), hint: `${monthSummary.approvedCount} accepted`, cls: 'text-emerald-700' },
            { label: 'Pending review', value: formatCurrency(monthSummary.pending, 'INR'), hint: `${monthSummary.pendingCount} awaiting a decision`, cls: 'text-amber-700' },
            { label: 'Rejected', value: formatCurrency(monthSummary.rejected, 'INR'), hint: `${monthSummary.rejectedCount} declined`, cls: 'text-red-600' },
          ].map((tile) => (
            <div key={tile.label} className="px-6 py-4 text-center">
              <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">{tile.label}</p>
              <p className={`mt-1.5 text-2xl font-extrabold ${tile.cls}`}>{tile.value}</p>
              <p className="mt-0.5 text-[10px] text-slate-400">{tile.hint}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {CATEGORY_CARDS.map((card) => {
          const stats = groupSummary(card.key);
          const isSelected = group === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => { setGroup(isSelected ? 'ALL' : card.key); setFilter('ALL'); }}
              className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                isSelected ? 'border-blue-400 ring-2 ring-blue-200' : 'border-slate-200/80'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${card.tile} shadow-sm`}>
                  <SvgIcon paths={card.paths} size={26} className="text-white" />
                </div>
                <span className="text-right">
                  <span className="block text-2xl font-extrabold text-slate-900">{formatCurrency(stats.total, 'INR')}</span>
                  <span className="mt-0.5 block text-xs text-slate-400">{stats.count} this month</span>
                </span>
              </div>
              <p className="mt-5 font-bold text-slate-900">{card.title}</p>
              <p className="mt-1 text-xs text-slate-500">{card.desc}</p>
              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                <span className={stats.pendingCount > 0 ? 'font-semibold text-amber-700' : 'text-slate-400'}>
                  {stats.pendingCount > 0 ? `${stats.pendingCount} pending review` : 'Nothing pending'}
                </span>
                <span className={`font-bold ${isSelected ? 'text-blue-700' : 'text-slate-400 group-hover:text-blue-600'}`}>
                  {isSelected ? 'Showing ✕' : 'View expenses →'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div>
                <h2 className="font-bold text-slate-900">
                  {group === 'ALL' ? 'All expenses' : CATEGORY_CARDS.find((c) => c.key === group)?.title}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">{visibleExpenses.length} result(s) this month</p>
              </div>
              {group !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setGroup('ALL')}
                  className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200"
                >
                  Clear filter ✕
                </button>
              )}
            </div>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search driver, trip, category…"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-xs"
            />
          </div>

          <Tabs<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ALL', label: 'All', count: statusCounts.ALL },
              { value: 'PENDING', label: 'Pending', count: statusCounts.PENDING },
              { value: 'APPROVED', label: 'Approved', count: statusCounts.APPROVED },
              { value: 'REJECTED', label: 'Rejected', count: statusCounts.REJECTED },
            ]}
          />
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading expenses…</div>
        ) : visibleExpenses.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-semibold text-slate-700">No expenses found</p>
            <p className="mt-1 text-sm text-slate-400">
              {monthExpenses.length === 0 ? 'Nothing was submitted in this month.' : 'Try another category, status or search term.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                <tr>
                  <th className="px-6 py-3.5">Driver / Trip</th>
                  <th className="px-6 py-3.5">Category</th>
                  <th className="px-6 py-3.5">Amount</th>
                  <th className="px-6 py-3.5">Submitted</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expPage.slice.map((expense) => (
                  <tr key={expense.id} onClick={() => { setSelected(expense); setActionError(''); }} className="cursor-pointer transition hover:bg-blue-50/40">
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-slate-900">{expense.submittedBy?.name || 'Unknown driver'}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{expense.trip?.tripNumber || 'Unknown trip'}</p>
                    </td>
                    <td className="px-6 py-3.5">
                      <p className="font-medium capitalize text-slate-700">{expense.category.replaceAll('_', ' ').toLowerCase()}</p>
                      {expense.description && (
                        <p className="mt-0.5 max-w-xs truncate text-xs text-slate-400">{expense.description}</p>
                      )}
                    </td>
                    <td className="px-6 py-3.5 font-bold text-slate-900">{formatCurrency(expense.amount, expense.currency)}</td>
                    <td className="px-6 py-3.5 text-xs text-slate-500">{formatDate(expense.createdAt)}</td>
                    <td className="px-6 py-3.5">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClasses(expense.status)}`}>
                        {expense.status.toLowerCase()}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(expense);
                          setActionError('');
                        }}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        View details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Paginator page={expPage.page} totalPages={expPage.totalPages} total={expPage.total} pageSize={25} onPage={expPage.setPage} />
      </section>

        {selected && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
            <div className="my-auto w-full max-w-xl rounded-2xl bg-white shadow-2xl">
              <div className="flex items-start justify-between border-b border-slate-100 p-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Expense details
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900">
                    {formatCurrency(selected.amount, selected.currency)}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {selected.trip?.tripNumber}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(null);
                    setActionError('');
                  }}
                  className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100"
                  aria-label="Close details"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4 p-6">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-slate-400">Driver</p>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {selected.submittedBy?.name || 'Unknown'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Category</p>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {selected.category.replaceAll('_', ' ')}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Submitted</p>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {formatDate(selected.createdAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Status</p>
                    <span className={`mt-1 inline-block rounded-full px-3 py-1 text-xs font-semibold ${statusClasses(selected.status)}`}>
                      {selected.status}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase text-slate-400">
                    Trip route
                  </p>
                  <p className="mt-2 text-sm font-medium text-slate-800">
                    {selected.trip?.startLocation || '—'} → {selected.trip?.endLocation || '—'}
                  </p>
                </div>

                {selected.description && (
                  <div>
                    <p className="text-xs font-semibold text-slate-400">
                      Description
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                      {selected.description}
                    </p>
                  </div>
                )}

                {selected.rejectionReason && (
                  <div className="rounded-xl border border-red-100 bg-red-50 p-4">
                    <p className="text-xs font-semibold text-red-700">
                      Rejection reason
                    </p>
                    <p className="mt-1 text-sm text-red-700">
                      {selected.rejectionReason}
                    </p>
                  </div>
                )}

                {selected.receiptUrl && (
                  <button
                    type="button"
                    onClick={() => void openReceipt(selected)}
                    disabled={receiptLoading}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                  >
                    {receiptLoading ? 'Preparing receipt...' : '↗ View / download receipt'}
                  </button>
                )}

                {actionError && (
                  <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                    {actionError}
                  </div>
                )}

                {canReview && selected.status === 'PENDING' && (
                  <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => {
                        setRejecting(selected);
                        setReason('');
                        setActionError('');
                      }}
                      className="rounded-xl border border-red-200 px-5 py-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => void reviewExpense(selected, 'approve')}
                      className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {actionLoading ? 'Processing...' : 'Approve expense'}
                    </button>
                  </div>
                )}

                {selected.status === 'APPROVED' && selected.approvedBy && (
                  <p className="text-xs text-slate-500">
                    Approved by {selected.approvedBy.name}
                    {selected.approvedAt && ` · ${formatDate(selected.approvedAt)}`}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {rejecting && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <h2 className="text-lg font-bold text-slate-900">
                Reject expense
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Provide a reason. The driver will receive this explanation.
              </p>

              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={4}
                maxLength={500}
                placeholder="Enter rejection reason (minimum 3 characters)"
                className="mt-5 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
              />

              <div className="mt-1 text-right text-xs text-slate-400">
                {reason.trim().length}/500
              </div>

              {actionError && (
                <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  {actionError}
                </div>
              )}

              <div className="mt-5 flex justify-end gap-3">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => {
                    setRejecting(null);
                    setActionError('');
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={actionLoading || reason.trim().length < 3 || reason.trim().length > 500}
                  onClick={() =>
                    void reviewExpense(rejecting, 'reject', reason.trim())
                  }
                  className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {actionLoading ? 'Rejecting...' : 'Confirm rejection'}
                </button>
              </div>
            </div>
          </div>
        )}
    </section>
  );
}
