"use server";

import { revalidatePath } from "next/cache";
import { byId, nextId } from "@/domain/util";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import {
  cancelInputSchema,
  checkInputSchema,
  colorInputSchema,
  firstZodErrors,
  movementInputSchema,
  operatorInputSchema,
  penangananInputSchema,
  poInputSchema,
  stageInputSchema,
  productInputSchema,
  productionInputSchema,
  qcInputSchema,
  reasonInputSchema,
  reworkStepInputSchema,
  shipmentInputSchema,
  type MesActionResult,
} from "./schema";
import { resetTransactionData } from "./reset";
import { loadSnapshot, persistAudit } from "./snapshot";
import {
  cancelTx,
  submitCheckTx,
  submitMovementTx,
  submitPenangananTx,
  submitReworkStepTx,
  submitStageTx,
  submitProductionTx,
  submitQcTx,
  submitShipmentTx,
  type CancelKind,
} from "./transactions";

const fail = (errors: string[]): MesActionResult => ({ ok: false, errors });

async function requireUser() {
  const user = await getCurrentUser();
  return user ?? null;
}

const SESSION_MSG = "Sesi berakhir. Masuk lagi untuk melanjutkan.";

function dbError(e: unknown): MesActionResult {
  const msg = e instanceof Error ? e.message : String(e);
  const first = msg.split("\n").find((l) => l.trim()) ?? msg;
  return fail([`Gagal menyimpan ke database: ${first.slice(0, 300)}`]);
}

function done(result: MesActionResult): MesActionResult {
  if (result.ok) revalidatePath("/mes", "layout");
  return result;
}

/* ---------- Transaksi operasional ---------- */

export async function submitProductionAction(
  input: unknown,
): Promise<MesActionResult> {
  const user = await requireUser();
  if (!user) return fail([SESSION_MSG]);
  const parsed = productionInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    return done(await submitProductionTx(parsed.data, user.email));
  } catch (e) {
    return dbError(e);
  }
}

export async function submitMovementAction(input: unknown): Promise<MesActionResult> {
  const user = await requireUser();
  if (!user) return fail([SESSION_MSG]);
  const parsed = movementInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    return done(await submitMovementTx(parsed.data, user.email));
  } catch (e) {
    return dbError(e);
  }
}

export async function submitQcAction(input: unknown): Promise<MesActionResult> {
  const user = await requireUser();
  if (!user) return fail([SESSION_MSG]);
  const parsed = qcInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    return done(await submitQcTx(parsed.data, user.email));
  } catch (e) {
    return dbError(e);
  }
}

export async function submitShipmentAction(input: unknown): Promise<MesActionResult> {
  const user = await requireUser();
  if (!user) return fail([SESSION_MSG]);
  const parsed = shipmentInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    return done(await submitShipmentTx(parsed.data, user.email));
  } catch (e) {
    return dbError(e);
  }
}

export async function submitPenangananAction(input: unknown): Promise<MesActionResult> {
  const user = await requireUser();
  if (!user) return fail([SESSION_MSG]);
  const parsed = penangananInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    return done(await submitPenangananTx(parsed.data, user.email));
  } catch (e) {
    return dbError(e);
  }
}

export async function submitReworkStepAction(input: unknown): Promise<MesActionResult> {
  const user = await requireUser();
  if (!user) return fail([SESSION_MSG]);
  const parsed = reworkStepInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    return done(await submitReworkStepTx(parsed.data, user.email));
  } catch (e) {
    return dbError(e);
  }
}

export async function submitCheckAction(input: unknown): Promise<MesActionResult> {
  const user = await requireUser();
  if (!user) return fail([SESSION_MSG]);
  const parsed = checkInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    return done(await submitCheckTx(parsed.data, user.email));
  } catch (e) {
    return dbError(e);
  }
}

export async function submitStageAction(input: unknown): Promise<MesActionResult> {
  const user = await requireUser();
  if (!user) return fail([SESSION_MSG]);
  const parsed = stageInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    return done(await submitStageTx(parsed.data, user.email));
  } catch (e) {
    return dbError(e);
  }
}

export async function cancelAction(input: unknown): Promise<MesActionResult> {
  const user = await requireUser();
  if (!user) return fail([SESSION_MSG]);
  const parsed = cancelInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    const { kind, recordId, reason } = parsed.data;
    return done(await cancelTx(kind as CancelKind, recordId, reason, user.email));
  } catch (e) {
    return dbError(e);
  }
}

/* ---------- Master (khusus ADMIN) ---------- */

async function requireAdmin() {
  const user = await requireUser();
  if (!user) return { user: null, error: fail([SESSION_MSG]) };
  if (user.role !== "ADMIN") {
    return { user: null, error: fail(["Hanya admin yang dapat mengelola data master."]) };
  }
  return { user, error: null };
}

export async function createProductAction(input: unknown): Promise<MesActionResult> {
  const { error } = await requireAdmin();
  if (error) return error;
  const parsed = productInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    const existing = await db.product.findMany({ select: { id: true } });
    const id = nextId("PRD", existing);
    await db.product.create({ data: { id, ...parsed.data, active: true } });
    return done({ ok: true, id, errors: [], message: `Produk tersimpan: ${id}` });
  } catch (e) {
    return dbError(e);
  }
}

export async function setProductActiveAction(input: {
  id: string;
  active: boolean;
}): Promise<MesActionResult> {
  const { error } = await requireAdmin();
  if (error) return error;
  try {
    await db.product.update({ where: { id: input.id }, data: { active: input.active } });
    return done({
      ok: true, id: input.id, errors: [],
      message: `Produk ${input.id} ${input.active ? "diaktifkan" : "dinonaktifkan"}.`,
    });
  } catch (e) {
    return dbError(e);
  }
}

export async function createOperatorAction(input: unknown): Promise<MesActionResult> {
  const { error } = await requireAdmin();
  if (error) return error;
  const parsed = operatorInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    const proc = await db.process.findUnique({ where: { id: parsed.data.processId } });
    if (!proc) return fail([`Proses tidak ditemukan: ${parsed.data.processId}`]);
    const existing = await db.operator.findMany({ select: { id: true } });
    const id = nextId("OP", existing);
    await db.operator.create({ data: { id, ...parsed.data, active: true } });
    return done({ ok: true, id, errors: [], message: `Operator tersimpan: ${id}` });
  } catch (e) {
    return dbError(e);
  }
}

export async function setOperatorActiveAction(input: {
  id: string;
  active: boolean;
}): Promise<MesActionResult> {
  const { error } = await requireAdmin();
  if (error) return error;
  try {
    await db.operator.update({ where: { id: input.id }, data: { active: input.active } });
    return done({
      ok: true, id: input.id, errors: [],
      message: `Operator ${input.id} ${input.active ? "diaktifkan" : "dinonaktifkan"}.`,
    });
  } catch (e) {
    return dbError(e);
  }
}

export async function createColorAction(input: unknown): Promise<MesActionResult> {
  const { error } = await requireAdmin();
  if (error) return error;
  const parsed = colorInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    const dup = await db.color.findUnique({
      where: {
        productName_variant_color: {
          productName: parsed.data.productName,
          variant: parsed.data.variant,
          color: parsed.data.color,
        },
      },
    });
    if (dup) return fail(["Kombinasi produk-varian-warna sudah ada di MASTER_WARNA."]);
    await db.color.create({ data: parsed.data });
    return done({ ok: true, errors: [], message: "Pemetaan warna tersimpan." });
  } catch (e) {
    return dbError(e);
  }
}

export async function createReasonAction(input: unknown): Promise<MesActionResult> {
  const { error } = await requireAdmin();
  if (error) return error;
  const parsed = reasonInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    await db.reasonOption.upsert({
      where: { kind_label: { kind: parsed.data.kind, label: parsed.data.label } },
      update: { active: true },
      create: { kind: parsed.data.kind, label: parsed.data.label },
    });
    return done({ ok: true, errors: [], message: "Pilihan alasan/penanganan tersimpan." });
  } catch (e) {
    return dbError(e);
  }
}

/** ID PO baru: PO-YYMM-NNN dengan urutan per bulan berjalan. */
function nextPoId(existing: { id: string }[]): string {
  const now = new Date();
  const yymm = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const prefix = `PO-${yymm}-`;
  let max = 0;
  for (const r of existing) {
    if (!r.id.startsWith(prefix)) continue;
    const n = parseInt(r.id.slice(prefix.length), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

export async function createPoAction(input: unknown): Promise<MesActionResult> {
  const { error } = await requireAdmin();
  if (error) return error;
  const parsed = poInputSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    const product = await db.product.findUnique({ where: { id: parsed.data.productId } });
    if (!product) return fail([`Produk tidak ditemukan: ${parsed.data.productId}`]);
    if (!product.active) return fail([`Produk ${parsed.data.productId} tidak aktif.`]);
    // Seperti submitPO di Sheets: satu PO per warna akhir per batch.
    const existing = await db.productionOrder.findMany({ select: { id: true, batchId: true, status: true, product: true } });
    const same = existing.find((r) =>
      r.status !== "Cancelled" && r.batchId === parsed.data.batchId &&
      r.product.name === product.name && r.product.variant === product.variant && r.product.color === product.color);
    if (same) return fail([`Sudah ada PO ${same.id} untuk warna dan batch yang sama.`]);
    const id = nextPoId(existing);
    await db.productionOrder.create({
      data: { id, batchId: parsed.data.batchId, productId: parsed.data.productId, target: parsed.data.target, status: "Draft" },
    });
    return done({ ok: true, id, errors: [], message: `PO tersimpan: ${id} (Draft). Release untuk mulai produksi.` });
  } catch (e) {
    return dbError(e);
  }
}

export async function releasePoAction(input: { id: string }): Promise<MesActionResult> {
  const { user, error } = await requireAdmin();
  if (error || !user) return error ?? fail([SESSION_MSG]);
  try {
    return await db.$transaction(async (tx) => {
      const S = await loadSnapshot(tx);
      const po = byId(S.pos, input.id);
      if (!po) return fail([`PO ${input.id} tidak ditemukan.`]);
      if (po.status !== "Draft") {
        return fail([`PO ${po.id} berstatus ${po.status}; hanya Draft yang dapat di-release.`]);
      }
      await tx.productionOrder.update({ where: { id: po.id }, data: { status: "Released" } });
      await persistAudit(
        tx,
        [{
          at: new Date(), action: "RELEASE_PO", record: po.id,
          reason: "Release PO", detail: `Draft -> Released; Target=${po.target}; Batch=${po.batchId}`,
        }],
        user.email,
      );
      return done({ ok: true, id: po.id, errors: [], message: `PO ${po.id} di-release.` });
    });
  } catch (e) {
    return dbError(e);
  }
}

export async function cancelPoAction(input: { id: string }): Promise<MesActionResult> {
  const { user, error } = await requireAdmin();
  if (error || !user) return error ?? fail([SESSION_MSG]);
  try {
    return await db.$transaction(async (tx) => {
      const S = await loadSnapshot(tx);
      const po = byId(S.pos, input.id);
      if (!po) return fail([`PO ${input.id} tidak ditemukan.`]);
      if (po.status !== "Draft" && po.status !== "Released") {
        return fail([`PO ${po.id} berstatus ${po.status} dan tidak dapat dibatalkan dari sini.`]);
      }
      if (S.prod.some((r) => r.poId === po.id) || S.qc.some((r) => r.poId === po.id)) {
        return fail([`PO ${po.id} sudah memiliki transaksi produksi/QC dan tidak dapat dibatalkan.`]);
      }
      await tx.productionOrder.update({ where: { id: po.id }, data: { status: "Cancelled" } });
      await persistAudit(
        tx,
        [{
          at: new Date(), action: "CANCEL_PO", record: po.id,
          reason: "Pembatalan PO sebelum produksi dimulai",
          detail: `${po.status} -> Cancelled`,
        }],
        user.email,
      );
      return done({ ok: true, id: po.id, errors: [], message: `PO ${po.id} dibatalkan.` });
    });
  } catch (e) {
    return dbError(e);
  }
}

export async function resetDataAction(input: { confirm: string }): Promise<MesActionResult> {
  const { user, error } = await requireAdmin();
  if (error || !user) return error ?? fail([SESSION_MSG]);
  if (input?.confirm !== "RESET") return fail(['Ketik RESET (huruf besar) untuk melanjutkan.']);
  try {
    const removed = await db.$transaction((tx) => resetTransactionData(tx, user.email), { isolationLevel: "Serializable", timeout: 60_000 });
    return done({ ok: true, errors: [], message: `Data direset. ${removed.join(", ")}` });
  } catch (e) {
    return dbError(e);
  }
}
