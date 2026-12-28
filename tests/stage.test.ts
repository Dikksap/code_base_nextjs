import { describe, expect, it } from "vitest";
import { MesEngine } from "@/domain/engine";
import { ledger } from "@/domain/ledger";
import { passAll } from "./helpers/pool";
import { colorMap, runStage, stageOptions, type StageInput } from "@/domain/stage";
import type { PoStatus, Snapshot } from "@/domain/types";
import golden from "./fixtures/golden_stage.json";

/** Fixture direkam dari `submitStage` asli (tests/fixtures/gen_golden_stage.mjs). */

const emptySnapshot = (): Snapshot => ({
  products: golden.master.products.map((p) => ({ id: p.Product_ID, name: p.Nama_Produk, variant: p.Varian, color: p.Warna, size: p.Ukuran, active: true })),
  processes: golden.master.processes.map((p) => ({ id: p.Process_ID, name: p.Nama_Proses, kind: p.Jenis_Proses, active: true })),
  operators: golden.master.operators.map((o) => ({ id: o.Operator_ID, name: o.Nama_Operator, processId: o.Process_ID, active: true })),
  pos: golden.master.pos.map((p) => ({ id: p.PO_ID, batchId: p.Batch_ID, productId: p.Product_ID, target: p.Target_Produksi, status: p.Status_PO as PoStatus })),
  prod: [], mov: [], qc: [], fg: [], ship: [], rs: [], rsh: [], pool: [], rws: [], checks: [],
});

const W = colorMap(golden.master.colors.map((c) => ({ productName: c.Nama_Produk, variant: c.Varian, color: c.Warna, baseCoat: c.Cat_Dasar, decalGroup: c.Kelompok_Decal })));
const rank: Record<string, number> = golden.master.rank;

let tick = 0;
const clock = () => new Date(new Date(golden.start).getTime() + 1000 * tick++);

type Raw = Record<string, unknown>;
const stageInput = (d: Raw): StageInput => ({
  proc: String(d.Proc), operatorId: String(d.Operator_ID), pick: String(d.Pilih), size: String(d.Ukuran),
  qty: d.Qty as number,
  // Sengaja berbeda dari Sheets: Code.gs membuang rework/scrap Buffing, web mencatatnya (lihat tes di bawah).
  rework: d.Proc === "P01" ? 0 : (d.Rework as number), scrap: d.Proc === "P01" ? 0 : (d.Reject as number), note: String(d.Keterangan),
  reworkReason: String(d.AlasanRework), reworkHandling: String(d.PenangananRework),
  scrapReason: String(d.AlasanScrap), scrapHandling: String(d.PenangananScrap),
});

/**
 * Teks yang sengaja berbeda dari Sheets: nama sheet diganti nama menu, dan label PO pada pesan Topcoat tetap
 * memuat warna (regex di Code.gs ikut membuang warna bila produk PO "Semua ukuran").
 */
const webText = (s: string) =>
  s.replace("Warna ini belum ada di sheet MASTER_WARNA.", "Warna ini belum ada di Master Warna.")
    .replace("belum ada di MASTER_PRODUK", "belum ada di Master Produk")
    .replaceAll("Helm Falcon - Motif (batch", "Helm Falcon - Motif - BOB (batch");

function replay() {
  tick = 0;
  const eng = new MesEngine(emptySnapshot(), clock);
  const results = golden.steps.map((step) => {
    const d = step.input as Raw;
    if (step.kind === "stage") {
      // Sengaja berbeda: Sheets menolak rework di Basecoat/Decal, web menerimanya. Lewati langkah itu;
      // di Sheets ia ditolak, jadi datanya tidak berubah.
      if ("message" in step && String(step.message).includes("hanya ada scrap")) return { ok: false, errors: [], message: String(step.message) };
      const res = runStage(eng, W, stageInput(d), rank, clock);
      if (res.ok) passAll(eng);
      return res;
    }
    const base = { poId: String(d.PO_ID), batchId: String(d.Batch_ID), productId: String(d.Product_ID), operatorId: String(d.Operator_ID), note: "" };
    if (step.kind === "movement") {
      return eng.submitMovement({ ...base, fromProcess: String(d.From_Process), toProcess: String(d.To_Process), type: String(d.Movement_Type), refId: String(d.Reference_Transaction_ID), qty: d.Qty as number });
    }
    return eng.submitQC({
      ...base, stage: String(d.QC_Stage), refId: String(d.Reference_Transaction_ID), qtyCheck: d.Qty_Check as number,
      qtyPass: d.Qty_Pass as number, qtyRework: d.Qty_Rework as number, qtyScrap: d.Qty_Reject as number,
      reworkReason: String(d.AlasanRework), reworkHandling: String(d.PenangananRework),
    });
  });
  return { eng, results };
}

describe("paritas submitStage", () => {
  const { eng, results } = replay();
  const S = eng.S;

  it("memberi hasil dan pesan yang sama di setiap langkah", () => {
    expect(results.map((r) => ({ ok: r.ok, message: r.message }))).toEqual(
      golden.steps.map((s) => ({ ok: s.ok, message: webText(s.message) })),
    );
  });

  it("menulis stok bersama, produksi, perpindahan, dan log yang sama", () => {
    expect(S.pool.map((r) => ({ Stok_ID: r.id, Tahap: r.stage, Kunci: r.key, Cat_Dasar: r.baseCoat, Qty_Input: r.qtyInput, Qty_OK: r.qtyOk, Qty_Reject: r.qtyScrap, Operator_ID: r.operatorId, Keterangan: r.note }))).toEqual(golden.final.pool);
    expect(S.prod.map((r) => ({ Transaction_ID: r.id, PO_ID: r.poId, Product_ID: r.productId, Process_ID: r.processId, Operator_ID: r.operatorId, Qty_Input: r.qtyInput, Qty_OK: r.qtyOk, Qty_Rework: r.qtyRework, Qty_Reject: r.qtyScrap, Keterangan: r.note }))).toEqual(golden.final.prod);
    expect(S.mov.map((r) => ({ Movement_ID: r.id, PO_ID: r.poId, Product_ID: r.productId, From_Process: r.fromProcess, To_Process: r.toProcess, Qty: r.qty, Reference_Transaction_ID: r.refId, Operator_ID: r.operatorId, Keterangan: r.note }))).toEqual(golden.final.mov);
    expect(S.rs.map((r) => ({ RS_ID: r.id, Jenis: r.kind, Tahap: r.stage, PO_ID: r.poId, Referensi_ID: r.refId, Qty: r.qty, Alasan: r.reason, Cara_Penanganan: r.handling }))).toEqual(golden.final.rs);
  });

  it("menghasilkan ledger, WIP, dan status PO yang sama", () => {
    for (const po of S.pos) {
      const want = golden.final.ledgers[po.id as keyof typeof golden.final.ledgers];
      const got = ledger(S, po.id);
      expect({ po: po.id, status: po.status, started: got.started, wip: got.wip, fg: got.fg, errors: got.errors })
        .toEqual({ po: po.id, status: want.status, started: want.started, wip: want.wip, fg: want.fg, errors: want.errors });
      for (const [stage, qty] of Object.entries(want.bal)) expect([po.id, stage, got.bal[stage] ?? 0]).toEqual([po.id, stage, qty]);
    }
  });

  it("menampilkan pilihan yang sama dengan getStageOptions", () => {
    for (const [proc, want] of Object.entries(golden.final.options)) {
      const got = stageOptions(S, W, proc);
      expect({ proc, sisa: got.sisa, choices: got.choices, sizes: got.sizes, tanpaMapping: got.tanpaMapping }).toEqual({ proc, ...want });
    }
  });
});

describe("penolakan dan atomik", () => {
  const supplied = () => {
    tick = 0;
    const eng = new MesEngine(emptySnapshot(), clock);
    const run = (proc: string, over: Partial<StageInput>) => {
      const res = runStage(eng, W, { proc, operatorId: `OP-00${Number(proc.slice(1))}`, qty: 40, ...over }, rank, clock);
      if (res.ok) passAll(eng);
      return res;
    };
    expect(run("P01", {}).ok).toBe(true);
    expect(run("P02", { pick: "Black" }).ok).toBe(true);
    expect(run("P03", { pick: "Decal BOB" }).ok).toBe(true);
    return { eng, run };
  };

  it("tidak menyimpan apa pun bila baris ke-3 gagal", () => {
    const { eng, run } = supplied();
    // Operator Basecoat hulu dinonaktifkan: stok Topcoat dan produksi P01 lolos, perpindahan P01->P02 gagal.
    eng.S.operators.find((o) => o.id === "OP-002")!.active = false;
    const before = structuredClone({ ...eng.S });
    const r = run("P04", { pick: "Motif|BOB", qty: 10 });
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toContain("tidak aktif");
    expect(eng.S).toEqual(before);
  });

  it("menolak entri stok bersama yang persis sama dalam 10 menit", () => {
    const { eng, run } = supplied();
    expect(run("P01", { qty: 5 }).ok).toBe(true);
    const r = run("P01", { qty: 5 });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain("duplikat");
    expect(eng.S.pool).toHaveLength(4);
  });

  it("mewajibkan alasan scrap", () => {
    const { run } = supplied();
    expect(run("P02", { pick: "Black", qty: 1, scrap: 1 }).errors).toEqual(["Pilih alasan scrap.", "Pilih rencana penanganan scrap."]);
    expect(run("P04", { pick: "Motif|BOB", qty: 2, scrap: 1 }).errors).toEqual(["Pilih alasan scrap.", "Pilih rencana penanganan scrap."]);
  });

  it("mencatat rework dan scrap pada Buffing", () => {
    const { eng, run } = supplied();
    const reasons = { reworkReason: "Cat tidak rata", reworkHandling: "Amplas ulang", scrapReason: "Retak / pecah", scrapHandling: "Dibuang ke limbah" };
    expect(run("P01", { qty: 3, scrap: 1, rework: 1, ...reasons }).ok).toBe(true);
    expect(eng.S.pool.at(-1)).toMatchObject({ qtyInput: 3, qtyOk: 1, qtyScrap: 1 });
  });
});
