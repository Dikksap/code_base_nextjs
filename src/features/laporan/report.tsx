/** Blok tabel laporan sisi server: angka rata kanan dan diformat id-ID, CSV opsional. */
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CsvButton } from "./csv-button";
import { num1 } from "./format";

export type ReportCell = string | number;

export function Report({
  title, description, head, rows, csv, empty = "Belum ada data.",
}: {
  title?: string;
  description?: React.ReactNode;
  head: string[];
  rows: ReportCell[][];
  csv?: string;
  empty?: string;
}) {
  return (
    <section className="space-y-3">
      {title || csv ? (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            {title ? <h2 className="text-lg font-semibold tracking-tight">{title}</h2> : null}
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {csv ? <CsvButton name={csv} head={head} rows={rows} /> : null}
        </div>
      ) : null}
      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {head.map((h, i) => (
                <TableHead key={`${i}-${h}`} className={typeof rows[0]?.[i] === "number" ? "text-right" : undefined}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={head.length} className="py-8 text-center text-muted-foreground">{empty}</TableCell>
              </TableRow>
            ) : (
              rows.map((row, r) => (
                <TableRow key={r}>
                  {row.map((v, i) => (
                    <TableCell key={i} className={typeof v === "number" ? "text-right tabular-nums" : undefined}>
                      {typeof v === "number" ? num1(v) : v}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </section>
  );
}

/** Filter GET sederhana; nilai aktif ikut di URL. */
export function FilterBar({ children }: { children: React.ReactNode }) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-3">
      {children}
      <button type="submit" className="h-10 rounded-md border border-input bg-card px-4 text-sm font-medium shadow-sm hover:bg-accent">
        Terapkan
      </button>
    </form>
  );
}

export const isDay = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

export function Page({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-8 sm:px-6">{children}</main>;
}
