/**
 * Logika murni label Finished Goods: nilai barcode (dicetak sebagai QR),
 * parsing hasil scan, pembagian label ke lot, dan resolusi field label.
 *
 * Aturan nilai barcode (per label/unit jadi):
 *
 *     {batch}-{tanggal}-{kodeProduk}-{angka}
 *     B2612-20261224-G00022-001
 *
 * - batch & kodeProduk dinormalisasi: huruf besar, hanya A-Z0-9.
 * - tanggal = tanggal lot FG (Asia/Jakarta, YYYYMMDD).
 * - angka = nomor urut untuk kodeProduk yang sama pada tanggal itu
 *   (minimal 3 digit, mis. 001, 042, 1000). Nomor urut BERULANG DARI
 *   AWAL (001) lagi bila tanggal berubah; disimpan persisten per
 *   (tanggal, kodeProduk) di tabel fg_barcode_counter.
 *
 * Format lama `FG-000001` tetap dikenali saat scan (kompatibilitas).
 */

import qrcode from "qrcode-generator";

/* ---------- Nilai barcode & parsing hasil scan ---------- */

/** Kode FG lama yang valid pada nilai barcode / hasil scan. */
export const FG_CODE_RE = /FG-\d+/i;

/** Normalisasi segmen batch/kode produk: huruf besar, A-Z0-9 saja. */
export function normalizeCodeSegment(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Kode tanggal YYYYMMDD dari waktu (Asia/Jakarta). */
export function jakartaDateCode(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}${get("month")}${get("day")}`;
}

export interface FgBarcodeParts {
  batch: string;
  /** YYYYMMDD */
  date: string;
  productCode: string;
  seq: number;
}

/** Susun nilai barcode sesuai aturan; seq minimal 3 digit. */
export function formatFgBarcode(p: {
  batchId: string;
  dateCode: string;
  productId: string;
  seq: number;
}): string {
  const batch = normalizeCodeSegment(p.batchId);
  const product = normalizeCodeSegment(p.productId);
  const seq = String(Math.trunc(p.seq)).padStart(3, "0");
  return `${batch}-${p.dateCode}-${product}-${seq}`;
}

const FG_BARCODE_RE = /^([A-Z0-9]+)-(\d{8})-([A-Z0-9]+)-(\d+)$/;

/**
 * Urai nilai barcode format baru. Mengembalikan null bila bentuk atau
 * tanggalnya tidak valid (mis. 20260230). Teks scan dinormalisasi dulu
 * (huruf besar) sehingga hasil pemindai huruf kecil tetap terbaca.
 */
export function parseFgBarcode(raw: string): FgBarcodeParts | null {
  const m = raw.trim().toUpperCase().match(FG_BARCODE_RE);
  if (!m) return null;
  const [, batch, date, productCode, seqStr] = m;
  const y = Number(date.slice(0, 4));
  const mo = Number(date.slice(4, 6));
  const d = Number(date.slice(6, 8));
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  const seq = Number(seqStr);
  if (!Number.isInteger(seq) || seq < 1) return null;
  return { batch, date, productCode, seq };
}

/** Rentang nomor urut sekali alokasi: [start, start+1, …, start+count-1]. */
export function seqRange(start: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => start + i);
}

/**
 * Ambil kode FG dari teks hasil scan apa pun bentuknya: teks polos
 * `FG-000001`, URL `.../mes/scan-fg?code=FG-000001`, atau teks bebas
 * yang memuat kode. Mengembalikan null bila tidak ada pola FG.
 */
export function parseFgCode(raw: string): string | null {
  const m = raw.match(FG_CODE_RE);
  return m ? m[0].toUpperCase() : null;
}

/* ---------- Kode QR ---------- */

/** Karakter yang boleh dipakai mode alfanumerik QR (lebih padat dari mode byte). */
const QR_ALNUM_RE = /^[0-9A-Z $%*+\-./:]*$/;

/**
 * Matriks modul QR (true = hitam) tanpa quiet zone, koreksi galat level M,
 * versi terkecil yang memuat nilai.
 */
export function qrMatrix(value: string): boolean[][] {
  const qr = qrcode(0, "M");
  qr.addData(value, QR_ALNUM_RE.test(value) ? "Alphanumeric" : "Byte");
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, row) => Array.from({ length: n }, (_, col) => qr.isDark(row, col)));
}

/* ---------- Pembagian label per produk ke lot ---------- */

export interface LotStock {
  fgId: string;
  /** Waktu lot (epoch ms); lot terlama diberi label lebih dulu. */
  atMs: number;
  remaining: number;
}

/**
 * Bagi `count` label satu produk ke lot yang masih bersisa, terlama dulu.
 * Null bila jumlah tidak valid atau melebihi total sisa stok.
 */
export function allocateLabels(
  lots: readonly LotStock[],
  count: number,
): { fgId: string; copies: number }[] | null {
  if (!Number.isInteger(count) || count < 1) return null;
  const out: { fgId: string; copies: number }[] = [];
  let left = count;
  for (const lot of [...lots].sort((a, b) => a.atMs - b.atMs || a.fgId.localeCompare(b.fgId))) {
    const copies = Math.min(left, lot.remaining);
    if (copies <= 0) continue;
    out.push({ fgId: lot.fgId, copies });
    left -= copies;
    if (left === 0) return out;
  }
  return null;
}

/* ---------- Field label ---------- */

/** Field yang bisa ditampilkan pada label; urutan ini = urutan tampil. */
export interface LabelFieldDef {
  key: string;
  label: string;
}

export const LABEL_FIELDS: LabelFieldDef[] = [
  { key: "fgId", label: "Kode FG" },
  { key: "product", label: "Produk" },
  { key: "variant", label: "Varian" },
  { key: "color", label: "Warna" },
  { key: "size", label: "Ukuran" },
  { key: "po", label: "PO" },
  { key: "batch", label: "Batch" },
  { key: "qty", label: "Qty FG" },
  { key: "date", label: "Tanggal FG" },
  { key: "refQc", label: "Sumber QC" },
  { key: "note", label: "Keterangan" },
];

export const LABEL_FIELD_KEYS = LABEL_FIELDS.map((f) => f.key);

export const DEFAULT_LABEL_FIELDS = [
  "product", "variant", "color", "size", "po", "batch", "date",
];

/* ---------- Data label untuk satu lot FG ---------- */

export interface FgLabelData {
  fgId: string;
  /** Label produk lengkap dari lot FG (fallback nama produk di bawah). */
  label: string;
  /** Kode produk (Product.id, mis. G00022) — segmen ketiga barcode. */
  productId: string;
  productName: string;
  variant: string;
  color: string;
  size: string;
  poId: string;
  batchId: string;
  qtyFg: number;
  /** Tanggal lot FG, format bebas tampilan (mis. hasil `stamp()`). */
  dateText: string;
  /** YYYYMMDD (Asia/Jakarta) — segmen tanggal barcode. */
  dateCode: string;
  refQcId: string;
  note: string;
  /**
   * Nilai barcode yang sudah dialokasikan server untuk salinan ini.
   * Bila kosong, label memakai nomor urut sementara `nextSeq`.
   */
  barcode?: string;
  /** Nomor urut berikutnya (sementara, untuk pratinjau sebelum alokasi). */
  nextSeq?: number;
}

export interface LabelFieldValue {
  key: string;
  label: string;
  value: string;
}

/** Baris field yang benar-benar ditampilkan untuk template tertentu. */
export function labelFieldValues(
  data: FgLabelData,
  fields: readonly string[],
): LabelFieldValue[] {
  const all: Record<string, string> = {
    fgId: data.fgId,
    product: data.productName || data.label,
    variant: data.variant,
    color: data.color,
    size: data.size,
    po: data.poId,
    batch: data.batchId,
    qty: `${data.qtyFg} pcs`,
    date: data.dateText,
    refQc: data.refQcId,
    note: data.note,
  };
  return LABEL_FIELDS.filter((f) => fields.includes(f.key) && all[f.key]?.trim())
    .map((f) => ({ key: f.key, label: f.label, value: all[f.key] }));
}

/** Preset ukuran kertas label yang umum dipakai printer label. */
export interface LabelPaperPreset {
  name: string;
  widthMm: number;
  heightMm: number;
}

export const LABEL_PAPER_PRESETS: LabelPaperPreset[] = [
  { name: "100 × 75 mm", widthMm: 100, heightMm: 75 },
  { name: "100 × 60 mm", widthMm: 100, heightMm: 60 },
  { name: "100 × 40 mm", widthMm: 100, heightMm: 40 },
  { name: "80 × 50 mm", widthMm: 80, heightMm: 50 },
  { name: "70 × 40 mm", widthMm: 70, heightMm: 40 },
  { name: "60 × 40 mm", widthMm: 60, heightMm: 40 },
  { name: "100 × 150 mm", widthMm: 100, heightMm: 150 },
];
