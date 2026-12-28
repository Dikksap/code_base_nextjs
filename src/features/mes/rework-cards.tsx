/** Posisi kartu rework yang masih terbuka dan riwayat langkahnya (dengan pembatalan). */

import type { CardLot } from "@/domain/rework";
import type { ReworkStepRow } from "@/domain/types";
import { CancelButton } from "./cancel-button";
import { fmtDate, formCardClass } from "./form-ui";
import { procName } from "./rework-names";

export interface OpenCard { id: string; poId: string; label: string; rejectStage: string; lots: CardLot[] }

const cell = "p-2 text-left align-top";

export function ReworkCards({ cards, steps }: { cards: OpenCard[]; steps: ReworkStepRow[] }) {
  if (!cards.length && !steps.length) return null;
  return (
    <section className={formCardClass}>
      <h2 className="text-base font-semibold tracking-tight">Kartu rework terbuka</h2>
      {cards.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>{["Kartu", "PO", "Produk", "Ditolak di", "Posisi"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
            <tbody>
              {cards.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className={cell}>{c.id}</td>
                  <td className={cell}>{c.poId || "Stok bersama"}</td>
                  <td className={cell}>{c.label}</td>
                  <td className={cell}>{c.rejectStage}</td>
                  <td className={cell}>{c.lots.map((l) => `${procName(l.proc)} ${l.qty} pcs`).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Tidak ada kartu terbuka.</p>
      )}
      {steps.length ? (
        <>
          <h3 className="text-sm font-semibold">Langkah rework terakhir</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr>{["ID", "Waktu", "Kartu", "Divisi", "Selesai/Rework/Scrap/Mundur", "Status", ""].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
              <tbody>
                {steps.map((s) => (
                  <tr key={s.id} className="border-t">
                    <td className={cell}>{s.id}</td>
                    <td className={cell}>{fmtDate(s.timestamp)}</td>
                    <td className={cell}>{s.cardId}</td>
                    <td className={cell}>{procName(s.proc)}</td>
                    <td className={`${cell} tabular-nums`}>{s.qtyOk}/{s.qtyRework}/{s.qtyScrap}/{s.qtySendBack}</td>
                    <td className={cell}>{s.status}</td>
                    <td className={cell}>{s.status === "AKTIF" ? <CancelButton kind="rwstep" recordId={s.id} /> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </section>
  );
}
