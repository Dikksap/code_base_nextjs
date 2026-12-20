/** Format angka id-ID; pembulatan hanya di sini. */
const n0 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
export const num = (v: number) => n0.format(v);
export const num1 = (v: number) => n1.format(v);
export const pct = (v: number) => `${n1.format(v * 100)}%`;
