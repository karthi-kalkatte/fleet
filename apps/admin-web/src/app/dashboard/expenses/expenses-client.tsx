'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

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

const filters: Filter[] = ['ALL', 'PENDING', 'APPROVED', 'REJECTED'];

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

  const counts = useMemo(() => ({
    total: expenses.length,
    pending: expenses.filter((item) => item.status === 'PENDING').length,
    approved: expenses.filter((item) => item.status === 'APPROVED').length,
    rejected: expenses.filter((item) => item.status === 'REJECTED').length,
    pendingAmount: expenses
      .filter((item) => item.status === 'PENDING')
      .reduce((total, item) => total + Number(item.amount), 0),
  }), [expenses]);

  const visibleExpenses = useMemo(() => {
    const term = search.trim().toLowerCase();

    return expenses.filter((expense) => {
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
  }, [expenses, filter, search]);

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
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/dashboard"
              className="text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              ← Dashboard
            </Link>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
              Expense management
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Review driver expenses, receipts and reimbursement status.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadExpenses(true)}
            disabled={refreshing}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            {refreshing ? 'Refreshing...' : '↻ Refresh'}
          </button>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: 'Total expenses',
              value: counts.total.toString(),
              detail: 'All submissions',
            },
            {
              label: 'Pending review',
              value: counts.pending.toString(),
              detail: 'Awaiting a decision',
            },
            {
              label: 'Approved',
              value: counts.approved.toString(),
              detail: 'Accepted submissions',
            },
            {
              label: 'Pending amount',
              value: formatCurrency(counts.pendingAmount, 'INR'),
              detail: 'Amount awaiting review',
            },
          ].map((metric) => (
            <div
              key={metric.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <p className="text-sm font-medium text-slate-500">
                {metric.label}
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {metric.value}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {metric.detail}
              </p>
            </div>
          ))}
        </div>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900">
                  Expense submissions
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {visibleExpenses.length} result(s)
                </p>
              </div>

              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search driver, trip, category..."
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-xs"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {filters.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                    filter === item
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {item === 'ALL' ? 'All' : item}
                  {item === 'PENDING' && ` (${counts.pending})`}
                  {item === 'APPROVED' && ` (${counts.approved})`}
                  {item === 'REJECTED' && ` (${counts.rejected})`}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Loading expenses...
            </div>
          ) : visibleExpenses.length === 0 ? (
            <div className="p-12 text-center">
              <p className="font-semibold text-slate-700">
                No expenses found
              </p>
              <p className="mt-1 text-sm text-slate-400">
                Try another filter or search term.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-6 py-4 font-semibold">Driver / Trip</th>
                    <th className="px-6 py-4 font-semibold">Category</th>
                    <th className="px-6 py-4 font-semibold">Amount</th>
                    <th className="px-6 py-4 font-semibold">Submitted</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="px-6 py-4 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleExpenses.map((expense) => (
                    <tr key={expense.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-900">
                          {expense.submittedBy?.name || 'Unknown driver'}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {expense.trip?.tripNumber || 'Unknown trip'}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-medium text-slate-700">
                          {expense.category.replaceAll('_', ' ')}
                        </p>
                        {expense.description && (
                          <p className="mt-1 max-w-xs truncate text-xs text-slate-400">
                            {expense.description}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4 font-semibold text-slate-900">
                        {formatCurrency(expense.amount, expense.currency)}
                      </td>
                      <td className="px-6 py-4 text-slate-500">
                        {formatDate(expense.createdAt)}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${statusClasses(expense.status)}`}>
                          {expense.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(expense);
                            setActionError('');
                          }}
                          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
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
      </div>
    </main>
  );
}
