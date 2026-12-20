import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  ChevronDown,
  ClipboardList,
  Factory,
  LayoutDashboard,
  PackageCheck,
  RotateCcw,
  Target,
  Truck,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

function statusVariant(s: string): "success" | "destructive" | "info" | "outline" {
  if (s === "Completed") return "success";
  if (s === "Cancelled") return "destructive";
  if (s === "In Progress") return "info";
  return "outline";
}

const nf = new Intl.NumberFormat("id-ID");

export default async function MesDashboardPage() {
  const S = await loadSnapshotDb();
  const pool = poolStock(S.pool);
  const openRs = rsOpen(S);
  const rows = S.pos.map((po) => ({ po, L: ledger(S, po.id) }));
  const totals = rows.reduce(
    (acc, { po, L }) => ({
      target: acc.target + po.target,
      fg: acc.fg + L.fg,
      shipped: acc.shipped + L.shipped,
      wip: acc.wip + L.wip,
    }),
    { target: 0, fg: 0, shipped: 0, wip: 0 },
  );

  const kpis = [
    { label: "Target Produksi", value: totals.target, icon: Target, hint: `${S.pos.length} production order` },
    { label: "Finished Goods", value: totals.fg, icon: PackageCheck, hint: "Total FG dari ledger" },
    { label: "Terkirim", value: totals.shipped, icon: Truck, hint: "Total unit terkirim" },
    { label: "Work In Progress", value: totals.wip, icon: Factory, hint: "Unit masih dalam proses" },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 lg:px-8">
      <PageHeader
        icon={LayoutDashboard}
        title="Dashboard Produksi"
        description="Saldo tiap PO dihitung mesin ledger dari transaksi terakhir yang tersimpan. Galat ledger berarti ada data tidak konsisten."
        actions={
          <Button asChild size="sm">
            <Link href="/mes/produksi">
              <Factory />
              Input Produksi
            </Link>
          </Button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-muted-foreground">{kpi.label}</p>
                  <p className="text-2xl font-semibold tracking-tight tabular-nums">
                    {nf.format(kpi.value)}
                  </p>
                </div>
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">{kpi.hint}</p>
            </Card>
          );
        })}
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <ClipboardList className="size-5 text-muted-foreground" />
          <h2 className="text-lg font-semibold tracking-tight">Production Order</h2>
        </div>
        {S.pos.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/30 px-6 py-10 text-center">
            <ClipboardList className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Belum ada PO</p>
            <p className="text-sm text-muted-foreground">
              Admin membuat PO di halaman Master.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {rows.map(({ po, L }) => {
              const pct = po.target > 0 ? Math.min(100, Math.round((L.fg / po.target) * 100)) : 0;
              const stats = [
                { label: "Target", value: po.target },
                { label: "Dimulai", value: L.started },
                { label: "FG", value: L.fg },
                { label: "Terkirim", value: L.shipped },
                { label: "WIP", value: L.wip },
                { label: "Scrap", value: L.scrap },
              ];
              return (
                <Card key={po.id} className="overflow-hidden">
                  <CardContent className="space-y-4 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold tracking-tight">{po.id}</h3>
                          <Badge variant={statusVariant(po.status)}>{po.status}</Badge>
                          {L.errors.length > 0 && (
                            <Badge variant="destructive">
                              <AlertTriangle className="size-3" />
                              {L.errors.length} galat ledger
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {productLabel(S, po.productId)} · Batch {po.batchId}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          Progres FG
                        </p>
                        <p className="text-lg font-semibold tabular-nums">{pct}%</p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>FG {nf.format(L.fg)}</span>
                        <span>Target {nf.format(po.target)}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-6">
                      {stats.map((s) => (
                        <div key={s.label}>
                          <div className="text-xs text-muted-foreground">{s.label}</div>
                          <div className="font-semibold tabular-nums">{nf.format(s.value)}</div>
                        </div>
                      ))}
                    </div>

                    <details className="group rounded-lg border">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
                        <span>Saldo tahapan &amp; galat (selisih {L.diff})</span>
                        <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="space-y-3 border-t px-3 py-3">
                        <div className="flex flex-wrap gap-2">
                          {STAGES.map((st) => (
                            <span
                              key={st}
                              className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 text-xs"
                            >
                              <span className="text-muted-foreground">{processName(S, st)}</span>
                              <strong className="tabular-nums">{L.bal[st] ?? 0}</strong>
                            </span>
                          ))}
                        </div>
                        {L.errors.length > 0 && (
                          <ul className="list-inside list-disc space-y-0.5 text-sm text-destructive">
                            {L.errors.map((e, i) => (
                              <li key={`${i}-${e}`}>{e}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </details>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col overflow-hidden">
          <CardHeader className="flex-row items-center gap-3 space-y-0 p-5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Boxes className="size-4" />
            </div>
            <div className="space-y-0.5">
              <CardTitle>Stok Bersama</CardTitle>
              <CardDescription>Saldo kelompok yang belum terikat PO</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex-1 px-0 pb-0">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Kelompok</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>Buffing (belum dipakai Basecoat)</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{pool.buf}</TableCell>
                </TableRow>
                {Object.entries(pool.cat).map(([k, v]) => (
                  <TableRow key={`cat-${k}`}>
                    <TableCell>Cat dasar “{k}”</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{v}</TableCell>
                  </TableRow>
                ))}
                {Object.entries(pool.decal).map(([k, v]) => (
                  <TableRow key={`decal-${k}`}>
                    <TableCell>Decal “{k}”</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{v}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/30 hover:bg-muted/30">
                  <TableCell className="font-medium">Total unit stok bersama</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {poolUnits(pool)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
          <CardFooter className="justify-end">
            <Button asChild variant="ghost" size="sm">
              <Link href="/mes/stok-bersama">
                Input stok bersama
                <ArrowRight />
              </Link>
            </Button>
          </CardFooter>
        </Card>

        <Card className="flex flex-col overflow-hidden">
          <CardHeader className="flex-row items-center gap-3 space-y-0 p-5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
              <RotateCcw className="size-4" />
            </div>
            <div className="space-y-0.5">
              <CardTitle>Rework &amp; Scrap Terbuka</CardTitle>
              <CardDescription>Item yang masih menunggu penyelesaian</CardDescription>
            </div>
          </CardHeader>
          {openRs.length === 0 ? (
            <CardContent className="flex-1">
              <div className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed bg-muted/30 py-10 text-center">
                <RotateCcw className="size-5 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Tidak ada item terbuka.</p>
              </div>
            </CardContent>
          ) : (
            <CardContent className="flex-1 px-0 pb-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Jenis</TableHead>
                    <TableHead>Tahap / PO</TableHead>
                    <TableHead className="text-right">Sisa</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {openRs.slice(0, 8).map(({ row, left, status }) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge variant={row.kind === "Scrap" ? "destructive" : "warning"}>
                            {row.kind}
                          </Badge>
                          <span className="text-muted-foreground">{status}</span>
                        </div>
                      </TableCell>
                      <TableCell>{row.stage} • {row.poId || "—"}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{left}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          )}
          <CardFooter className="justify-end">
            <Button asChild variant="ghost" size="sm">
              <Link href="/mes/rework">
                Kelola rework &amp; scrap
                <ArrowRight />
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </section>
    </main>
  );
}
