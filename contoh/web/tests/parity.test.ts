import { describe, expect, it } from 'vitest';
import golden from './fixtures/golden.json';
import chain from './fixtures/golden_chain.json';
import { MesEngine, ledger, validateMovement, validateProcessSequence, validateProduction, validateQC } from '../src/domain';
import { mapMov, mapProd, mapQc, toSnapshot } from './helpers/adapter';

/**
 * Paritas dengan Code.gs: fixture dibuat dengan menjalankan Code.gs ASLI (tests/gen_golden.js).
 * Hasil validasi, ledger, dan rantai transaksi TypeScript harus identik dengan hasil Code.gs.
 */
describe('paritas dengan Code.gs (data golden)', () => {
  const S = toSnapshot(golden.snapshot as any);
  const ctx = { now: new Date(golden.now) };
  const seqNow = (n: string) => new Date(n);

  it('ledger semua PO sama dengan Code.gs (saldo, started, fg, wip, scrap, selisih, galat)', () => {
    for (const [poId, L] of Object.entries(golden.ledgers as Record<string, any>)) {
      const t = ledger(S, poId);
      const bal = { ...L.bal }; delete bal.P09; // P09 (Repair) sudah dihapus dari model
      expect(t.bal, poId).toEqual(bal);
      expect([t.started, t.fg, t.wip, t.scrap, t.diff], poId).toEqual([L.started, L.fg, L.wip, L.scrap, L.diff]);
      expect(t.errors, poId).toEqual(L.errors);
    }
  });

  it('validateProcessSequence identik untuk semua kombinasi alur', () => {
    for (const s of golden.seqs as any[]) {
      const r = validateProcessSequence(s.f, s.t, s.ty);
      expect([r.ok, r.error ?? null], `${s.ty} ${s.f}->${s.t}`).toEqual([s.ok, s.error]);
    }
  });

  it('4000 kasus validasi acak: hasil ok dan pesan galat identik', () => {
    let okCount = 0;
    for (const c of golden.cases as any[]) {
      const r = c.fn === 'validateProductionTransaction' ? validateProduction(mapProd(c.d) as any, S, ctx)
        : c.fn === 'validateMovement' ? validateMovement(mapMov(c.d) as any, S, ctx) : validateQC(mapQc(c.d) as any, S, ctx);
      expect({ ok: r.ok, errors: r.errors }, `${c.fn} ${JSON.stringify(c.d)}`).toEqual({ ok: c.ok, errors: c.errors });
      if (r.ok) okCount++;
    }
    expect(okCount).toBeGreaterThan(30);
  });

  it('rantai transaksi nyata PO-2612-004: tiap langkah diterima/ditolak sama, ID sama, saldo akhir sama', () => {
    const CS = toSnapshot((chain as any).snapshot);
    let now = new Date((chain as any).start);
    const eng = new MesEngine(CS, () => now);
    for (const [i, s] of (chain as any).steps.entries()) {
      now = seqNow(s.now);
      const r = s.kind === 'prod' ? eng.submitProduction(mapProd(s.d) as any) : s.kind === 'mov' ? eng.submitMovement(mapMov(s.d) as any) : eng.submitQC(mapQc(s.d) as any);
      expect({ ok: r.ok, id: r.id ?? null, errors: r.errors }, `langkah ${i} ${s.kind} ${JSON.stringify(s.d)}`).toEqual({ ok: s.ok, id: s.id, errors: s.errors });
    }
    const L = ledger(CS, 'PO-2612-004'); const g = (chain as any).chainLedger; const bal = { ...g.bal }; delete bal.P09;
    expect(L.bal).toEqual(bal);
    expect([L.started, L.fg, L.wip, L.scrap, L.diff]).toEqual([g.started, g.fg, g.wip, g.scrap, g.diff]);
    expect(L.errors).toEqual(g.errors);
  });

  it('log rework/scrap dan riwayat penanganan otomatis sama dengan Code.gs', () => {
    const CS = toSnapshot((chain as any).snapshot);
    let now = new Date((chain as any).start);
    const eng = new MesEngine(CS, () => now);
    for (const s of (chain as any).steps) {
      now = seqNow(s.now);
      if (s.kind === 'prod') eng.submitProduction(mapProd(s.d) as any); else if (s.kind === 'mov') eng.submitMovement(mapMov(s.d) as any); else eng.submitQC(mapQc(s.d) as any);
    }
    expect(CS.rs.map((x) => ({ id: x.id, jenis: x.kind, tahap: x.stage, po: x.poId, qty: x.qty, alasan: x.reason, cara: x.handling, ref: x.refId }))).toEqual((chain as any).rsLog);
    expect(CS.rsh.map((x) => ({ id: x.id, rs: x.rsId, qty: x.qtyDone, mov: x.refMovementId }))).toEqual((chain as any).rsHist);
  });
});
