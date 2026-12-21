"use client";

import {
  DataTable,
  createDataColumnHelper,
  dataTableMonoClass,
  type DataTableColumn,
} from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { ActiveToggleButton, PoActionButtons } from "./master-forms";

/**
 * Tabel master MES berbasis TanStack Table: pencarian, urut kolom, dan
 * paginasi. Tombol aksi (ubah status PO / aktif-nonaktif) tetap komponen klien.
 */

function poStatusVariant(
  status: string,
): "success" | "destructive" | "outline" | "info" | "default" {
  if (status === "Completed") return "success";
  if (status === "Cancelled") return "destructive";
  if (status === "Draft") return "outline";
  if (status === "In Progress") return "default";
  return "info";
}

function ActiveBadge({ active }: { active: boolean }) {
  return (
    <Badge variant={active ? "success" : "secondary"}>{active ? "Aktif" : "Nonaktif"}</Badge>
  );
}

/* ---------- Production Order ---------- */

export interface PoTableView {
  id: string;
  batchId: string;
  productLabel: string;
  target: number;
  status: string;
}

const poHelper = createDataColumnHelper<PoTableView>();

const poColumns = poHelper.columns([
  poHelper.accessor("id", {
    header: "PO",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  poHelper.accessor("batchId", { header: "Batch", sortFn: "alphanumeric" }),
  poHelper.accessor("productLabel", { header: "Produk", sortFn: "text" }),
  poHelper.accessor("target", {
    header: "Target",
    sortFn: "basic",
    meta: { align: "right" },
    cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>,
  }),
  poHelper.accessor("status", {
    header: "Status",
    sortFn: "text",
    cell: ({ getValue }) => <Badge variant={poStatusVariant(getValue())}>{getValue()}</Badge>,
  }),
  poHelper.display({
    id: "actions",
    header: "Aksi",
    cell: ({ row }) => <PoActionButtons id={row.original.id} status={row.original.status} />,
  }),
]) as DataTableColumn<PoTableView>[];

export function PoTable({ rows }: { rows: PoTableView[] }) {
  return (
    <DataTable
      data={rows}
      columns={poColumns}
      getRowId={(row) => row.id}
      searchPlaceholder="Cari ID PO, batch, produk…"
      searchLabel="Cari production order"
      itemLabel="production order"
      emptyMessage="Tidak ada PO yang cocok."
    />
  );
}

/* ---------- Produk ---------- */

export interface ProductTableView {
  id: string;
  name: string;
  variant: string;
  color: string;
  size: string;
  active: boolean;
}

const productHelper = createDataColumnHelper<ProductTableView>();

const productColumns = productHelper.columns([
  productHelper.accessor("id", {
    header: "ID",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  productHelper.accessor("name", { header: "Nama", sortFn: "text" }),
  productHelper.accessor("variant", { header: "Varian", sortFn: "text" }),
  productHelper.accessor("color", { header: "Warna", sortFn: "text" }),
  productHelper.accessor("size", { header: "Ukuran", sortFn: "text" }),
  productHelper.accessor("active", {
    header: "Status",
    sortFn: "basic",
    cell: ({ getValue }) => <ActiveBadge active={getValue()} />,
  }),
  productHelper.display({
    id: "actions",
    header: "Aksi",
    cell: ({ row }) => (
      <ActiveToggleButton entity="product" id={row.original.id} active={row.original.active} />
    ),
  }),
]) as DataTableColumn<ProductTableView>[];

export function ProductTable({ rows }: { rows: ProductTableView[] }) {
  return (
    <DataTable
      data={rows}
      columns={productColumns}
      getRowId={(row) => row.id}
      searchPlaceholder="Cari ID, nama, varian, warna…"
      searchLabel="Cari produk"
      itemLabel="produk"
      emptyMessage="Tidak ada produk yang cocok."
    />
  );
}

/* ---------- Operator ---------- */

export interface OperatorTableView {
  id: string;
  name: string;
  processName: string;
  active: boolean;
}

const operatorHelper = createDataColumnHelper<OperatorTableView>();

const operatorColumns = operatorHelper.columns([
  operatorHelper.accessor("id", {
    header: "ID",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  operatorHelper.accessor("name", { header: "Nama", sortFn: "text" }),
  operatorHelper.accessor("processName", { header: "Proses tugas", sortFn: "text" }),
  operatorHelper.accessor("active", {
    header: "Status",
    sortFn: "basic",
    cell: ({ getValue }) => <ActiveBadge active={getValue()} />,
  }),
  operatorHelper.display({
    id: "actions",
    header: "Aksi",
    cell: ({ row }) => (
      <ActiveToggleButton entity="operator" id={row.original.id} active={row.original.active} />
    ),
  }),
]) as DataTableColumn<OperatorTableView>[];

export function OperatorTable({ rows }: { rows: OperatorTableView[] }) {
  return (
    <DataTable
      data={rows}
      columns={operatorColumns}
      getRowId={(row) => row.id}
      searchPlaceholder="Cari ID, nama, proses…"
      searchLabel="Cari operator"
      itemLabel="operator"
      emptyMessage="Tidak ada operator yang cocok."
    />
  );
}

/* ---------- Pemetaan Warna ---------- */

export interface ColorTableView {
  key: string;
  productName: string;
  variant: string;
  color: string;
  baseCoat: string;
  decalGroup: string;
}

const colorHelper = createDataColumnHelper<ColorTableView>();

const colorColumns = colorHelper.columns([
  colorHelper.accessor("productName", { header: "Produk", sortFn: "text" }),
  colorHelper.accessor("variant", { header: "Varian", sortFn: "text" }),
  colorHelper.accessor("color", { header: "Warna", sortFn: "text" }),
  colorHelper.accessor("baseCoat", { header: "Cat dasar", sortFn: "text" }),
  colorHelper.accessor("decalGroup", { header: "Kelompok decal", sortFn: "text" }),
]) as DataTableColumn<ColorTableView>[];

export function ColorTable({ rows }: { rows: ColorTableView[] }) {
  return (
    <DataTable
      data={rows}
      columns={colorColumns}
      getRowId={(row) => row.key}
      searchPlaceholder="Cari produk, varian, warna…"
      searchLabel="Cari pemetaan warna"
      itemLabel="pemetaan warna"
      emptyMessage="Tidak ada pemetaan warna yang cocok."
    />
  );
}
