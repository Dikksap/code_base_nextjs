/**
 * Input per tahap, port dari `getStageOptions`/`submitStage` (Code.gs).
 * Buffing/Basecoat/Decal masuk stok bersama. Topcoat mengikat stok ke PO sesuai peringkat jadwal dan
 * mencatat riwayat Buffing-Basecoat-Decal ke PO itu. Assembly membagi unit lolos QC 1 ke PO per ukuran.
 */
import { DUP_WINDOW_MIN, GROUP_SIZE, ID_PREFIX, PO_OPEN } from './config';
import { MesEngine, type Result } from './engine';
import type { StageStatus } from './jadwal/realisasi';
import { cloneSnap, ledger } from './ledger';
import { CHECK_NAME, openDemand, poolHeld, poolStock, poolUnits, poRemain } from './pool';
import { workProcs } from './rework';
import { buildRsRows, colorLabel, productLabel, rsCheck, type RsSource } from './rs';
import type { Num, PoolRow, PoolStage, ProductionOrder, ReasonInput, Snapshot } from './types';
import { act, byId, effectiveNow, isInt, nextId, num, sum } from './util';
import type { MovInput, ProdInput } from './validate';

export type ColorMap = Record<string, { cat: string; decal: string }>;

export const colorMap = (rows: { productName: string; variant: string; color: string; baseCoat: string; decalGroup: string }[]): ColorMap =>
  Object.fromEntries(rows.map((r) => [`${r.productName}|${r.variant}|${r.color}`, { cat: r.baseCoat, decal: r.decalGroup }]));

export interface StageConfig { name: string; pool?: PoolRow['stage']; bind?: boolean; size?: boolean; pickLabel?: string }
export const STAGE_CFG: Record<string, StageConfig> = {
  P01: { name: 'Buffing', pool: 'Buffing' },
  P02: { name: 'Basecoat', pool: 'Basecoat', pickLabel: 'Cat dasar' },
  P03: { name: 'Decal', pool: 'Decal', pickLabel: 'Decal yang dipasang' },
  P04: { name: 'Topcoat', bind: true, pickLabel: 'Warna akhir' },
  P06: { name: 'Assembly', size: true, pickLabel: 'Warna akhir' },
};

export interface StageInput extends ReasonInput {
  proc: string; operatorId: string; pick?: string; size?: string; qty: Num; rework?: Num; scrap?: Num; note?: string; tanggal?: string;
}

/** Peringkat jadwal per PO (angka kecil dikerjakan lebih dulu). PO tanpa peringkat menyusul menurut urutan dibuat. */
export type Rank = Record<string, number>;

/* ---------- Bantu ---------- */

const isOpen = (p: ProductionOrder) => (PO_OPEN as readonly string[]).includes(p.status);

function poGroup(S: Snapshot, po: ProductionOrder) {
  const p = byId(S.products, po.productId);
  return p ? { name: p.name, variant: p.variant, color: p.color, key: `${p.name}|${p.variant}|${p.color}`, pick: `${p.variant}|${p.color}` } : null;
}
const colorOf = (S: Snapshot, W: ColorMap, po: ProductionOrder) => {
  const g = poGroup(S, po);
  return g ? (W[g.key] ?? null) : null;
};
const demandForDecal = (S: Snapshot, W: ColorMap, decal: string) => openDemand(S, (p) => colorOf(S, W, p)?.decal === decal);

/** Ukuran aktif per "varian|warna". */
function sizesOf(S: Snapshot): Record<string, string[]> {
  const by: Record<string, string[]> = {};
  S.products.forEach((p) => {
    if (!p.active || p.size === GROUP_SIZE) return;
    const list = (by[`${p.variant}|${p.color}`] ||= []);
    if (!list.includes(p.size)) list.push(p.size);
  });
  return by;
}

/** Unit lolos QC 1 milik PO yang belum dipindahkan ke Assembly, per transaksi QC. */
function sourceRefs(S: Snapshot, poId: string): { ref: string; qty: number }[] {
  const L = ledger(S, poId), out: { ref: string; qty: number }[] = [];
  Object.entries(L.idx).forEach(([id, e]) => {
    if (e.k !== 'QC' || !('stage' in e.r) || e.r.stage !== 'QC 1') return;
    const rem = e.r.qtyPass - (L.used[`${id}|NORMAL`] || 0);
    if (rem > 0) out.push({ ref: id, qty: rem });
  });
  return out;
}

function orderedCandidates(S: Snapshot, pick: string, rank: Rank): ProductionOrder[] {
  return S.pos
    .map((po, i) => ({ po, order: rank[po.id] ?? 100000 + i }))
    .filter(({ po }) => isOpen(po) && poGroup(S, po)?.pick === pick)
    .sort((a, b) => a.order - b.order)
    .map(({ po }) => po);
}

/* ---------- Pilihan form ---------- */

export interface StageChoice { value: string; label: string; tersedia: number }
/** Target dan realisasi tahap pada satu tanggal (dari jadwal/kapasitas). */
export interface StageTarget {
  day: string;
  daily: number;
  dailyActual: number;
  cumTarget: number;
  cumActual: number;
  status: StageStatus;
}
export interface StageOptions {
  title: string;
  pickLabel: string;
  operators: { id: string; name: string }[];
  choices: StageChoice[];
  sizes: Record<string, string[]>;
  /** Kolom scrap (dan rework) ditampilkan? Buffing tidak punya keduanya. */
  defects: boolean;
  rework: boolean;
  size: boolean;
  sisa: number;
  info: string;
  tanpaMapping: string[];
}

export function stageOptions(S: Snapshot, W: ColorMap, proc: string): StageOptions {
  const cfg = STAGE_CFG[proc]!;
  const st = poolStock(S);
  const out: StageOptions = {
    title: `Input ${cfg.name}`, pickLabel: cfg.pickLabel || '', choices: [], sizes: {},
    operators: S.operators.filter((o) => o.active && o.processId === proc).map((o) => ({ id: o.id, name: o.name ?? o.id })),
    defects: true, rework: true, size: !!cfg.size, sisa: 0, info: '', tanpaMapping: [],
  };
  const open = S.pos.filter(isOpen);

  if (proc === 'P01') {
    out.sisa = Math.max(0, openDemand(S) - poolUnits(st) - poolHeld(S));
    out.info = `Sisa kebutuhan semua PO aktif yang belum punya stok: ${out.sisa} pcs. Buffing tidak dibedakan produk.`;
  } else if (proc === 'P02') {
    const buf = Math.max(0, st.buf);
    const cats = [...new Set(open.flatMap((p) => colorOf(S, W, p)?.cat ?? []))];
    out.choices = cats.map((c) => ({ value: c, label: `${c} (stok Buffing menunggu: ${buf} pcs)`, tersedia: buf }));
  } else if (proc === 'P03') {
    const colors = new Map<string, { cat: string; decal: string }>();
    open.forEach((p) => { const g = colorOf(S, W, p); if (g && !colors.has(g.decal)) colors.set(g.decal, g); });
    out.choices = [...colors.values()].map((g) => {
      const av = Math.max(0, st.cat[g.cat] || 0);
      const need = Math.max(0, demandForDecal(S, W, g.decal) - Math.max(0, st.decal[g.decal] || 0) - poolHeld(S, 'Decal', g.decal));
      return { value: g.decal, label: `${g.decal} (cat ${g.cat} menunggu: ${av} pcs, kebutuhan: ${need})`, tersedia: Math.min(av, need) };
    });
  } else if (proc === 'P04') {
    const seen = new Set<string>();
    open.forEach((p) => {
      const g = poGroup(S, p);
      if (!g) return;
      const color = W[g.key];
      if (!color) {
        const name = `${g.variant} - ${g.color}`;
        if (!out.tanpaMapping.includes(name)) out.tanpaMapping.push(name);
        return;
      }
      if (seen.has(g.pick)) return;
      seen.add(g.pick);
      const av = Math.max(0, st.decal[color.decal] || 0);
      const need = openDemand(S, (q) => poGroup(S, q)?.pick === g.pick);
      out.choices.push({ value: g.pick, label: `${g.variant} - ${g.color} (decal menunggu: ${av}, kebutuhan: ${need})`, tersedia: Math.min(av, need) });
    });
  } else {
    const byPick = new Map<string, StageChoice>();
    open.forEach((p) => {
      const g = poGroup(S, p);
      if (!g) return;
      const c = byPick.get(g.pick) ?? { value: g.pick, label: `${g.variant} - ${g.color}`, tersedia: 0 };
      c.tersedia += sum(sourceRefs(S, p.id), (r) => r.qty);
      byPick.set(g.pick, c);
    });
    out.choices = [...byPick.values()].map((c) => ({ ...c, label: `${c.label} (menunggu: ${c.tersedia} pcs)` }));
    out.sizes = sizesOf(S);
  }
  return out;
}

/* ---------- Rencana operasi ---------- */

/** `refOp` menunjuk operasi sebelumnya yang ID-nya dipakai sebagai referensi perpindahan. */
export type StageOp =
  | { kind: 'pool'; row: Omit<PoolRow, 'timestamp' | 'status'> }
  | { kind: 'rs'; source: RsSource }
  | { kind: 'prod'; data: ProdInput & ReasonInput }
  | { kind: 'mov'; data: MovInput; refOp?: number };

export type StagePlan = { ok: true; ops: StageOp[]; message: string } | { ok: false; errors: string[] };

const reject = (...errors: string[]): StagePlan => ({ ok: false, errors });

export function planStage(S: Snapshot, W: ColorMap, d: StageInput, rank: Rank, now: Date): StagePlan {
  const cfg = STAGE_CFG[d.proc];
  if (!cfg) return reject('Tahap tidak dikenal.');
  const errs: string[] = [];
  const q = num(d.qty);
  const buffing = d.proc === 'P01';
  const rw = Number(d.rework || 0);
  const rj = Number(d.scrap || 0);
  if (!d.operatorId) errs.push('Pilih operator.');
  if (cfg.pickLabel && !d.pick) errs.push(`Pilih ${cfg.pickLabel.toLowerCase()}.`);
  if (cfg.size && !d.size) errs.push('Pilih ukuran.');
  if (!isInt(d.qty) || q <= 0) errs.push('Jumlah harus bilangan bulat lebih dari 0.');
  if (!isInt(rw) || !isInt(rj) || rw < 0 || rj < 0) errs.push('Rework dan scrap harus bilangan bulat, tidak boleh negatif.');
  else if (rw + rj > q) errs.push('Rework + scrap melebihi jumlah dikerjakan.');
  // Rework hasil sendiri di stok bersama: penyebab dan tujuan adalah divisi ini atau sebelumnya.
  const cause = d.reworkCause || d.proc, target = d.reworkTarget || cause;
  if (cfg.pool && rw > 0 && ![cause, target].every((p) => workProcs(d.proc).includes(p))) errs.push('Divisi penyebab/tujuan tidak berlaku untuk titik tolakan ini.');
  if (!errs.length) rsCheck(d, rw, rj, errs);
  const op = d.operatorId ? byId(S.operators, d.operatorId) : null;
  if (d.operatorId && !op) errs.push(`Operator_ID tidak valid: ${d.operatorId}`);
  else if (op && !op.active) errs.push(`Operator ${op.id} tidak aktif.`);
  if (op && op.processId !== d.proc) errs.push(`Operator ${op.id} bertugas di ${op.processId}, bukan ${cfg.name}.`);
  if (errs.length) return { ok: false, errors: errs };

  const st = poolStock(S);
  const ok = q - rw - rj;
  const note = d.note || '';
  const poolId = nextId(ID_PREFIX.pool, S.pool);
  const pick = String(d.pick ?? '');

  /* ---- stok bersama ---- */
  if (cfg.pool) {
    let key = '', cat = '';
    if (buffing) {
      const need = Math.max(0, openDemand(S) - poolUnits(st) - poolHeld(S));
      if (ok + rw > need) return reject(`Jumlah (${ok + rw}) melebihi sisa kebutuhan semua PO aktif yang belum punya stok (${need} pcs).`);
    } else if (d.proc === 'P02') {
      key = cat = pick;
      if (q > st.buf) return reject(`Jumlah (${q}) melebihi stok hasil Buffing yang menunggu (${Math.max(0, st.buf)} pcs).`);
    } else {
      key = pick;
      const color = S.pos.map((p) => colorOf(S, W, p)).find((c) => c?.decal === key);
      if (!color) return reject(`Decal ${key} tidak punya PO aktif.`);
      cat = color.cat;
      const av = st.cat[cat] || 0;
      if (q > av) return reject(`Jumlah (${q}) melebihi stok cat dasar ${cat} yang menunggu (${Math.max(0, av)} pcs).`);
      const need = demandForDecal(S, W, key) - Math.max(0, st.decal[key] || 0) - poolHeld(S, 'Decal', key);
      if (ok + rw > need) return reject(`Jumlah OK (${ok + rw}) melebihi kebutuhan PO aktif untuk ${key} (${Math.max(0, need)} pcs).`);
    }
    const dup = S.pool.find((r) =>
      act(r) && Math.abs(now.getTime() - r.timestamp.getTime()) <= DUP_WINDOW_MIN * 60000 &&
      r.stage === cfg.pool && r.key === key && r.qtyInput === q && r.qtyOk === ok && r.qtyScrap === rj && r.operatorId === d.operatorId && r.note === note);
    if (dup) return reject(`Transaksi duplikat: sama persis dengan ${dup.id} dalam ${DUP_WINDOW_MIN} menit terakhir. Ubah Keterangan bila memang transaksi terpisah.`);

    const ops: StageOp[] = [{ kind: 'pool', row: { id: poolId, stage: cfg.pool, key, baseCoat: cat, qtyInput: q, qtyOk: ok, qtyScrap: rj, operatorId: d.operatorId, note, needsCheck: true } }];
    if (rj > 0) ops.push({ kind: 'rs', source: { stage: cfg.name, refId: poolId, rework: 0, scrap: rj, note, operatorId: d.operatorId, reasons: d } });
    // Titik tolakannya divisi berikutnya, sehingga hasil rework tetap diperiksa sebelum bisa dipakai.
    if (rw > 0) ops.push({ kind: 'rs', source: { stage: CHECK_NAME[cfg.pool as PoolStage], refId: poolId, rework: rw, scrap: 0, note, operatorId: d.operatorId, reasons: { ...d, reworkCause: cause, reworkTarget: target } } });
    return { ok: true, ops, message: `${cfg.name} tersimpan di stok bersama: ${ok} pcs OK${rw ? `, ${rw} rework` : ''}${rj ? `, ${rj} scrap` : ''}.` };
  }

  /* Rework dan scrap dibagi berurutan mengikuti alokasi per PO. */
  let restRw = rw, restRj = rj;
  const split = (qty: number) => {
    const rework = Math.min(restRw, qty), scrap = Math.min(restRj, qty - rework);
    restRw -= rework;
    restRj -= scrap;
    return { qtyInput: qty, qtyOk: qty - rework - scrap, qtyRework: rework, qtyScrap: scrap };
  };
  const reasons: ReasonInput = { reworkCause: d.reworkCause, reworkTarget: d.reworkTarget, reworkReason: d.reworkReason, reworkHandling: d.reworkHandling, scrapReason: d.scrapReason, scrapHandling: d.scrapHandling };
  const cands = orderedCandidates(S, pick, rank);
  const ops: StageOp[] = [];
  const mov = (po: ProductionOrder, productId: string, from: string, to: string, qty: number, operatorId: string, text: string, ref: { refOp: number } | { refId: string }) => {
    ops.push({
      kind: 'mov', refOp: 'refOp' in ref ? ref.refOp : undefined,
      data: { poId: po.id, batchId: po.batchId, productId, fromProcess: from, toProcess: to, type: 'NORMAL', qty, refId: 'refId' in ref ? ref.refId : '', operatorId, note: text, tanggal: d.tanggal } as MovInput,
    });
  };
  const prod = (po: ProductionOrder, productId: string, processId: string, operatorId: string, qty: ReturnType<typeof split>, text: string, extra?: ReasonInput) => {
    ops.push({ kind: 'prod', data: { poId: po.id, batchId: po.batchId, productId, processId, operatorId, ...qty, note: text, tanggal: d.tanggal, ...extra } as ProdInput });
    return ops.length - 1;
  };
  const whole = (n: number) => ({ qtyInput: n, qtyOk: n, qtyRework: 0, qtyScrap: 0 });

  /* ---- Topcoat: ikat stok ke PO (warna akhir) ---- */
  if (cfg.bind) {
    if (!cands.length) return reject('Tidak ada PO aktif untuk warna akhir itu.');
    const color = S.pos.filter((p) => cands.includes(p)).map((p) => colorOf(S, W, p)).filter((c) => c !== null).at(-1);
    if (!color) return reject('Warna ini belum ada di Master Warna.');
    const avail = Math.max(0, st.decal[color.decal] || 0);
    if (q > avail) return reject(`Jumlah (${q}) melebihi stok Decal (${color.decal}) yang menunggu (${avail} pcs).`);
    const plan: { po: ProductionOrder; qty: number }[] = [];
    let rem = q;
    for (const po of cands) {
      const a = Math.min(rem, poRemain(S, po));
      if (a > 0) { plan.push({ po, qty: a }); rem -= a; }
    }
    if (rem > 0) return reject(`Jumlah (${q}) melebihi kebutuhan PO aktif untuk warna ini (${q - rem} pcs).`);

    ops.push({ kind: 'pool', row: { id: poolId, stage: 'Topcoat', key: color.decal, baseCoat: color.cat, qtyInput: q, qtyOk: 0, qtyScrap: 0, operatorId: d.operatorId, note: 'Diikat ke PO di Topcoat' } });
    const lastOp = (stage: PoolRow['stage'], key?: string) => S.pool.filter((r) => act(r) && r.stage === stage && (key === undefined || r.key === key)).at(-1)?.operatorId ?? '';
    const [opB, opC, opD] = [lastOp('Buffing'), lastOp('Basecoat', color.cat), lastOp('Decal', color.decal)];
    const tag = `Alokasi dari stok bersama (${poolId})`;
    for (const { po, qty } of plan) {
      const p1 = prod(po, po.productId, 'P01', opB, whole(qty), tag);
      mov(po, po.productId, 'P01', 'P02', qty, opC, tag, { refOp: p1 });
      const p2 = prod(po, po.productId, 'P02', opC, whole(qty), tag);
      mov(po, po.productId, 'P02', 'P03', qty, opD, tag, { refOp: p2 });
      const p3 = prod(po, po.productId, 'P03', opD, whole(qty), tag);
      mov(po, po.productId, 'P03', 'P04', qty, d.operatorId, tag, { refOp: p3 });
      prod(po, po.productId, 'P04', d.operatorId, split(qty), note, reasons);
    }
    const lines = plan.map(({ po, qty }) => {
      const g = poGroup(S, po)!;
      return `${g.name} - ${g.variant} - ${g.color} (batch ${po.batchId}): ${qty} pcs`;
    });
    return { ok: true, ops, message: `Topcoat tersimpan: ${q} pcs diikat ke PO sesuai rencana dan sekarang berstatus sedang di Topcoat (WIP). Setelah selesai/kering, pindahkan ke QC 1 lewat Input Perpindahan.\n- ${lines.join('\n- ')}` };
  }

  /* ---- Assembly: bagi ke PO per ukuran ---- */
  const plan: { po: ProductionOrder; qty: number; pieces: { ref: string; qty: number }[] }[] = [];
  let rem = q;
  for (const po of cands) {
    if (rem <= 0) break;
    const pieces: { ref: string; qty: number }[] = [];
    for (const r of sourceRefs(S, po.id)) {
      const take = Math.min(r.qty, rem);
      if (take <= 0) break;
      pieces.push({ ref: r.ref, qty: take });
      rem -= take;
    }
    if (pieces.length) plan.push({ po, qty: sum(pieces, (p) => p.qty), pieces });
  }
  if (rem > 0) return reject(`Jumlah (${q}) melebihi yang menunggu di Assembly untuk pilihan ini (${q - rem} pcs). Pastikan QC 1 sudah dicatat dan pilihan benar.`);
  const sized = plan.map(({ po }) => {
    const g = poGroup(S, po)!;
    return S.products.find((p) => p.active && p.name === g.name && p.variant === g.variant && p.color === g.color && p.size === d.size)?.id;
  });
  const missing = sized.findIndex((id) => !id);
  if (missing >= 0) return reject(`Ukuran ${d.size} belum ada di Master Produk untuk ${colorLabel(S, plan[missing]!.po.productId)}.`);

  const auto = 'Otomatis dari Input Assembly';
  plan.forEach(({ po, qty, pieces }, i) => {
    const out = split(qty);
    for (const piece of pieces) mov(po, po.productId, 'P05', 'P06', piece.qty, d.operatorId, auto, { refId: piece.ref });
    const p6 = prod(po, sized[i]!, 'P06', d.operatorId, out, note, reasons);
    if (out.qtyOk > 0) mov(po, sized[i]!, 'P06', 'P07', out.qtyOk, d.operatorId, auto, { refOp: p6 });
  });
  const lines = plan.map(({ po, qty }, i) => `${productLabel(S, sized[i]!)} (batch ${po.batchId}): ${qty} pcs`);
  return { ok: true, ops, message: `Assembly tersimpan: ${q} pcs dibagi ke ${plan.length} PO sesuai rencana.\n- ${lines.join('\n- ')}` };
}

/* ---------- Jalankan ---------- */

/** Jam yang selalu maju 1 ms, agar urutan baris dalam satu submit tetap sama saat dimuat ulang dari database. */
function monotonicClock(): () => Date {
  const base = Date.now();
  let i = 0;
  return () => new Date(base + i++);
}

const refused = (errors: string[]): Result => ({ ok: false, errors, message: `DITOLAK:\n- ${errors.join('\n- ')}` });

/**
 * Jalankan satu input tahap pada `eng`. Atomik: operasi dijalankan pada salinan snapshot dan baru dipindahkan
 * ke `eng` bila semuanya lolos validasi ledger.
 */
export function runStage(eng: MesEngine, W: ColorMap, d: StageInput, rank: Rank, clock: () => Date = monotonicClock()): Result {
  const now = effectiveNow(clock(), d.tanggal);
  if (!now) return refused([`Tanggal tidak valid: ${d.tanggal}. Pilih tanggal dari kalender.`]);
  const plan = planStage(eng.S, W, d, rank, now);
  if (!plan.ok) return refused(plan.errors);

  const work = new MesEngine(cloneSnap(eng.S), clock);
  const ids: string[] = [];
  for (const op of plan.ops) {
    if (op.kind === 'pool') {
      work.S.pool.push({ ...op.row, timestamp: now, status: 'AKTIF' });
      ids.push(op.row.id);
    } else if (op.kind === 'rs') {
      // Tiap operasi `rs` stok bersama berisi satu jenis (scrap atau rework), jadi satu baris log.
      const id = nextId(ID_PREFIX.rs, work.S.rs);
      work.S.rs.push(...buildRsRows(work.S, op.source, () => id, now));
      ids.push(id);
    } else {
      const res = op.kind === 'prod'
        ? work.submitProduction(op.data)
        : work.submitMovement({ ...op.data, refId: op.refOp === undefined ? op.data.refId : ids[op.refOp]! });
      if (!res.ok) return refused(res.errors);
      ids.push(res.id!);
    }
  }
  Object.assign(eng.S, work.S);
  eng.audit.push(...work.audit);
  return { ok: true, id: ids[0], errors: [], message: plan.message };
}
