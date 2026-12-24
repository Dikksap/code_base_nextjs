"use client";

import { useState, type ReactNode } from "react";
import {
  createColumnHelper,
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type PaginationState,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Inbox,
  Search,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface DataTableColumnMeta {
  align?: "left" | "right" | "center";
}

/**
 * Fitur TanStack Table yang dipakai bersama oleh seluruh tabel data MES:
 * pencarian global, pengurutan kolom, dan paginasi sisi klien.
 */
export const dataTableFeatures = tableFeatures({
  columnMeta: {} as DataTableColumnMeta,
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  filterFns: { includesString: filterFn_includesString },
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
});

export type DataTableFeatures = typeof dataTableFeatures;
export type DataTableColumn<T extends RowData> = ColumnDef<DataTableFeatures, T>;

/** Helper kolom dengan inferensi nilai yang kuat untuk fitur tabel MES. */
export const createDataColumnHelper = <T extends RowData>() =>
  createColumnHelper<DataTableFeatures, T>();

export interface DataTableProps<T extends RowData> {
  data: T[];
  columns: DataTableColumn<T>[];
  getRowId?: (row: T, index: number) => string;
  searchPlaceholder?: string;
  searchLabel?: string;
  itemLabel?: string;
  emptyMessage?: string;
  emptyIcon?: LucideIcon;
  initialSorting?: SortingState;
  initialPageSize?: number;
  rowClassName?: (row: T) => string | undefined;
  toolbar?: ReactNode;
}

const PAGE_SIZES = [10, 25, 50, 100];

export function DataTable<T extends RowData>({
  data,
  columns,
  getRowId,
  searchPlaceholder = "Cari…",
  searchLabel = "Cari data",
  itemLabel = "data",
  emptyMessage = "Tidak ada data yang cocok.",
  emptyIcon: EmptyIcon = Inbox,
  initialSorting,
  initialPageSize = 10,
  rowClassName,
  toolbar,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting ?? []);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: initialPageSize,
  });
  const [globalFilter, setGlobalFilter] = useState("");

  const table = useTable({
    features: dataTableFeatures,
    columns,
    data,
    getRowId,
    state: { sorting, pagination, globalFilter },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: "includesString",
  });

  const filteredCount = table.getFilteredRowModel().rows.length;
  const pageCount = Math.max(table.getPageCount(), 1);
  const alignClass = (meta: DataTableColumnMeta | undefined) =>
    meta?.align === "right"
      ? "text-right"
      : meta?.align === "center"
        ? "text-center"
        : undefined;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={globalFilter}
            onChange={(e) => {
              setGlobalFilter(e.target.value);
              setPagination((prev) => ({ ...prev, pageIndex: 0 }));
            }}
            placeholder={searchPlaceholder}
            aria-label={searchLabel}
            className="h-9 pl-9"
          />
        </div>
        {toolbar ? <div className="sm:ml-auto">{toolbar}</div> : null}
      </div>

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="hover:bg-transparent">
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={alignClass(header.column.columnDef.meta)}
                  >
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        type="button"
                        className={cn(
                          "inline-flex items-center gap-1.5 uppercase transition-colors hover:text-foreground",
                          header.column.columnDef.meta?.align === "right" && "w-full justify-end",
                        )}
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        <table.FlexRender header={header} />
                        {header.column.getIsSorted() === "asc" ? (
                          <ArrowUp className="size-3.5" />
                        ) : header.column.getIsSorted() === "desc" ? (
                          <ArrowDown className="size-3.5" />
                        ) : (
                          <ChevronsUpDown className="size-3.5 opacity-50" />
                        )}
                      </button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={table.getAllColumns().length}
                  className="py-12 text-center text-muted-foreground"
                >
                  <div className="flex flex-col items-center gap-2">
                    <EmptyIcon className="size-6 opacity-50" />
                    <span>{emptyMessage}</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} className={rowClassName?.(row.original)}>
                  {row.getAllCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={alignClass(cell.column.columnDef.meta)}
                    >
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="tabular-nums">
          {filteredCount === data.length
            ? `${data.length} ${itemLabel}`
            : `${filteredCount} dari ${data.length} ${itemLabel}`}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs">
            <span className="whitespace-nowrap">Baris</span>
            <select
              className="select-field h-8 w-20 rounded-md border border-input bg-card py-1 pl-2.5 text-xs text-foreground shadow-sm transition-colors focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              aria-label="Baris per halaman"
              value={pagination.pageSize}
              onChange={(e) => {
                const pageSize = Number(e.target.value);
                setPagination({ pageIndex: 0, pageSize });
              }}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            size="sm"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft />
            <span className="hidden sm:inline">Sebelumnya</span>
          </Button>
          <span className="px-1 tabular-nums">
            Hal. {Math.min(table.state.pagination.pageIndex + 1, pageCount)} / {pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Kelas seragam untuk tautan/aksi kecil di dalam sel tabel MES. */
export const dataTableMonoClass = "font-mono text-xs";
export const dataTableNumericClass = "text-right tabular-nums";
export const dataTableMutedClass = "text-muted-foreground";
export const dataTableNowrapClass = cn("whitespace-nowrap");
