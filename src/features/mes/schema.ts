import { z } from "zod";

/**
 * Skema input Server Actions MES. Schema ini hanya memeriksa bentuk &
 * tipe dasar; validasi bisnis penuh tetap di `src/domain` (produksi,
 * perpindahan, QC, penanganan) dan `validate-extras` (kirim, pool).
 */

export interface MesActionResult {
  ok: boolean;
  id?: string;
  fgId?: string | null;
  errors: string[];
  message?: string;
}

const idStr = (label: string) => z.string().trim().min(1, `${label} wajib dipilih/diisi.`);
const qtyInt = (label: string) =>
  z.number({ error: `${label} harus angka bulat.` }).int(`${label} harus bilangan bulat.`);
const qtyNonNeg = (label: string) => qtyInt(label).min(0, `${label} tidak boleh negatif.`);
const qtyPos = (label: string) => qtyInt(label).min(1, `${label} harus lebih dari 0.`);
const optStr = z.string().trim().optional();
const tanggal = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus berformat YYYY-MM-DD.")
  .optional()
  .or(z.literal(""));

const reasons = {
  reworkReason: optStr,
  reworkHandling: optStr,
  scrapReason: optStr,
  scrapHandling: optStr,
};

/** Rework dari form wajib menyebut divisi penyebab, supaya menjadi kartu. */
const cause = { reworkCause: optStr, reworkTarget: optStr };
const needsCause = { message: "Divisi penyebab wajib dipilih/diisi.", path: ["reworkCause"] };

export const productionInputSchema = z.object({
  poId: idStr("PO"),
  batchId: idStr("Batch"),
  productId: idStr("Produk"),
  processId: idStr("Proses"),
  operatorId: idStr("Operator"),
  qtyInput: qtyPos("Qty_Input"),
  qtyOk: qtyNonNeg("Qty_OK"),
  qtyRework: qtyNonNeg("Qty_Rework"),
  qtyScrap: qtyNonNeg("Qty_Scrap"),
  note: optStr,
  tanggal,
  ...reasons,
  ...cause,
}).refine((d) => !(d.qtyRework > 0) || !!d.reworkCause, needsCause);

export const movementInputSchema = z.object({
  poId: idStr("PO"),
  batchId: idStr("Batch"),
  productId: idStr("Produk"),
  fromProcess: idStr("Proses asal"),
  toProcess: idStr("Proses tujuan"),
  type: z.enum(["NORMAL", "REWORK", "RETURN"]),
  qty: qtyPos("Qty"),
  refId: idStr("Referensi"),
  operatorId: idStr("Operator"),
  note: optStr,
  tanggal,
});

const reasonLine = z.object({
  reason: idStr("Alasan"),
  handling: idStr("Penanganan"),
  qty: qtyPos("Jumlah per alasan"),
});

const reworkLine = reasonLine.extend({ causeProc: idStr("Divisi penyebab"), targetProc: optStr });

export const qcInputSchema = z.object({
  stage: z.enum(["QC 1", "QC 2"], { error: 'QC_Stage harus "QC 1" atau "QC 2".' }),
  operatorId: idStr("Operator"),
  note: optStr,
  tanggal,
  items: z
    .array(z.object({
      poId: idStr("PO"),
      batchId: idStr("Batch"),
      productId: idStr("Produk"),
      refId: idStr("Referensi"),
      qtyCheck: qtyPos("Qty_Check"),
      reworkLines: z.array(reworkLine),
      scrapLines: z.array(reasonLine),
    }))
    .min(1, "Centang minimal satu barang.")
    .refine((items) => new Set(items.map((i) => i.refId)).size === items.length, "Barang yang sama tercantum dua kali."),
});

export const shipmentInputSchema = z.object({
  fgId: idStr("Lot FG"),
  qty: qtyPos("Qty_Kirim"),
  destination: idStr("Tujuan"),
  docRef: optStr,
  note: optStr,
  operatorId: idStr("Operator"),
});

export const penangananInputSchema = z.object({
  rsId: idStr("Item rework/scrap"),
  qty: qtyPos("Jumlah"),
  result: idStr("Hasil penanganan"),
  note: optStr,
  operatorId: optStr,
  tanggal,
});

export const stageInputSchema = z.object({
  proc: z.enum(["P01", "P02", "P03", "P04", "P06"]),
  operatorId: idStr("Operator"),
  pick: optStr,
  size: optStr,
  qty: qtyPos("Jumlah"),
  rework: qtyNonNeg("Rework"),
  scrap: qtyNonNeg("Scrap"),
  note: optStr,
  reworkReason: optStr,
  reworkHandling: optStr,
  scrapReason: optStr,
  scrapHandling: optStr,
  tanggal,
  ...cause,
}).refine((d) => !(d.rework > 0) || !!d.reworkCause, needsCause);

export const reworkStepInputSchema = z.object({
  cardId: idStr("Kartu rework"),
  proc: z.enum(["P01", "P02", "P03", "P04", "P05", "P06", "P07"]),
  round: qtyPos("Putaran"),
  operatorId: idStr("Operator"),
  qtyOk: qtyNonNeg("Selesai"),
  qtyRework: qtyNonNeg("Rework"),
  qtyScrap: qtyNonNeg("Scrap"),
  qtySendBack: qtyNonNeg("Kirim mundur"),
  targetProc: optStr,
  causeProc: optStr,
  reason: optStr,
  handling: optStr,
  scrapReason: optStr,
  scrapHandling: optStr,
  size: optStr,
  note: optStr,
  tanggal,
});

export const checkInputSchema = z.object({
  stage: z.enum(["Buffing", "Basecoat", "Decal"]),
  key: z.string(),
  operatorId: idStr("Operator"),
  qtyPass: qtyNonNeg("Lolos"),
  qtyRework: qtyNonNeg("Rework"),
  qtyScrap: qtyNonNeg("Scrap"),
  causeProc: optStr,
  targetProc: optStr,
  reason: optStr,
  handling: optStr,
  scrapReason: optStr,
  scrapHandling: optStr,
  note: optStr,
  tanggal,
});

export const cancelInputSchema = z.object({
  kind: z.enum(["prod", "mov", "qc", "ship", "rsh", "rwstep", "check"]),
  recordId: idStr("Transaksi"),
  reason: idStr("Alasan pembatalan"),
});

export const productInputSchema = z.object({
  name: idStr("Nama produk"),
  variant: idStr("Varian"),
  color: idStr("Warna"),
  size: idStr("Ukuran"),
});

export const operatorInputSchema = z.object({
  name: idStr("Nama operator"),
  processId: idStr("Proses"),
});

export const colorInputSchema = z.object({
  productName: idStr("Nama produk"),
  variant: idStr("Varian"),
  color: idStr("Warna"),
  baseCoat: idStr("Cat dasar"),
  decalGroup: idStr("Kelompok decal"),
});

export const poInputSchema = z.object({
  batchId: idStr("Batch"),
  productId: idStr("Produk"),
  target: qtyPos("Target"),
});

export const reasonInputSchema = z.object({
  kind: z.enum(["REWORK_REASON", "REWORK_HANDLING", "SCRAP_REASON", "SCRAP_HANDLING"]),
  label: idStr("Label alasan/penanganan"),
});

/** Pesan galat Zod versi ringkas untuk ditampilkan di form. */
export function firstZodErrors(error: z.ZodError): string[] {
  return error.issues.map((i) => i.message);
}
