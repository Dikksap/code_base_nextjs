import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { pageContainerClass } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { hasilDivisi, rekapHasil, type Jumlah } from "@/domain/laporan/divisi";
import { num, stamp } from "@/features/laporan/format";
import { loadSnapshotDb } from "@/features/mes/queries";
import { hasTab, type Division } from "./divisions";

/** Catatan terbaru yang ditampilkan di riwayat; total tetap menghitung semuanya. */
const RIWAYAT = 50;

function Row({ title, note, jumlah }: { title: string; note?: string; jumlah: Jumlah }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium break-words">{title}</p>
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <p className="text-base font-semibold">{num(jumlah.ok)} OK</p>
        {jumlah.rework > 0 ? <p className="text-xs text-muted-foreground">{num(jumlah.rework)} rework</p> : null}
        {jumlah.scrap > 0 ? <p className="text-xs text-destructive">{num(jumlah.scrap)} scrap</p> : null}
      </div>
    </div>
  );
}

export async function DivisionHasil({ division }: { division: Division }) {
  const S = await loadSnapshotDb();
  const rows = hasilDivisi(S, division.pids);
  const rekap = rekapHasil(rows);
  const operators = new Map(S.operators.map((o) => [o.id, o.name ?? o.id]));
  const next = hasTab(division.slug, "input") ? "input" : "periksa";

  return (
    <main className={pageContainerClass}>
      <section className="space-y-2">
        <h1 className="text-base font-semibold">Total hasil produksi</h1>
        <Card className="grid grid-cols-3 divide-x text-center">
          {([["OK", rekap.ok], ["Rework", rekap.rework], ["Scrap", rekap.scrap]] as const).map(([label, value]) => (
            <div key={label} className="p-3">
              <p className="text-2xl font-semibold tabular-nums">{num(value)}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </div>
          ))}
        </Card>
        <p className="text-xs text-muted-foreground">Akumulasi semua catatan sejak awal.</p>
      </section>

      {rows.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="Belum ada hasil" description="Hasil yang disimpan divisi ini dijumlahkan di sini.">
          <Button asChild>
            <Link href={`/divisi/${division.slug}/${next}`}>Mulai mencatat</Link>
          </Button>
        </EmptyState>
      ) : (
        <>
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Per jenis</h2>
            <Card className="divide-y">
              {rekap.items.map((item) => <Row key={item.what} title={item.what} jumlah={item} />)}
            </Card>
          </section>
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">Riwayat catatan</summary>
            <Card className="divide-y">
              {rows.slice(0, RIWAYAT).map((r) => (
                <Row key={r.id} title={r.what} note={`${stamp(r.at)}, ${operators.get(r.operatorId) ?? r.operatorId}`} jumlah={r} />
              ))}
            </Card>
            {rows.length > RIWAYAT ? <p className="pt-2 text-xs text-muted-foreground">Menampilkan {RIWAYAT} catatan terbaru dari {num(rows.length)}.</p> : null}
          </details>
        </>
      )}
    </main>
  );
}
