/** Hasil produksi satu divisi: apa yang dicatat divisi itu, untuk tab "Hasil Produksi". */
import { P } from "../config";
import { addDays, jakartaDay } from "../jadwal/tanggal";
import { poolOrigin } from "../pool";
import { isCard, isPoolCard, rejectPid } from "../rework";
import { colorLabel } from "../rs";
import type { Snapshot } from "../types";
import { act, sum } from "../util";

export interface HasilRow { id: string; at: Date; what: string; operatorId: string; ok: number; rework: number; scrap: number }
export interface HasilDay { day: string; ok: number; rework: number; scrap: number; rows: HasilRow[] }

/** Divisi stok bersama: nama di tabel pool dan sebutan kuncinya. */
const POOL: Record<string, { stage: string; keyLabel: string }> = {
  [P.BUFFING]: { stage: "Buffing", keyLabel: "" },
  [P.BASECOAT]: { stage: "Basecoat", keyLabel: "Cat dasar" },
  [P.DECAL]: { stage: "Decal", keyLabel: "Decal" },
};
const QC_STAGE: Record<string, string> = { [P.QC1]: "QC 1", [P.QC2]: "QC 2" };

/** Terbaru dulu. */
export function hasilDivisi(S: Snapshot, pids: string[]): HasilRow[] {
  const po = (r: { poId: string; productId: string }) => `${colorLabel(S, r.productId)} (${r.poId})`;
  const rows = pids.flatMap((pid): HasilRow[] => {
    const out: HasilRow[] = [];
    const pool = POOL[pid];
    if (pool) {
      for (const r of S.pool.filter((r) => act(r) && r.stage === pool.stage)) {
        out.push({ id: r.id, at: r.timestamp, what: pool.keyLabel ? `${pool.keyLabel} ${r.key}` : "Stok bersama", operatorId: r.operatorId, ok: r.qtyOk, rework: r.qtyInput - r.qtyOk - r.qtyScrap, scrap: r.qtyScrap });
      }
    }
    const qc = QC_STAGE[pid];
    if (qc) {
      for (const r of S.qc.filter((r) => act(r) && r.stage === qc && !r.cardStepId)) {
        out.push({ id: r.id, at: r.timestamp, what: `${qc}: ${po(r)}`, operatorId: r.operatorId, ok: r.qtyPass, rework: r.qtyRework, scrap: r.qtyScrap });
      }
    } else {
      // Baris "Alokasi dari stok bersama" adalah catatan otomatis Topcoat, bukan input divisi itu.
      for (const r of S.prod.filter((r) => act(r) && r.processId === pid && !r.cardStepId && !r.note.startsWith("Alokasi dari stok bersama"))) {
        out.push({ id: r.id, at: r.timestamp, what: po(r), operatorId: r.operatorId, ok: r.qtyOk, rework: r.qtyRework, scrap: r.qtyScrap });
      }
    }
    // Pengerjaan kartu rework. Periksa ulang kartu stok bersama adalah hasil divisi lain, jadi dilewati.
    for (const s of S.rws.filter((s) => act(s) && s.proc === pid)) {
      const card = S.rs.find((r) => r.id === s.cardId && isCard(r));
      if (!card || (isPoolCard(card) && pid === rejectPid(card.stage))) continue;
      out.push({ id: s.id, at: s.timestamp, what: `Rework: ${isPoolCard(card) ? poolOrigin(S, card) : po(card)}`, operatorId: s.operatorId, ok: s.qtyOk, rework: s.qtyRework + s.qtySendBack, scrap: s.qtyScrap });
    }
    return out;
  });
  return rows.sort((a, b) => b.at.getTime() - a.at.getTime() || b.id.localeCompare(a.id));
}

/** Kelompokkan per tanggal Jakarta, `days` hari terakhir sampai `today`. Urutan baris dipertahankan. */
export function hasilPerHari(rows: HasilRow[], today: string, days = 7): HasilDay[] {
  const from = addDays(today, 1 - days);
  const byDay = new Map<string, HasilRow[]>();
  for (const r of rows) {
    const day = jakartaDay(r.at);
    if (day < from || day > today) continue;
    byDay.set(day, [...(byDay.get(day) ?? []), r]);
  }
  return [...byDay].sort(([a], [b]) => b.localeCompare(a)).map(([day, list]) => ({
    day, rows: list, ok: sum(list, (r) => r.ok), rework: sum(list, (r) => r.rework), scrap: sum(list, (r) => r.scrap),
  }));
}
