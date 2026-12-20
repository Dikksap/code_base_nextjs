import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { P } from "@/domain/config";
import { ledger } from "@/domain/ledger";
import { poolStock, poolUnits } from "@/domain/pool";
import { productLabel, rsOpen } from "@/domain/rs";
import { loadSnapshotDb, processName } from "@/features/mes/queries";

export const metadata = { title: "Dashboard MES" };

const STAGES = [P.BUFFING, P.BASECOAT, P.DECAL, P.TOPCOAT, P.QC1, P.ASSEMBLY, P.QC2, P.REWORK];

function statusVariant(s: string): "default" | "secondary" | "outline" | "destructive" {
  if (s === "Completed") return "default";
  if (s === "Cancelled") return "destructive";
  if (s === "In Progress") return "secondary";
  return "outline";
}

export default async function MesDashboardPage() {
  const S = await loadSnapshotDb();
  const pool = poolStock(S.pool);
  const openRs = rsOpen(S);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-10">
      <header>
        <h1 className="text-3xl font-bold">Dashboard Produksi</h1>
        <p className="opacity-70">
          Saldo tiap PO dihitung mesin ledger dari transaksi terakhir yang
          tersimpan. Galat ledger berarti ada data tidak konsisten.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Production Order</h2>
        {S.pos.length === 0 ? (
          <p className="rounded-lg border border-current/20 p-6 text-sm opacity-70">
            Belum ada PO. Admin membuat PO di halaman Master.
          </p>
        ) : (
          <div className="space-y-4">
            {S.pos.map((po) => {
              const L = ledger(S, po.id);
              const pct = po.target > 0 ? Math.min(100, Math.round((L.fg / po.target) * 100)) : 0;
              return (
                <article
                  key={po.id}
                  className="space-y-3 rounded-lg border border-current/20 p-4"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="font-semibold">{po.id}</h3>
                    <span className="text-sm opacity-80">
                      {productLabel(S, po.productId)}
                    </span>
                    <span className="text-sm opacity-70">Batch {po.batchId}</span>
                    <Badge variant={statusVariant(po.status)}>{po.status}</Badge>
                    {L.errors.length > 0 && (
                      <Badge variant="destructive">{L.errors.length} galat ledger</Badge>
                    )}
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-current/10">
                    <div className="h-full bg-foreground" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-sm sm:grid-cols-6">
                    <div><div className="opacity-60">Target</div><div className="font-semibold">{po.target}</div></div>
                    <div><div className="opacity-60">Dimulai</div><div className="font-semibold">{L.started}</div></div>
                    <div><div className="opacity-60">FG</div><div className="font-semibold">{L.fg}</div></div>
                    <div><div className="opacity-60">Terkirim</div><div className="font-semibold">{L.shipped}</div></div>
                    <div><div className="opacity-60">WIP</div><div className="font-semibold">{L.wip}</div></div>
                    <div><div className="opacity-60">Scrap</div><div className="font-semibold">{L.scrap}</div></div>
                  </div>
                  <details className="text-sm">
                    <summary className="cursor-pointer opacity-80">
                      Saldo tahapan &amp; galat ({L.diff >= 0 ? "selisih " : "selisih "}{L.diff})
                    </summary>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {STAGES.map((st) => (
                        <span key={st} className="rounded-md border border-current/20 px-2 py-1">
                          {processName(S, st)}: <strong>{L.bal[st] ?? 0}</strong>
                        </span>
                      ))}
                    </div>
                    {L.errors.length > 0 && (
                      <ul className="mt-2 list-inside list-disc text-destructive">
                        {L.errors.map((e, i) => <li key={`${i}-${e}`}>{e}</li>)}
                      </ul>
                    )}
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-xl font-semibold">Stok Bersama</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kelompok</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Buffing (belum dipakai Basecoat)</TableCell>
                <TableCell className="text-right font-semibold">{pool.buf}</TableCell>
              </TableRow>
              {Object.entries(pool.cat).map(([k, v]) => (
                <TableRow key={`cat-${k}`}>
                  <TableCell>Cat dasar “{k}”</TableCell>
                  <TableCell className="text-right font-semibold">{v}</TableCell>
                </TableRow>
              ))}
              {Object.entries(pool.decal).map(([k, v]) => (
                <TableRow key={`decal-${k}`}>
                  <TableCell>Decal “{k}”</TableCell>
                  <TableCell className="text-right font-semibold">{v}</TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell>Total unit stok bersama</TableCell>
                <TableCell className="text-right font-semibold">{poolUnits(pool)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <Link href="/mes/stok-bersama" className="text-sm underline underline-offset-4">
            Input stok bersama →
          </Link>
        </div>

        <div className="space-y-3">
          <h2 className="text-xl font-semibold">Rework &amp; Scrap Terbuka</h2>
          {openRs.length === 0 ? (
            <p className="rounded-lg border border-current/20 p-6 text-sm opacity-70">
              Tidak ada item terbuka.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Tahap / PO</TableHead>
                  <TableHead className="text-right">Sisa</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {openRs.slice(0, 8).map(({ row, left, status }) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Badge variant={row.kind === "Scrap" ? "destructive" : "secondary"}>
                        {row.kind}
                      </Badge>{" "}
                      {status}
                    </TableCell>
                    <TableCell>{row.stage} • {row.poId || "—"}</TableCell>
                    <TableCell className="text-right font-semibold">{left}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Link href="/mes/rework" className="text-sm underline underline-offset-4">
            Kelola rework &amp; scrap →
          </Link>
        </div>
      </section>
    </main>
  );
}
