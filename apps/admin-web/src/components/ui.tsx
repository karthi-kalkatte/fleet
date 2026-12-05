'use client';

import { useEffect, useState } from 'react';

// ─── Buttons ──────────────────────────────────────────────────────────────────

export const inputClass =
  'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

export const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50';

export const ghostButton =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50';

export const dangerButton =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-rose-600/20 transition hover:bg-rose-700 active:scale-[0.98] disabled:opacity-50';

/** Use inside a dark PageHeader */
export const headerButton =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/15 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-[0.98] disabled:opacity-50';

// ─── Pill / badge ─────────────────────────────────────────────────────────────

const tones = {
  green:  'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  blue:   'bg-blue-50   text-blue-700   ring-blue-600/15',
  amber:  'bg-amber-50  text-amber-700  ring-amber-600/20',
  red:    'bg-red-50    text-red-700    ring-red-600/15',
  slate:  'bg-slate-100 text-slate-600  ring-slate-500/10',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/15',
  orange: 'bg-orange-50 text-orange-700 ring-orange-600/15',
} as const;

const toneDots: Record<keyof typeof tones, string> = {
  green:  'bg-emerald-500',
  blue:   'bg-blue-500',
  amber:  'bg-amber-500',
  red:    'bg-red-500',
  slate:  'bg-slate-400',
  violet: 'bg-violet-500',
  orange: 'bg-orange-500',
};

export type Tone = keyof typeof tones;

export function Pill({
  tone = 'slate',
  dot = false,
  children,
}: {
  tone?: Tone;
  dot?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${tones[tone]}`}>
      {dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${toneDots[tone]}`} />}
      {children}
    </span>
  );
}

// ─── Page header — dark hero ──────────────────────────────────────────────────

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
  icon,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0d1e35] via-[#162e55] to-[#1a3870] p-6 text-white shadow-xl sm:p-8">
      {/* decorative */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full border-[40px] border-white/[0.04]" />
      <div className="pointer-events-none absolute -bottom-24 right-1/4 h-56 w-56 rounded-full bg-blue-400/[0.08] blur-3xl" />
      <div className="pointer-events-none absolute left-0 top-0 h-full w-1 bg-gradient-to-b from-blue-400/60 via-blue-500/30 to-transparent" />

      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          {icon && (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/[0.15] bg-white/[0.1] text-white shadow-lg backdrop-blur-sm">
              {icon}
            </div>
          )}
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-blue-200">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
              {eyebrow}
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">{title}</h1>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-300/80">{description}</p>
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </div>
  );
}

// ─── Stat tile / KPI card ─────────────────────────────────────────────────────

const tileConfig = {
  blue: {
    icon:   'bg-blue-100   text-blue-600',
    border: 'border-blue-100',
    value:  'text-blue-700',
    bar:    'bg-blue-500',
  },
  green: {
    icon:   'bg-emerald-100 text-emerald-600',
    border: 'border-emerald-100',
    value:  'text-emerald-700',
    bar:    'bg-emerald-500',
  },
  amber: {
    icon:   'bg-amber-100  text-amber-600',
    border: 'border-amber-100',
    value:  'text-amber-700',
    bar:    'bg-amber-500',
  },
  red: {
    icon:   'bg-rose-100   text-rose-600',
    border: 'border-rose-100',
    value:  'text-rose-700',
    bar:    'bg-rose-500',
  },
  violet: {
    icon:   'bg-violet-100 text-violet-600',
    border: 'border-violet-100',
    value:  'text-violet-700',
    bar:    'bg-violet-500',
  },
} as const;

export function StatTile({
  label,
  value,
  hint,
  tone = 'blue',
  icon,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: keyof typeof tileConfig;
  icon?: React.ReactNode;
}) {
  const cfg = tileConfig[tone];
  return (
    <div className={`group relative flex items-center gap-4 overflow-hidden rounded-2xl border bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${cfg.border}`}>
      {/* left accent bar */}
      <div className={`absolute inset-y-0 left-0 w-1 ${cfg.bar}`} />

      {icon && (
        <div className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-110 ${cfg.icon}`} style={{ width: 52, height: 52 }}>
          {icon}
        </div>
      )}

      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400">{label}</p>
        <p className={`mt-1.5 text-2xl font-bold leading-none tracking-tight ${cfg.value}`}>{value}</p>
        {hint && <p className="mt-1.5 text-xs text-slate-400">{hint}</p>}
      </div>
    </div>
  );
}

// ─── Generic card ─────────────────────────────────────────────────────────────

export function Card({
  title,
  description,
  action,
  children,
  className = '',
  bodyClass,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  const hasHeader = !!(title || action);
  return (
    <div className={`rounded-2xl border border-slate-200/80 bg-white shadow-sm ${className}`}>
      {hasHeader && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5 sm:p-6">
          <div>
            {title && <h3 className="font-bold text-slate-900">{title}</h3>}
            {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={bodyClass ?? 'p-5 sm:p-6'}>{children}</div>
    </div>
  );
}

// ─── Segmented tabs ───────────────────────────────────────────────────────────

export function Tabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; count?: number }[];
}) {
  return (
    <div role="tablist" className="inline-flex gap-1 rounded-xl border border-slate-200 bg-slate-100/70 p-1">
      {options.map((option) => (
        <button
          key={option.value}
          role="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-150 ${
            value === option.value
              ? 'bg-white text-slate-900 shadow-sm ring-1 ring-black/[0.04]'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          {option.label}
          {option.count !== undefined && (
            <span className={`ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${value === option.value ? 'bg-blue-50 text-blue-600' : 'text-slate-400'}`}>
              {option.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

export function EmptyState({
  title,
  hint,
  action,
  icon,
}: {
  title: string;
  hint: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="px-6 py-20 text-center">
      <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-100 bg-slate-50 text-slate-300 shadow-inner">
        {icon ?? (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect width="18" height="18" x="3" y="3" rx="2" />
            <path d="M3 9h18M9 21V9" />
          </svg>
        )}
      </div>
      <p className="text-sm font-bold text-slate-700">{title}</p>
      <p className="mt-1.5 mx-auto max-w-xs text-xs leading-relaxed text-slate-400">{hint}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

// ─── Error banner ─────────────────────────────────────────────────────────────

export function ErrorBanner({
  message,
  onRetry,
}: {
  message?: string | null;
  onRetry?: () => void;
}) {
  if (!message) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">
      <div className="flex items-center gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" />
          </svg>
        </div>
        <span className="font-medium">{message}</span>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="rounded-lg bg-red-100 px-3 py-1.5 text-xs font-bold transition hover:bg-red-200">
          Try again
        </button>
      )}
    </div>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded-2xl bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 bg-[length:200%_100%] ${className}`}
      style={{ animation: 'skeleton-shimmer 1.5s ease-in-out infinite' }}
    />
  );
}

// ─── Modal ────────────────────────────────────────────────────────────────────

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide = false,
  icon,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Sticky button row always visible at the bottom. If omitted, children render without a fixed footer. */
  footer?: React.ReactNode;
  wide?: boolean;
  icon?: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[3px] sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`ft-modal-enter flex w-full flex-col ${wide ? 'max-w-3xl' : 'max-w-xl'} max-h-[92dvh] sm:max-h-[88dvh] overflow-hidden rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl ring-1 ring-black/[0.08]`}
      >
        {/* Sticky header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 bg-slate-50/60 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3.5">
            {icon && (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-600">
                {icon}
              </div>
            )}
            <div>
              <h2 className="text-base font-bold text-slate-900 sm:text-[17px]">{title}</h2>
              {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>

        {/* Sticky footer — always at bottom, never scrolls away */}
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-100 bg-white px-5 py-4 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Form field wrapper ───────────────────────────────────────────────────────

export function Field({
  label,
  children,
  className = '',
  hint,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
  hint?: string;
}) {
  return (
    <label className={`block text-sm font-medium text-slate-700 ${className}`}>
      {label}
      {children}
      {hint && <span className="mt-1 block text-xs font-normal text-slate-400">{hint}</span>}
    </label>
  );
}

// ─── Data table ───────────────────────────────────────────────────────────────

export function DataTable({
  head,
  children,
}: {
  head: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b-2 border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-widest text-slate-400">
          <tr>
            {head.map((h, i) => (
              <th key={h + i} className="whitespace-nowrap px-5 py-4 first:sm:pl-6">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {children}
        </tbody>
      </table>
    </div>
  );
}

// ─── Search input ─────────────────────────────────────────────────────────────

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <svg
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.35-4.35" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      />
    </div>
  );
}

// ─── Section divider ─────────────────────────────────────────────────────────

export function SectionLabel({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 py-1">
      <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">{label}</span>
      <div className="h-px flex-1 bg-slate-100" />
    </div>
  );
}

// ─── Paginator ────────────────────────────────────────────────────────────────

export function usePagination<T>(items: T[], pageSize = 25) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = items.slice((safePage - 1) * pageSize, safePage * pageSize);
  return { page: safePage, setPage, totalPages, slice, total: items.length };
}

export function Paginator({
  page,
  totalPages,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  const pages: (number | '…')[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push('…');
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i);
    if (page < totalPages - 2) pages.push('…');
    pages.push(totalPages);
  }

  const btn = (label: string | number, target: number, active = false, disabled = false) => (
    <button
      key={`${label}-${target}`}
      onClick={() => !disabled && onPage(target)}
      disabled={disabled}
      className={`flex h-8 min-w-[2rem] items-center justify-center rounded-lg px-2 text-xs font-semibold transition ${
        active
          ? 'bg-blue-600 text-white shadow-sm'
          : disabled
          ? 'cursor-default text-slate-300'
          : 'text-slate-600 hover:bg-slate-100'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-xs text-slate-400">
      <span>Showing {from}–{to} of {total}</span>
      <div className="flex items-center gap-1">
        {btn('‹', page - 1, false, page === 1)}
        {pages.map((p, i) =>
          p === '…'
            ? <span key={`ellipsis-${i}`} className="px-1 text-slate-300">…</span>
            : btn(p, p as number, p === page)
        )}
        {btn('›', page + 1, false, page === totalPages)}
      </div>
    </div>
  );
}

// ─── SVG icon helper ──────────────────────────────────────────────────────────

export function SvgIcon({
  paths,
  size = 20,
  className = '',
}: {
  paths: string[];
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {paths.map((p, i) => <path key={i} d={p} />)}
    </svg>
  );
}
