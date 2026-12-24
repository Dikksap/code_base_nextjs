/** Tanggal kalender sebagai kunci "YYYY-MM-DD"; pengelompokan memakai Asia/Jakarta (UTC+7, tanpa DST). */
const DAY_MS = 86_400_000;

export const jakartaDay = (d: Date): string => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
const utc = (key: string) => Date.parse(`${key}T00:00:00Z`);
export const addDays = (key: string, n: number): string => new Date(utc(key) + n * DAY_MS).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string): number => Math.round((utc(a) - utc(b)) / DAY_MS);
/** 0 = Minggu ... 6 = Sabtu */
export const weekday = (key: string): number => new Date(utc(key)).getUTCDay();

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", ...opts });
const SHORT = fmt({ weekday: "short", day: "2-digit", month: "short", year: "numeric" });
const LONG_DAY = fmt({ weekday: "long" });
/** "Sel, 01 Des 2026" */
export const fmtDay = (key: string): string => SHORT.format(utc(key));
export const dayName = (key: string): string => LONG_DAY.format(utc(key));
