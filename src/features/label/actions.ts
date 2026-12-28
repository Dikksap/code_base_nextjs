"use server";

import { revalidatePath } from "next/cache";
import {
  allocateLabels,
  formatFgBarcode,
  jakartaDateCode,
  normalizeCodeSegment,
  parseFgBarcode,
  parseFgCode,
  seqRange,
} from "@/domain/label";
import { stamp } from "@/features/laporan/format";
import { firstZodErrors, type MesActionResult } from "@/features/mes/schema";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { labelTemplateSchema } from "./schema";
import type { FgDetail } from "./label-data";

const fail = (errors: string[]): MesActionResult => ({ ok: false, errors });
const SESSION_MSG = "Sesi berakhir. Masuk lagi untuk melanjutkan.";
const SAVE_MSG = "Gagal menyimpan ke database. Coba lagi.";

/* ---------- Scan barcode FG ---------- */

export interface ScanFgResult {
  ok: boolean;
  found: boolean;
  /** Teks mentah yang di-scan. */
  code: string;
  /** Kode FG lama (FG-…) yang dikenali, "" bila bukan format lama. */
  fgCode: string;
  /** Barcode format batch-tanggal-kodeProduk-angka yang dikenali, "" bila bukan. */
  barcode: string;
  errors: string[];
  message?: string;
  detail?: FgDetail;
}

/**
 * Cari lot FG dari teks scan (kamera, pemindai USB, atau ketik manual),
 * lalu catat hasilnya ke log scan — termasuk yang tidak ditemukan.
 */
export async function scanFgAction(rawCode: string): Promise<ScanFgResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, found: false, code: rawCode, fgCode: "", barcode: "", errors: [SESSION_MSG] };

  const code = String(rawCode ?? "").trim().slice(0, 500);
  if (!code) {
    return { ok: false, found: false, code, fgCode: "", barcode: "", errors: ["Scan atau ketik kode barcode dulu."] };
  }

  // 1) Format baru batch-tanggal-kodeProduk-angka: cari cetakan yang menerbitkannya.
  const parsed = parseFgBarcode(code);
  const barcode = parsed
    ? formatFgBarcode({
        batchId: parsed.batch,
        dateCode: parsed.date,
        productId: parsed.productCode,
        seq: parsed.seq,
      })
    : "";
  let fgId: string | null = null;
  if (barcode) {
    const print = await db.labelPrint.findFirst({
      where: { barcodes: { has: barcode } },
      select: { fgId: true },
      orderBy: { id: "asc" },
    });
    fgId = print?.fgId ?? null;
  }

  // 2) Kompatibilitas: kode lot lama FG-000001.
  const fgCode = !barcode ? (parseFgCode(code) ?? "") : "";
  if (!fgId && fgCode) {
    fgId = (await db.finishedGood.findUnique({ where: { id: fgCode }, select: { id: true } }))?.id ?? null;
  }

  const detail = fgId ? await buildDetail(fgId) : undefined;
  const found = Boolean(detail);

  await db.fgScanLog.create({
    data: {
      code,
      fgCode,
      barcode,
      fgId: detail?.fgId ?? null,
      found,
      scannedBy: user.email,
    },
  });

  if (!found) {
    return {
      ok: true,
      found: false,
      code,
      fgCode,
      barcode,
      errors: [],
      message: barcode
        ? `Barcode ${barcode} berformat benar, tapi belum pernah dicetak dari aplikasi ini.`
        : fgCode
          ? `Kode ${fgCode} tidak ditemukan di Finished Goods.`
          : "Teks scan bukan barcode FG. Format label: batch-tanggal-kodeProduk-angka, mis. B2612-20261224-G00022-001.",
    };
  }
  return {
    ok: true,
    found: true,
    code,
    fgCode,
    barcode: barcode || detail!.barcode || "",
    errors: [],
    message: !detail!.active
      ? `Lot ${detail!.fgId} sudah VOID — jangan dikirim.`
      : barcode
      ? `Barcode ${barcode} cocok dengan lot ${detail!.fgId}.`
      : `Lot ${detail!.fgId} ditemukan.`,
    detail,
  };
}

async function buildDetail(fgId: string): Promise<FgDetail | undefined> {
  const fg = await db.finishedGood.findUnique({ where: { id: fgId } });
  if (!fg) return undefined;
  const [product, shipAgg] = await Promise.all([
    db.product.findUnique({ where: { id: fg.productId } }),
    db.shipment.aggregate({
      where: { fgId: fg.id, status: "AKTIF" },
      _sum: { qty: true },
    }),
  ]);
  const shipped = shipAgg._sum.qty ?? 0;
  const active = fg.status === "AKTIF";
  const remaining = active ? fg.qtyFg - shipped : 0;
  return {
    fgId: fg.id,
    label: fg.label,
    productId: fg.productId,
    productName: product?.name ?? fg.label,
    variant: product?.variant ?? "",
    color: product?.color ?? "",
    size: product?.size ?? "",
    poId: fg.poId,
    batchId: fg.batchId,
    qtyFg: fg.qtyFg,
    dateText: stamp(fg.at),
    dateCode: jakartaDateCode(fg.at),
    atMs: fg.at.getTime(),
    refQcId: fg.refQcId,
    note: fg.note,
    shipped,
    remaining,
    state: !active
      ? "VOID"
      : shipped === 0
        ? "Siap kirim"
        : remaining <= 0
          ? "Terkirim semua"
          : "Sebagian terkirim",
    active,
  };
}

/* ---------- Catatan cetak label ---------- */

class StockError extends Error {}

export interface LabelPrintItem {
  productId: string;
  copies: number;
}

export interface RecordPrintsResult {
  ok: boolean;
  errors: string[];
  message?: string;
  /** Barcode terbitan per lot, urut salinan — dipakai persis untuk dicetak. */
  allocations?: { fgId: string; barcodes: string[] }[];
}

/**
 * Terbitkan nomor barcode label dan catat pencetakannya.
 * Permintaan per produk dibagi ke lot yang masih bersisa (terlama dulu).
 * Dalam satu transaksi: untuk tiap lot, counter per (tanggal lot,
 * kode produk) di-increment atomik — tanggal baru mulai dari 001 —
 * lalu kode batch-tanggal-kodeProduk-angka disimpan pada baris cetak.
 */
export async function recordLabelPrintsAction(
  templateId: number,
  items: LabelPrintItem[],
): Promise<RecordPrintsResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, errors: [SESSION_MSG] };
  if (!Number.isInteger(templateId) || templateId <= 0) return { ok: false, errors: ["Pilih template label dulu."] };
  if (!items.length) return { ok: false, errors: ["Belum ada lot yang dipilih."] };

  const template = await db.labelTemplate.findUnique({ where: { id: templateId } });
  if (!template) return { ok: false, errors: ["Template label tidak ditemukan."] };

  const valid = items.every(
    (i) => i.productId && Number.isInteger(i.copies) && i.copies >= 1 && i.copies <= 10_000,
  );
  if (!valid || new Set(items.map((i) => i.productId)).size !== items.length) {
    return { ok: false, errors: ["Ada produk atau jumlah label yang tidak valid (maks. 10.000 per produk)."] };
  }

  let allocations: { fgId: string; barcodes: string[] }[];
  try {
    allocations = await db.$transaction(async (tx) => {
      const out: { fgId: string; barcodes: string[] }[] = [];
      const plan: { fgId: string; copies: number }[] = [];
      for (const { productId, copies } of items) {
        const fgs = await tx.finishedGood.findMany({ where: { productId, status: "AKTIF" } });
        const shipped = await tx.shipment.groupBy({
          by: ["fgId"],
          where: { fgId: { in: fgs.map((f) => f.id) }, status: "AKTIF" },
          _sum: { qty: true },
        });
        const sent = new Map(shipped.map((r) => [r.fgId, r._sum.qty ?? 0]));
        const split = allocateLabels(
          fgs.map((f) => ({ fgId: f.id, atMs: f.at.getTime(), remaining: f.qtyFg - (sent.get(f.id) ?? 0) })),
          copies,
        );
        if (!split) throw new StockError(`Stok ${productId} tidak cukup untuk ${copies} label.`);
        plan.push(...split);
      }
      for (const item of plan) {
        const fg = await tx.finishedGood.findUnique({ where: { id: item.fgId } });
        if (!fg) throw new Error(`FG tidak ditemukan: ${item.fgId}`);
        const date = jakartaDateCode(fg.at);
        const productCode = normalizeCodeSegment(fg.productId);
        const counter = await tx.fgBarcodeCounter.upsert({
          where: { date_productCode: { date, productCode } },
          create: { date, productCode, lastSeq: item.copies },
          update: { lastSeq: { increment: item.copies } },
        });
        const start = counter.lastSeq - item.copies + 1;
        const barcodes = seqRange(start, item.copies).map((seq) =>
          formatFgBarcode({ batchId: fg.batchId, dateCode: date, productId: fg.productId, seq }),
        );
        await tx.labelPrint.create({
          data: {
            fgId: fg.id,
            templateId: template.id,
            templateName: template.name,
            copies: item.copies,
            barcodes,
            printedBy: user.email,
          },
        });
        out.push({ fgId: fg.id, barcodes });
      }
      return out;
    });
  } catch (e) {
    return { ok: false, errors: [e instanceof StockError ? e.message : SAVE_MSG] };
  }
  revalidatePath("/mes/label-fg");
  revalidatePath("/mes/scan-fg");
  const total = items.reduce((s, i) => s + i.copies, 0);
  return {
    ok: true,
    errors: [],
    message: `${total} label dibuat (nomor barcode baru diterbitkan).`,
    allocations,
  };
}

/* ---------- Template label (admin) ---------- */

export async function saveLabelTemplateAction(
  _: MesActionResult | null,
  data: FormData,
): Promise<MesActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail([SESSION_MSG]);
  if (user.role !== "ADMIN") return fail(["Hanya admin yang dapat mengubah template label."]);

  const parsed = labelTemplateSchema.safeParse({
    ...Object.fromEntries(data),
    fields: data.getAll("fields"),
  });
  if (!parsed.success) return fail(firstZodErrors(parsed.error));

  const id = Number(data.get("id")) || 0;
  const row = parsed.data;
  try {
    await db.$transaction(async (tx) => {
      if (row.isDefault) {
        await tx.labelTemplate.updateMany({
          where: { isDefault: true, ...(id ? { id: { not: id } } : {}) },
          data: { isDefault: false },
        });
      }
      if (id) await tx.labelTemplate.update({ where: { id }, data: row });
      else await tx.labelTemplate.create({ data: row });
    });
  } catch {
    return fail([SAVE_MSG]);
  }
  revalidatePath("/mes/label-fg", "layout");
  return { ok: true, errors: [], message: "Template label tersimpan." };
}

export async function deleteLabelTemplateAction(id: number): Promise<MesActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail([SESSION_MSG]);
  if (user.role !== "ADMIN") return fail(["Hanya admin yang dapat menghapus template label."]);
  const template = await db.labelTemplate.findUnique({ where: { id } });
  if (!template) return fail(["Template tidak ditemukan."]);
  if (template.isDefault) {
    return fail([`"${template.name}" adalah template default. Jadikan template lain default dulu, baru hapus.`]);
  }
  try {
    await db.labelTemplate.delete({ where: { id } });
  } catch {
    return fail([SAVE_MSG]);
  }
  revalidatePath("/mes/label-fg", "layout");
  return { ok: true, errors: [], message: "Template label dihapus." };
}
