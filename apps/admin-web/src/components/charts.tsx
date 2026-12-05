'use client';

import { useId, useState } from 'react';

/**
 * Lightweight, dependency-free SVG charts for the FleetTrack admin.
 * Colors follow the validated categorical palette (slot 1 blue, slot 2 orange,
 * slot 3 aqua). Text always uses neutral ink, never the series color.
 */

export const chartColors = {
  blue: '#257de0',
  orange: '#f47230',
  aqua: '#00b894',
  grid: '#e7edf5',
  axis: '#94a3b8',
  surface: '#ffffff',
};

export type Point = { label: string; value: number };

function niceMax(value: number) {
  if (value <= 0) return 4;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const n = value / exp;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * exp;
}

/* ---------- Sparkline (KPI cards) ---------- */

export function Sparkline({
  values,
  color = chartColors.blue,
  height = 36,
}: {
  values: number[];
  color?: string;
  height?: number;
}) {
  const w = 120;
  const max = Math.max(...values, 1);
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => [i * step, height - 3 - (v / max) * (height - 8)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];

  return (
    <svg
      viewBox={`0 0 ${w} ${height}`}
      className="h-9 w-full"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={`${line} L${w} ${height} L0 ${height} Z`} fill={color} opacity="0.1" />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {last && <circle cx={last[0]} cy={last[1]} r="2.5" fill={color} stroke={chartColors.surface} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

/* ---------- Area / line chart with crosshair tooltip ---------- */

export function AreaChart({
  data,
  color = chartColors.blue,
  height = 220,
  format = (v: number) => String(v),
  title,
}: {
  data: Point[];
  color?: string;
  height?: number;
  format?: (value: number) => string;
  title: string;
}) {
  const gradientId = useId();
  const [hover, setHover] = useState<number | null>(null);

  const W = 640;
  const pad = { top: 12, right: 12, bottom: 26, left: 40 };
  const innerW = W - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const ticks = [0, 0.5, 1].map((t) => max * t);
  const x = (i: number) => pad.left + (data.length > 1 ? (i / (data.length - 1)) * innerW : innerW / 2);
  const y = (v: number) => pad.top + innerH - (v / max) * innerH;

  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(data.length - 1)} ${pad.top + innerH} L${x(0)} ${pad.top + innerH} Z`;
  const labelEvery = Math.ceil(data.length / 7);

  function onMove(event: React.MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - pad.left) / innerW) * (data.length - 1));
    setHover(Math.min(data.length - 1, Math.max(0, i)));
  }

  const active = hover !== null ? data[hover] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="w-full"
        role="img"
        aria-label={title}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} stroke={chartColors.grid} strokeWidth="1" />
            <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" fontSize="10" fill={chartColors.axis}>
              {format(t)}
            </text>
          </g>
        ))}

        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <text key={d.label + i} x={x(i)} y={height - 8} textAnchor="middle" fontSize="10" fill={chartColors.axis}>
              {d.label}
            </text>
          ) : null,
        )}

        <path d={area} fill={`url(#${gradientId})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

        {hover !== null && active && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + innerH} stroke={chartColors.axis} strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(active.value)} r="4.5" fill={color} stroke={chartColors.surface} strokeWidth="2" />
          </g>
        )}
      </svg>

      {hover !== null && active && (
        <div
          className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
          style={{ left: `${(x(hover) / W) * 100}%` }}
        >
          <p className="text-slate-500">{active.label}</p>
          <p className="mt-0.5 flex items-center gap-1.5 font-bold text-slate-900">
            <span className="h-2 w-2 rounded-full" style={{ background: color }} />
            {format(active.value)}
          </p>
        </div>
      )}

      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Donut with legend ---------- */

export type Slice = { label: string; value: number; color: string };

export function Donut({
  slices,
  centerLabel,
  size = 148,
}: {
  slices: Slice[];
  centerLabel: string;
  size?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const r = 52;
  const circumference = 2 * Math.PI * r;
  const gap = total > 0 && slices.filter((s) => s.value > 0).length > 1 ? 2.5 : 0;

  const arcs = slices.map((slice, i) => {
    const lengthOf = (s: Slice) => (total ? (s.value / total) * circumference : 0);
    const offset = slices.slice(0, i).reduce((sum, s) => sum + lengthOf(s), 0);
    return { ...slice, length: Math.max(lengthOf(slice) - gap, 0), offset };
  });

  const shown = hover !== null ? slices[hover] : null;

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 140 140" width={size} height={size} role="img" aria-label={`${centerLabel}: ${slices.map((s) => `${s.label} ${s.value}`).join(', ')}`}>
          <circle cx="70" cy="70" r={r} fill="none" stroke="#f1f5f9" strokeWidth="16" />
          <g transform="rotate(-90 70 70)">
            {arcs.map((arc, i) =>
              arc.length > 0 ? (
                <circle
                  key={arc.label}
                  cx="70"
                  cy="70"
                  r={r}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth={hover === i ? 19 : 16}
                  strokeDasharray={`${arc.length} ${circumference - arc.length}`}
                  strokeDashoffset={-arc.offset}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  style={{ transition: 'stroke-width 150ms ease' }}
                />
              ) : null,
            )}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-slate-900">{shown ? shown.value : total}</span>
          <span className="text-[10px] font-medium text-slate-400">{shown ? shown.label : centerLabel}</span>
        </div>
      </div>

      <ul className="min-w-40 flex-1 space-y-2.5">
        {slices.map((slice, i) => (
          <li
            key={slice.label}
            className="flex items-center justify-between gap-3 text-xs"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="flex items-center gap-2 text-slate-600">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: slice.color }} />
              {slice.label}
            </span>
            <span className="font-bold text-slate-900">
              {slice.value}
              <span className="ml-1.5 font-normal text-slate-400">
                {total ? `${Math.round((slice.value / total) * 100)}%` : '0%'}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Horizontal ranked bars ---------- */

export function BarList({
  items,
  color = chartColors.blue,
  format = (v: number) => String(v),
}: {
  items: Point[];
  color?: string;
  format?: (value: number) => string;
}) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-3.5">
      {items.map((item) => (
        <li key={item.label}>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
            <span className="truncate font-medium text-slate-700">{item.label}</span>
            <span className="font-bold text-slate-900">{format(item.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${(item.value / max) * 100}%`, background: color }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
