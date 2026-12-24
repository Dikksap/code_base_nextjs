import { describe, expect, it } from 'vitest';
import chain from './fixtures/golden_chain.json';
import { MesEngine, ledger, rsOpen } from '../src/domain';
import { mapMov, mapProd, mapQc, toSnapshot } from './helpers/adapter';

/** Menjalankan n langkah pertama rantai nyata, lalu mengembalikan engine siap pakai. */
function engineAfter(n: number) {
  const S = toSnapshot((chain as any).snapshot);
  let now = new Date((chain as any).start);
  const eng = new MesEngine(S, () => now);
  (chain as any).steps.slice(0, n).forEach((s: any) => {
    now = new Date(s.now);
    s.kind === 'prod' ? eng.submitProduction(mapProd(s.d) as any) : s.kind === 'mov' ? eng.submitMovement(mapMov(s.d) as any) : eng.submitQC(mapQc(s.d) as any);
  });
  return { eng, S, setNow: (d: Date) => { now = d; }, steps: (chain as any).steps as any[] };
}

describe('skenario engine', () => {
  it('Buffing pertama diterima dan PO berstatus In Progress', () => {
    const { S } = engineAfter(1);
    expect(S.prod.at(-1)!.id).toBe('TRX-000032');
    expect(S.pos.find((p) => p.id === 'PO-2612-004')!.status).toBe('In Progress');
  });

  it('transaksi identik dalam 10 menit ditolak (anti ganda)', () => {
    const { eng, setNow, steps } = engineAfter(1);
    setNow(new Date(new Date(steps[0].now).getTime() + 2 * 60000));
    const r = eng.submitProduction(mapProd(steps[0].d) as any);
    expect(r.ok).toBe(false);
  });

  it('tanggal simulasi tidak valid ditolak', () => {
    const { eng, steps } = engineAfter(0);
    const r = eng.submitProduction({ ...(mapProd(steps[0].d) as any), tanggal: 'bukan-tanggal' });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/Tanggal tidak valid/);
  });

  it('pembatalan wajib alasan, dan tidak boleh merusak transaksi turunan', () => {
    const { eng } = engineAfter(3);
    expect(eng.cancel('prod', 'TRX-000032', '').ok).toBe(false);
    const r = eng.cancel('prod', 'TRX-000032', 'salah input');
    expect(r.ok).toBe(false); // sudah ada turunan (perpindahan) yang bergantung
  });

  it('pembatalan transaksi paling akhir berhasil, saldo kembali, dan jejak audit tercatat', () => {
    const { eng, S } = engineAfter(1);
    const before = ledger(S, 'PO-2612-004').started;
    expect(before).toBe(50);
    const r = eng.cancel('prod', 'TRX-000032', 'salah input');
    expect(r.ok).toBe(true);
    expect(ledger(S, 'PO-2612-004').started).toBe(0);
    expect(eng.audit.some((a) => a.action === 'CANCEL' && a.record === 'TRX-000032')).toBe(true);
    expect(eng.cancel('prod', 'TRX-000032', 'lagi').ok).toBe(false); // sudah VOID
  });

  it('rework/scrap tanpa alasan di QC ditolak', () => {
    const qcIdx = (chain as any).steps.findIndex((s: any) => s.kind === 'qc' && s.ok && (Number(s.d.Qty_Rework) > 0 || Number(s.d.Qty_Reject) > 0));
    expect(qcIdx).toBeGreaterThan(0);
    const { eng, steps } = engineAfter(qcIdx);
    const d = { ...(mapQc(steps[qcIdx].d) as any), reworkReason: '', reworkHandling: '', scrapReason: '', scrapHandling: '' };
    const r = eng.submitQC(d);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/alasan/i);
  });

  it('scrap ditutup lewat penanganan; rework hanya selesai lewat RETURN', () => {
    const { eng, S } = engineAfter((chain as any).steps.length);
    const open = rsOpen(S);
    const rw = open.find((o) => o.row.kind === 'Rework');
    const sc = open.find((o) => o.row.kind === 'Scrap');
    if (rw) expect(eng.submitPenanganan({ rsId: rw.row.id, qty: 1, result: 'x' }).ok).toBe(false);
    if (sc) {
      expect(eng.submitPenanganan({ rsId: sc.row.id, qty: sc.left + 1, result: 'Dibuang' }).ok).toBe(false);
      const r = eng.submitPenanganan({ rsId: sc.row.id, qty: sc.left, result: 'Dibuang' });
      expect(r.ok).toBe(true);
      expect(rsOpen(S).find((o) => o.row.id === sc.row.id)).toBeUndefined();
    }
  });
});
