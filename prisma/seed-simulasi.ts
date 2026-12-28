/**
 * Data simulasi: melanjutkan produksi hari demi hari sampai semua PO selesai, lewat aturan yang sama dengan form web.
 *   npm run db:seed-simulasi              (dry-run, tidak menulis)
 *   npm run db:seed-simulasi -- --commit  (simpan)
 *   npm run db:seed-simulasi -- --skenario=buruk [--commit]
 *       MENGGANTI semua data transaksi (seperti Reset Data): PO baru, produksi selalu di bawah target tiap divisi
 *       (tidak pernah ada target harian/kumulatif yang tercapai) dan selesai melewati semua tenggat, lengkap dengan
 *       downtime, rework/scrap, dan catatan alasan untuk Analisis Selisih.
 * Semua baris ditandai "Simulasi" (keterangan) atau pengguna audit "simulasi".
 */
import { ID_PREFIX, P, PO_OPEN, QC_PROC } from "../src/domain/config";
import { MesEngine } from "../src/domain/engine";
import { buildCalendar } from "../src/domain/jadwal/kalender";
import { demand, STAGES, type StageName } from "../src/domain/jadwal/realisasi";
import { addDays, jakartaDay } from "../src/domain/jadwal/tanggal";
import { cloneSnap } from "../src/domain/ledger";
import { CHECKER, openDemand, poolStock, poolWaiting } from "../src/domain/pool";
import { colorMap, runStage, stageOptions, type StageInput } from "../src/domain/stage";
import { act, byId, nextId } from "../src/domain/util";
import { buildSchedule, type PoPlan } from "../src/domain/jadwal/jadwal";
import type { Snapshot } from "../src/domain/types";
import { loadPlanning } from "../src/features/laporan/queries";
import { movementQueue, qcQueue, reworkQueue } from "../src/features/mes/queries";
import { resetTransactionData } from "../src/features/mes/reset";
import { persistAudit, persistDelta } from "../src/features/mes/snapshot";
import { db } from "../src/lib/db";

const SIZES = ["MD", "LG", "XL", "XXL"];

/** Gangguan skenario buruk. `menit` = downtime per hari kerja; kapasitas turun sebanding (hari kerja 480 menit). */
const GANGGUAN = [
  { dari: "2026-12-28", sampai: "2026-12-30", tahap: [P.BUFFING], menit: 340, penyebab: "Kerusakan Mesin", mesin: "Mesin amplas 2", alasan: "Motor mesin amplas terbakar, menunggu suku cadang" },
  { dari: "2027-01-04", sampai: "2027-01-08", tahap: [P.BASECOAT], menit: 310, penyebab: "Material Habis", mesin: "-", alasan: "Cat dasar Black terlambat dikirim supplier" },
  { dari: "2027-01-11", sampai: "2027-01-15", tahap: [P.DECAL], menit: 330, penyebab: "Material Habis", mesin: "-", alasan: "Stiker decal belum datang dari vendor cetak" },
  { dari: "2027-01-20", sampai: "2027-01-21", tahap: [P.BUFFING, P.BASECOAT, P.DECAL, P.TOPCOAT, P.ASSEMBLY], menit: 270, penyebab: "Listrik Padam", mesin: "Panel utama", alasan: "Pemadaman listrik area pabrik" },
  { dari: "2027-01-25", sampai: "2027-01-29", tahap: [P.TOPCOAT], menit: 350, penyebab: "Maintenance", mesin: "Spray booth 1", alasan: "Filter spray booth rusak, banyak debu menempel di cat" },
  { dari: "2027-02-01", sampai: "2027-02-05", tahap: [P.ASSEMBLY], menit: 380, penyebab: "Tidak Ada Operator", mesin: "-", alasan: "Operator Assembly sakit, tidak ada pengganti" },
];
/** Basis efisiensi skenario buruk: output tiap divisi maksimal 55% kapasitas, dikurangi downtime. */
const EFISIENSI_BURUK = 0.55;
const STAGE_OF: Record<string, StageName> = Object.fromEntries(STAGES.map((s) => [s.pid, s.name])) as Record<string, StageName>;

async function main() {
  const commit = process.argv.includes("--commit");
  const bad = process.argv.includes("--skenario=buruk");
  const p = await loadPlanning();
  const W = colorMap(await db.color.findMany());
  const reasons = await db.reasonOption.findMany();
  const reason = (kind: string) => reasons.filter((r) => String(r.kind) === kind).map((r) => r.label);
  const [why, how] = [reason("REWORK_REASON"), reason("REWORK_HANDLING")];
  const [whyScrap, howScrap] = [reason("SCRAP_REASON"), reason("SCRAP_HANDLING")];

  const plans: Record<string, PoPlan> = bad ? {} : p.plans;
  const before: Snapshot = bad ? await newOrders(p.S, plans) : p.S;
  const S = cloneSnap(before);
  // Kebutuhan dihitung ulang setelah PO baru dibuat, supaya kapasitas Decal campuran tidak memakai nilai tanpa PO.
  const D = demand(S, p.capacity);
  const rank = Object.fromEntries(buildSchedule(S, p.capacity, p.settings, p.holidays, plans).map((r) => [r.poId, r.order]));
  const stamps = [...S.pool, ...S.prod, ...S.mov, ...S.qc, ...S.fg].map((r) => jakartaDay(r.timestamp));
  const from = [addDays([...stamps, addDays(p.settings.startDate, -1)].sort().at(-1)!, 1), p.settings.startDate].sort().at(-1)!;
  const days = buildCalendar(p.settings.startDate, p.holidays)
    .filter((d) => d.day >= from && d.factor > 0);
  let tick = 0, day = from, seq = 0;
  let cal = days[0]!;
  // Jam simulasi mulai 08.00 WIB pada hari yang sedang disimulasikan.
  const clock = () => new Date(Date.parse(`${day}T01:00:00Z`) + tick++ * 1000);
  const eng = new MesEngine(S, clock);
  // Tiap input berjarak 11 menit, di luar jendela pemeriksaan transaksi duplikat (10 menit).
  const note = () => { tick += 660; return `Simulasi ${++seq}`; };
  const must = (r: { ok: boolean; errors: string[] }, what: string) => {
    if (!r.ok) throw new Error(`${day} ${what}: ${r.errors.join("; ")}`);
  };
  const operator = (proc: string) => {
    const list = S.operators.filter((o) => o.active && o.processId === proc);
    if (!list.length) throw new Error(`Tidak ada operator aktif untuk ${proc}.`);
    return list[seq % list.length]!.id;
  };
  const open = () => S.pos.filter((po) => (PO_OPEN as readonly string[]).includes(po.status));
  // Realisasi kumulatif per tahap (hanya dipakai skenario buruk) agar tidak pernah menyentuh target total.
  const cumActual: Record<StageName, number> = { Buffing: 0, Basecoat: 0, Decal: 0, Topcoat: 0, "QC 1": 0, Assembly: 0, "QC 2": 0 };
  const stage = (proc: string, qty: number, extra: Partial<StageInput> = {}) => {
    must(runStage(eng, W, { proc, operatorId: operator(proc), qty, note: note(), tanggal: day, ...extra }, rank, clock), `${proc} ${qty}`);
    // Simulasi: penerima meloloskan semua hasil stok bersama saat itu juga.
    for (const lot of poolWaiting(S)) {
      S.checks.push({ id: nextId(ID_PREFIX.check, S.checks), timestamp: clock(), status: "AKTIF", stage: lot.stage, key: lot.key, baseCoat: lot.baseCoat, qtyPass: lot.qty, qtyRework: 0, qtyScrap: 0, operatorId: operator(CHECKER[lot.stage]), note: "Simulasi" });
    }
    if (bad) cumActual[STAGE_OF[proc]!] += qty;
  };

  const move = () => {
    // "Lanjut" dari QC 1 tidak dipindahkan di sini: Input Assembly yang mencatatnya.
    for (const m of movementQueue(S).filter((x) => x.type !== "NORMAL" || x.fromProcess === P.TOPCOAT)) {
      must(eng.submitMovement({ poId: m.poId, batchId: m.batchId, productId: m.productId, fromProcess: m.fromProcess, toProcess: m.toProcess, type: m.type, qty: m.remaining, refId: m.refId, operatorId: operator(P.QC1), note: note(), tanggal: day }), `pindah ${m.refId}`);
    }
  };
  const incidents = () => (bad ? GANGGUAN.filter((g) => day >= g.dari && day <= g.sampai) : []);
  /** Porsi kapasitas yang tercapai pada satu tahap hari ini. */
  const efficiency = (proc: string) => (!bad ? 1 : EFISIENSI_BURUK * (1 - (incidents().find((g) => (g.tahap as string[]).includes(proc))?.menit ?? 0) / 480));
  /** Target harian satu tahap pada tanggal `cal.cum`, sama seperti dailyRows di laporan. */
  const targetFor = (cal: (typeof days)[number], name: StageName) => {
    const c = D.stageCap[name];
    return Math.round(Math.min(D.need, cal.cum * c) - Math.min(D.need, (cal.cum - cal.factor) * c) + 1e-9);
  };
  /** Kapasitas kerja efektif hari ini. Skenario buruk: selalu di bawah target harian dan sisa target total. */
  const capFor = (name: StageName, proc: string) => {
    let limit = Math.round(D.stageCap[name] * cal.factor * efficiency(proc));
    if (bad) {
      const target = targetFor(cal, name);
      if (target > 0) limit = Math.min(limit, target - 1);
      limit = Math.min(limit, Math.max(0, D.need - 1 - cumActual[name]));
    }
    return Math.max(0, limit);
  };
  const scrapReasons = () => ({ scrapReason: whyScrap[seq % whyScrap.length], scrapHandling: howScrap[seq % howScrap.length] });
  const inspect = (qcStage: "QC 1" | "QC 2") => {
    let left = bad ? capFor(qcStage, QC_PROC[qcStage]!) : Infinity;
    for (const c of qcQueue(S).filter((x) => x.stage === qcStage)) {
      if (left <= 0) break;
      const qty = Math.min(c.remaining, left);
      // Normal: 3% rework di QC 1 tanpa scrap, agar semua PO pasti selesai.
      // Skenario buruk: cacat lebih tinggi saat spray booth bermasalah, tetapi rework tetap dijaga agar target total tidak tersentuh.
      const booth = incidents().some((g) => g.mesin === "Spray booth 1");
      const rework = Math.floor(qty * (!bad ? (qcStage === "QC 1" ? 0.03 : 0) : qcStage === "QC 1" ? (booth ? 0.12 : 0.03) : 0.02));
      const scrap = bad && qcStage === "QC 1" ? Math.floor(qty * (booth ? 0.04 : 0.01)) : 0;
      const pass = qty - rework - scrap;
      const first = Math.ceil(rework * 0.6);
      const line = (i: number, qtyLine: number) => ({ reason: why[(seq + i) % why.length]!, handling: how[(seq + i) % how.length]!, qty: qtyLine, causeProc: [P.TOPCOAT, P.DECAL, P.BASECOAT][(seq + i) % 3]! });
      must(eng.submitQC({
        poId: c.poId, batchId: c.batchId, productId: c.productId, stage: qcStage, refId: c.refId, operatorId: operator(QC_PROC[qcStage]!),
        qtyCheck: qty, qtyPass: pass, qtyRework: rework, qtyScrap: scrap, note: note(), tanggal: day,
        reworkLines: [line(0, first), line(1, rework - first)].filter((l) => l.qty > 0),
        ...(scrap ? scrapReasons() : {}),
      }), `${qcStage} ${c.refId}`);
      if (bad) { cumActual[qcStage] += pass; left -= qty; }
    }
  };
  /** Kerjakan semua kartu rework satu tahap per hari, hilir lebih dulu. */
  const rework = () => {
    for (const proc of [P.QC2, P.ASSEMBLY, P.QC1, P.TOPCOAT, P.DECAL, P.BASECOAT, P.BUFFING]) {
      for (const item of reworkQueue(S, proc, clock())) {
        must(eng.submitReworkStep({
          cardId: item.cardId, proc, round: item.round, operatorId: operator(proc), qtyOk: item.qty, qtyRework: 0, qtyScrap: 0, qtySendBack: 0,
          size: item.sizes[seq % (item.sizes.length || 1)], note: note(), tanggal: day,
        }), `rework ${item.cardId} ${proc}`);
      }
    }
  };
  /** Bagi kapasitas harian ke pilihan yang tersedia. */
  const fill = (proc: string, limit: number) => {
    let left = limit;
    for (const choice of stageOptions(S, W, proc).choices) {
      const now = stageOptions(S, W, proc).choices.find((c) => c.value === choice.value);
      const qty = Math.min(left, now?.tersedia ?? 0);
      if (qty > 0) { stage(proc, qty, { pick: choice.value }); left -= qty; }
    }
  };

  let worked = 0;
  for (const d of days) {
    if (!open().length) break;
    day = d.day;
    cal = d;
    tick = 0;
    worked++;
    // Hilir lebih dulu, sehingga tiap tahap mengerjakan hasil hari sebelumnya.
    rework();
    inspect("QC 2");

    let assembly = capFor("Assembly", P.ASSEMBLY);
    for (const choice of stageOptions(S, W, P.ASSEMBLY).choices) {
      let waiting = Math.min(choice.tersedia, assembly);
      assembly -= waiting;
      for (let i = 0; waiting > 0; i++) {
        const qty = Math.min(waiting, Math.max(20, Math.ceil(choice.tersedia / SIZES.length)));
        stage(P.ASSEMBLY, qty, { pick: choice.value, size: SIZES[(worked + i) % SIZES.length] });
        waiting -= qty;
      }
    }

    inspect("QC 1");
    move();
    fill(P.TOPCOAT, capFor("Topcoat", P.TOPCOAT));
    fill(P.DECAL, capFor("Decal", P.DECAL));

    // Basecoat: tiap cat dasar hanya sebanyak kebutuhan decal-nya.
    let coat = Math.min(capFor("Basecoat", P.BASECOAT), poolStock(S).buf);
    for (const c of stageOptions(S, W, P.BASECOAT).choices) {
      const stock = poolStock(S);
      const decals = new Set(open().flatMap((po) => {
        const item = byId(S.products, po.productId)!;
        const color = W[`${item.name}|${item.variant}|${item.color}`];
        return color?.cat === c.value ? [color.decal] : [];
      }));
      const need = [...decals].reduce((t, decal) => t + Math.max(0, openDemand(S, (po) => {
        const item = byId(S.products, po.productId)!;
        return W[`${item.name}|${item.variant}|${item.color}`]?.decal === decal;
      }) - Math.max(0, stock.decal[decal] || 0)), 0) - Math.max(0, stock.cat[c.value] || 0);
      const qty = Math.min(coat, need);
      if (qty > 0) { stage(P.BASECOAT, qty, { pick: c.value }); coat -= qty; }
    }

    const buffing = Math.min(capFor("Buffing", P.BUFFING), stageOptions(S, W, P.BUFFING).sisa);
    if (buffing > 0) stage(P.BUFFING, buffing);
  }

  const worstDays = bad ? days.map((d) => d.day) : [];
  const downtime = worstDays.flatMap((date) => GANGGUAN.filter((g) => date >= g.dari && date <= g.sampai).flatMap((g) => g.tahap.map((processId) => ({
    at: new Date(`${date}T01:00:00Z`), processId, minutes: g.menit, cause: g.penyebab, machine: g.mesin, note: `Simulasi: ${g.alasan}`,
    startTime: "08:00", endTime: `${String(8 + Math.floor(g.menit / 60)).padStart(2, "0")}:${String(g.menit % 60).padStart(2, "0")}`,
  }))));
  const NAMA: Record<string, string> = { [P.BUFFING]: "Buffing", [P.BASECOAT]: "Basecoat", [P.DECAL]: "Decal", [P.TOPCOAT]: "Topcoat", [P.ASSEMBLY]: "Assembly" };
  const notes = worstDays.flatMap((date) => GANGGUAN.filter((g) => date >= g.dari && date <= g.sampai).flatMap((g) => g.tahap.map((proc) => ({
    date: new Date(`${date}T00:00:00Z`), stage: NAMA[proc]!, reason: g.alasan,
  }))));

  const fg = S.fg.filter(act).reduce((t, f) => t + f.qtyFg, 0);
  const done = S.pos.filter((po) => po.status === "Completed").length;
  console.log(`Simulasi ${from} s/d ${day} (${worked} hari kerja): ${done}/${S.pos.length} PO selesai, FG ${fg} pcs.`);
  console.log(`Baris baru: produksi ${S.prod.length - before.prod.length}, stok bersama ${S.pool.length - before.pool.length}, perpindahan ${S.mov.length - before.mov.length}, QC ${S.qc.length - before.qc.length}, FG ${S.fg.length - before.fg.length}, rework ${S.rs.length - before.rs.length}.`);
  S.pos.filter((po) => po.status !== "Completed").forEach((po) => console.log(`  belum selesai: ${po.id} ${po.status}`));
  const broken = S.pos.flatMap((po) => eng.ledgerOf(po.id).errors.map((e) => `${po.id}: ${e}`));
  if (broken.length) throw new Error(`Ledger tidak konsisten: ${broken.slice(0, 5).join("; ")}`);
  if (bad) {
    const finish = S.pos.map((po) => ({
      po, at: S.fg.filter((f) => act(f) && f.poId === po.id).map((f) => jakartaDay(f.timestamp)).sort().at(-1) ?? null,
    }));
    const late = finish.filter((x) => x.at && plans[x.po.id]?.deadline && x.at > plans[x.po.id]!.deadline!);
    console.log(`Selesai pada ${finish.flatMap((x) => x.at ?? []).sort().at(-1) ?? "-"}, melewati tenggat: ${late.length}/${finish.length} PO.`);
    console.log(`Kumulatif per tahap (target ${D.need}): ${STAGES.map(({ name }) => `${name} ${cumActual[name]}`).join(", ")}.`);
    console.log(`Downtime ${downtime.length} baris (${downtime.reduce((t, d) => t + d.minutes, 0)} menit), catatan alasan ${notes.length}.`);
  }

  if (!commit) return void console.log("Dry-run: tidak ada yang ditulis. Tambahkan --commit untuk menyimpan.");
  await db.$transaction(async (tx) => {
    if (bad) {
      await resetTransactionData(tx, "simulasi");
      await tx.varianceNote.deleteMany({});
      for (const po of before.pos) {
        await tx.productionOrder.create({
          data: { id: po.id, batchId: po.batchId, productId: po.productId, target: po.target, status: "Released", priority: plans[po.id]!.priority, deadline: new Date(`${plans[po.id]!.deadline}T00:00:00Z`) },
        });
      }
      await tx.downtime.createMany({ data: downtime });
      await tx.varianceNote.createMany({ data: notes, skipDuplicates: true });
    }
    await persistDelta(tx, before, S);
    await persistAudit(tx, eng.audit, "simulasi");
  }, { timeout: 600_000, isolationLevel: "Serializable" });
  console.log("Tersimpan ke database.");
}

/** Snapshot tanpa transaksi dengan PO baru: satu per warna akhir, total 5000 pcs, masing-masing berdeadline. */
async function newOrders(S: Snapshot, plans: Record<string, PoPlan>): Promise<Snapshot> {
  const colors = [...new Map(S.products.filter((x) => x.active).map((x) => [`${x.name}|${x.variant}|${x.color}`, x])).values()];
  const targets = colors.map(() => 300);
  for (let left = 5000 - 300 * colors.length; left > 0; left -= 10) targets[Math.floor(Math.random() * targets.length)]! += 10;
  const pos: Snapshot["pos"] = colors.map((product, i) => {
    const id = `PO-${String(i + 1).padStart(2, "0")}`;
    plans[id] = { priority: i + 1, deadline: addDays("2027-01-09", i * 5) };
    return { id, batchId: "BATCH-SIM", productId: product.id, target: targets[i]!, status: "Released" };
  });
  return { ...S, pos, prod: [], mov: [], qc: [], fg: [], ship: [], rs: [], rsh: [], pool: [], rws: [] };
}

main()
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
