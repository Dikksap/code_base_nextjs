"use client";

/** Grafik SVG ringan untuk dashboard: batang berkelompok dan garis, dengan tooltip dan tabel angka. */
import { useState } from "react";
import { num } from "./format";

export interface Series { label: string; values: (number | null)[]; dashed?: boolean; color?: string }

const color = (s: Series, i: number) => s.color ?? `var(--viz-${i + 1})`;

/** Batas atas sumbu yang "bulat". */
function niceMax(v: number) {
  if (v <= 0) return 10;
  const base = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 4, 5, 10].find((m) => m * base >= v)! * base;
}

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {series.map((s, i) => (
        <li key={s.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="inline-block w-3 border-t-4"
            style={{ borderColor: color(s, i), borderStyle: s.dashed ? "dashed" : "solid" }}
          />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

function DataTable({ labels, series }: { labels: string[]; series: Series[] }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Lihat angka</summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-lg border">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b bg-muted/40">
              <th className="px-2 py-1 text-left font-medium" />
              {series.map((s) => <th key={s.label} className="px-2 py-1 text-right font-medium">{s.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {labels.map((l, r) => (
              <tr key={`${r}-${l}`} className="border-b last:border-0">
                <td className="whitespace-nowrap px-2 py-1">{l}</td>
                {series.map((s) => (
                  <td key={s.label} className="px-2 py-1 text-right tabular-nums">{s.values[r] == null ? "–" : num(s.values[r]!)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Batang horizontal: tiap kategori satu kelompok, satu batang per seri. Nilai ditulis di ujung batang. */
export function BarChart({ labels, series }: { labels: string[]; series: Series[] }) {
  const max = Math.max(1, ...series.flatMap((s) => s.values.map((v) => v ?? 0)));
  return (
    <div className="space-y-3">
      <Legend series={series} />
      <div className="space-y-2.5">
        {labels.map((label, r) => (
          <div key={`${r}-${label}`} className="grid grid-cols-[7.5rem_1fr] items-center gap-2">
            <span className="truncate text-xs text-muted-foreground" title={label}>{label}</span>
            <div className="space-y-0.5">
              {series.map((s, i) => {
                const v = s.values[r] ?? 0;
                return (
                  <div key={s.label} className="flex items-center gap-2" title={`${label} · ${s.label}: ${num(v)}`}>
                    <div className="h-3 min-w-px rounded-r" style={{ width: `${(Math.max(0, v) / max) * 82}%`, background: color(s, i) }} />
                    <span className="text-xs tabular-nums">{num(v)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <DataTable labels={labels} series={series} />
    </div>
  );
}

const W = 640, H = 240, L = 44, R = 8, T = 8, B = 22;

export function LineChart({ labels, series }: { labels: string[]; series: Series[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))));
  const x = (i: number) => L + (labels.length < 2 ? 0 : (i / (labels.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const path = (values: (number | null)[]) =>
    values.map((v, i) => (v == null ? "" : `${i === 0 || values[i - 1] == null ? "M" : "L"}${x(i)} ${y(v)}`)).join("");
  const every = Math.max(1, Math.ceil(labels.length / 6));

  return (
    <div className="space-y-3">
      <Legend series={series} />
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full"
          role="img"
          aria-label={series.map((s) => s.label).join(", ")}
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - box.left) / box.width) * W;
            setHover(Math.min(labels.length - 1, Math.max(0, Math.round(((px - L) / (W - L - R)) * (labels.length - 1)))));
          }}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(max * t)} y2={y(max * t)} stroke="var(--border)" strokeWidth={1} />
              <text x={L - 6} y={y(max * t) + 3} textAnchor="end" fontSize={10} fill="var(--muted-foreground)">{num(max * t)}</text>
            </g>
          ))}
          {labels.map((l, i) => (i % every === 0 ? (
            <text key={`${i}-${l}`} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : "middle"} fontSize={10} fill="var(--muted-foreground)">{l}</text>
          ) : null))}
          {hover !== null ? <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="var(--muted-foreground)" strokeWidth={1} /> : null}
          {series.map((s, i) => (
            <path key={s.label} d={path(s.values)} fill="none" stroke={color(s, i)} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} strokeLinejoin="round" />
          ))}
          {hover !== null ? series.map((s, i) => (s.values[hover] == null ? null : (
            <circle key={s.label} cx={x(hover)} cy={y(s.values[hover]!)} r={4} fill={color(s, i)} stroke="var(--card)" strokeWidth={2} />
          ))) : null}
        </svg>
        {hover !== null ? (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-lg border bg-card px-3 py-2 text-xs shadow-md"
            style={hover > labels.length / 2 ? { left: "14%" } : { right: "2%" }}
          >
            <p className="font-medium">{labels[hover]}</p>
            {series.map((s, i) => (
              <p key={s.label} className="flex items-center gap-1.5">
                <span aria-hidden className="size-2 rounded-full" style={{ background: color(s, i) }} />
                {s.label}
                <span className="ml-auto pl-3 tabular-nums">{s.values[hover] == null ? "–" : num(s.values[hover]!)}</span>
              </p>
            ))}
          </div>
        ) : null}
      </div>
      <DataTable labels={labels} series={series} />
    </div>
  );
}
