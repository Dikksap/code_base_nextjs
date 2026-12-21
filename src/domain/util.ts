import type { Num, Status } from './types';

export const num = (v: Num): number => (v === '' || v === null || v === undefined ? NaN : Number(v));
export const isInt = (v: Num): boolean => { const n = num(v); return !isNaN(n) && isFinite(n) && Math.floor(n) === n; };
export const act = (r: { status: Status }): boolean => r.status === 'AKTIF';
export const sum = <T>(arr: T[], f: (r: T) => number): number => arr.reduce((t, r) => t + (Number(f(r)) || 0), 0);
export const byId = <T extends { id: string }>(arr: T[], id: unknown): T | null => arr.find((r) => String(r.id) === String(id)) ?? null;

/** Waktu efektif: bila ada tanggal simulasi (YYYY-MM-DD), pakai tanggal itu dengan jam sekarang. */
export function parseTanggal(v: unknown): [number, number, number] | null {
  const m = String(v).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  const y = +m[1], mo = +m[2], da = +m[3], t = new Date(y, mo - 1, da);
  if (y < 2020 || y > 2100 || t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== da) return null;
  return [y, mo, da];
}
export function effectiveNow(now: Date, tanggal?: string | null): Date | null {
  if (!tanggal) return now;
  const p = parseTanggal(tanggal);
  if (!p) return null;
  return new Date(p[0], p[1] - 1, p[2], now.getHours(), now.getMinutes(), now.getSeconds());
}
export function nextId(prefix: string, existing: { id: string }[]): string {
  let max = 0;
  for (const r of existing) { const m = String(r.id).match(/(\d+)$/); if (m) max = Math.max(max, parseInt(m[1], 10)); }
  return `${prefix}-${String(max + 1).padStart(6, '0')}`;
}
