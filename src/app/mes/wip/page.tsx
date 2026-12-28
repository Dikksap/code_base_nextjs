import { Suspense } from "react";
import { Layers } from "lucide-react";
import { PageLoading } from "@/components/page-loading";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { colorLabel } from "@/domain/rs";
import { WIP_STAGES, poolWipReport, wipByPo, type PoolLine, type WipRow } from "@/domain/laporan/wip";
import { num } from "@/features/laporan/format";
import { loadPlanning } from "@/features/laporan/queries";
import { Page, Report } from "@/features/laporan/report";

export const metadata = { title: "WIP Monitoring — MES" };

const lines = (rows: PoolLine[]) => rows.map((l) => [l.label, l.input, l.ok, l.scrap, l.out, l.waiting, l.held]);

/** Latar sel makin pekat bila barang yang tertahan makin banyak; angka tetap ditulis. */
const heat = (v: number, max: number) => (v > 0 ? { background: `color-mix(in oklab, var(--primary) ${8 + Math.round((v / max) * 27)}%, transparent)` } : undefined);

const tone = (r: WipRow) =>
  r.status === "SELISIH" ? "bg-red-100 text-red-800"
    : r.status === "Selesai" ? "bg-emerald-100 text-emerald-800"
      : r.status === "WIP - Ada Rework" ? "bg-amber-100 text-amber-800"
        : r.status === "WIP" ? "bg-blue-100 text-blue-800" : "bg-muted text-muted-foreground";

export default function WipPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <WipContent />
    </Suspense>
  );
}

async function WipContent() {
  const { S } = await loadPlanning();
  const byPo = wipByPo(S);
  const pool = poolWipReport(S);
  const poWip = byPo.reduce((t, r) => t + r.total, 0);
  const rework = byPo.reduce((t, r) => t + r.reworkOpen, 0);

  // Buffing/Basecoat/Decal menunggu sebagai stok bersama; mulai Topcoat barang sudah atas nama PO.
  const stations = [
    ...WIP_STAGES.map((s, i) => {
      const held = byPo.reduce((t, r) => t + r.stages[i]!, 0);
      const stock = i < 3 ? pool.stages[i]!.waiting + pool.stages[i]!.held : 0;
      return {
        label: s.label, qty: held + stock,
        hint: i === 0 ? "menunggu Basecoat" : i === 1 ? "menunggu Decal" : i === 2 ? "menunggu Topcoat" : "atas nama PO",
      };
    }),
    { label: "Rework", qty: rework, hint: "sedang dikerjakan ulang" },
  ];
  const most = Math.max(1, ...stations.map((s) => s.qty));
  const bottleneck = stations.reduce((a, b) => (b.qty > a.qty ? b : a));
  const open = byPo.filter((r) => r.status !== "Selesai" && r.status !== "Cancelled");
  const closed = byPo.filter((r) => !open.includes(r));
  const cellMax = Math.max(1, ...open.flatMap((r) => r.stages));
  const problem = pool.check !== "OK" || byPo.some((r) => r.check !== "OK");
  const poolHead = ["Masuk (input)", "Hasil OK", "Reject", "Sudah keluar", "Siap dipakai", "Belum lolos"];

  return (
    <Page>
      <PageHeader icon={Layers} title="WIP Monitoring" description="Barang yang sedang berada di lini produksi: belum jadi Finished Goods." />

      {problem ? (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          Ada saldo yang tidak cocok. Lihat kolom Cek saldo pada rincian di bawah.
        </p>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total WIP", value: num(poWip + pool.total), hint: "pcs di lini produksi" },
          { label: "Di stok bersama", value: num(pool.total), hint: "belum terikat PO" },
          { label: "Atas nama PO", value: num(poWip), hint: `${open.length} PO belum selesai` },
          { label: "Paling menumpuk", value: bottleneck.qty ? bottleneck.label : "-", hint: bottleneck.qty ? `${num(bottleneck.qty)} pcs ${bottleneck.hint}` : "tidak ada antrean" },
        ].map((t) => (
          <Card key={t.label} className="p-4">
            <p className="text-sm font-medium text-muted-foreground">{t.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{t.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Posisi barang di alur produksi</h2>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          {stations.map((s) => (
            <li key={s.label} className={`flex flex-col gap-2 rounded-xl border bg-card p-3 ${s === bottleneck && s.qty ? "border-primary ring-1 ring-primary" : ""}`}>
              <p className="text-sm font-medium">{s.label}</p>
              <p className="text-xl font-semibold tabular-nums">{num(s.qty)}</p>
              <div className="h-1.5 rounded-full bg-muted" aria-hidden>
                <div className="h-1.5 rounded-full bg-primary" style={{ width: `${(Math.max(0, s.qty) / most) * 100}%` }} />
              </div>
              <p className="text-xs text-muted-foreground">{s.hint}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">PO yang belum selesai</h2>
        {open.length ? (
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left">
                  <th className="p-2 font-medium">PO</th>
                  {WIP_STAGES.map((s) => <th key={s.label} className="p-2 text-right font-medium">{s.label}</th>)}
                  <th className="p-2 text-right font-medium">Rework</th>
                  <th className="p-2 text-right font-medium">Jadi / target</th>
                  <th className="p-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {open.map((r) => (
                  <tr key={r.poId} className="border-b last:border-0">
                    <td className="p-2">
                      <p className="font-semibold">{r.poId}</p>
                      <p className="max-w-56 truncate text-xs text-muted-foreground">{colorLabel(S, r.productId)}</p>
                    </td>
                    {r.stages.map((v, i) => (
                      <td key={WIP_STAGES[i]!.label} className="p-2 text-right tabular-nums" style={heat(v, cellMax)}>{v ? num(v) : <span className="text-muted-foreground">·</span>}</td>
                    ))}
                    <td className="p-2 text-right tabular-nums">{r.reworkOpen ? num(r.reworkOpen) : <span className="text-muted-foreground">·</span>}</td>
                    <td className="whitespace-nowrap p-2 text-right tabular-nums">{num(r.fg)} / {num(r.target)}</td>
                    <td className="p-2"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tone(r)}`}>{r.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ) : (
          <p className="text-sm text-muted-foreground">Semua PO sudah selesai.</p>
        )}
        {closed.length ? <p className="text-xs text-muted-foreground">Selesai atau batal: {closed.map((r) => r.poId).join(", ")}.</p> : null}
      </section>

      <details className="space-y-6">
        <summary className="cursor-pointer text-sm font-semibold">Rincian lengkap dan unduh CSV</summary>
        <div className="mt-4 space-y-6">
          <Report
            title="WIP per PO" csv="wip-per-po"
            head={["PO", "Batch", "Produk", ...WIP_STAGES.map((s) => s.label), "Rework Open", "Total WIP", "Posisi terakhir", "Status", "Target", "Qty Started", "Qty FG", "Selisih", "Cek saldo"]}
            rows={byPo.map((r) => [r.poId, r.batchId, colorLabel(S, r.productId), ...r.stages, r.reworkOpen, r.total, r.position, r.status, r.target, r.started, r.fg, r.diff, r.check])}
          />
          <Report title="Stok bersama per tahap" csv="stok-bersama" head={["Tahap", ...poolHead]} rows={lines(pool.stages)} description={`Total WIP stok bersama ${num(pool.total)}. Cek rincian: ${pool.check}.`} />
          <Report title="Rincian Basecoat per cat dasar" head={["Cat dasar", ...poolHead]} rows={lines(pool.baseCoats)} />
          <Report title="Rincian Decal per kelompok decal" head={["Kelompok decal", "Cat dasar", ...poolHead]} rows={pool.decalGroups.map((l) => [l.label, l.extra ?? "-", l.input, l.ok, l.scrap, l.out, l.waiting, l.held])} />
        </div>
      </details>
    </Page>
  );
}
