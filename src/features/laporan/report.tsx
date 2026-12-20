"use client";

import { useMemo, type ReactNode } from "react";
import {
  DataTable,
  createDataColumnHelper,
  type DataTableColumn,
} from "@/components/data-table";
import { pageContainerClass } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { CsvButton } from "./csv-button";
import { num1 } from "./format";

export type ReportCell = string | number;

type ReportRow = { id: string; cells: ReportCell[] };

const reportRowHelper = createDataColumnHelper<ReportRow>();

/**
 * Tabel laporan berbasis TanStack Table: lebar penuh, pencarian, urut kolom,
 * paginasi, angka rata kanan & terformat id-ID, serta unduh CSV opsional.
 */
export function Report({
  title,
  description,
  head,
  rows,
  csv,
  empty = "Belum ada data.",
}: {
  title?: string;
  description?: ReactNode;
  head: string[];
  rows: ReportCell[][];
  csv?: string;
  empty?: string;
}) {
  const data = useMemo<ReportRow[]>(
    () => rows.map((cells, i) => ({ id: String(i), cells })),
    [rows],
  );

  const columns = useMemo<DataTableColumn<ReportRow>[]>(() => {
    return head.map((label, i) => {
      const numeric = rows.some((r) => typeof r[i] === "number");
      return reportRowHelper.accessor((row) => row.cells[i] ?? "", {
        id: `c${i}`,
        header: label,
        sortFn: numeric ? "basic" : "text",
        meta: numeric ? { align: "right" } : undefined,
        cell: ({ getValue }) => {
          const value = getValue();
          if (typeof value === "number") return num1(value);
          return value || "—";
        },
      });
    }) as DataTableColumn<ReportRow>[];
  }, [head, rows]);

  return (
    <section className="space-y-2">
      {title || description ? (
        <div className="min-w-0">
          {title ? (
            <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          ) : null}
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
      ) : null}
      <DataTable
        data={data}
        columns={columns}
        getRowId={(row) => row.id}
        searchPlaceholder="Cari di tabel…"
        searchLabel={`Cari ${title ?? "data"}`}
        itemLabel="baris"
        emptyMessage={empty}
        initialPageSize={25}
        toolbar={csv ? <CsvButton name={csv} head={head} rows={rows} /> : undefined}
      />
    </section>
  );
}

/** Filter GET sederhana; nilai aktif ikut di URL. */
export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <form
      method="get"
      className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3 shadow-sm"
    >
      {children}
      <Button type="submit">Terapkan</Button>
    </form>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return <main className={pageContainerClass}>{children}</main>;
}
