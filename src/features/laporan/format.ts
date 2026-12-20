/** Format angka id-ID; pembulatan hanya di sini. */
const n0 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
export const num = (v: number) => n0.format(v);
export const num1 = (v: number) => n1.format(v);
export const pct = (v: number) => `${n1.format(v * 100)}%`;

/** Parameter tanggal dari URL; dipakai halaman server, jadi tidak boleh pindah ke modul "use client". */
export const isDay = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

/** "2026-12-20 18:48" (waktu Jakarta): urut teks = urut waktu. */
export const stamp = (at: Date) => at.toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }).slice(0, 16);
