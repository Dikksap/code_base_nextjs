"use client";

import {
  DataTable,
  createDataColumnHelper,
  dataTableMonoClass,
  dataTableMutedClass,
  type DataTableColumn,
} from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { CancelButton } from "./cancel-button";
import { fmtDate } from "./form-ui";

/**
 * Tabel riwayat MES berbasis TanStack Table: pencarian, pengurutan kolom, dan
 * paginasi seragam di semua halaman. Baris dikirim dari server sebagai objek
 * serializable; aksi (batalkan) dirender di sisi klien.
 */

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant={status === "AKTIF" ? "success" : "destructive"}>{status}</Badge>
  );
}

function TimeCell({ iso }: { iso: string }) {
  return <span className="whitespace-nowrap">{fmtDate(iso)}</span>;
}

const rowVoidClass = (status: string) => (status === "VOID" ? "opacity-60" : undefined);

/* ---------- Produksi ---------- */

export interface ProduksiRowView {
  id: string;
  timestamp: string;
  poId: string;
  process: string;
  operatorId: string;
  qtyInput: number;
  qtyOk: number;
  qtyRework: number;
  qtyScrap: number;
  note: string;
  status: string;
}

const produksiHelper = createDataColumnHelper<ProduksiRowView>();

const produksiColumns = produksiHelper.columns([
  produksiHelper.accessor("id", {
    header: "ID",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  produksiHelper.accessor("timestamp", {
    header: "Waktu",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <TimeCell iso={getValue()} />,
  }),
  produksiHelper.accessor("poId", { header: "PO", sortFn: "alphanumeric" }),
  produksiHelper.accessor("process", { header: "Proses", sortFn: "text" }),
  produksiHelper.accessor("operatorId", { header: "Operator", sortFn: "text" }),
  produksiHelper.accessor((row) => row.qtyInput, {
    id: "qty",
    header: "Input/OK/RW/SC",
    sortFn: "basic",
    meta: { align: "right" },
    cell: ({ row }) => (
      <span className="tabular-nums">
        {row.original.qtyInput}/{row.original.qtyOk}/{row.original.qtyRework}/{row.original.qtyScrap}
      </span>
    ),
  }),
  produksiHelper.accessor("note", {
    header: "Keterangan",
    sortFn: "text",
    cell: ({ getValue }) => <span className={dataTableMutedClass}>{getValue() || "—"}</span>,
  }),
  produksiHelper.accessor("status", {
    header: "Status",
    sortFn: "text",
    cell: ({ getValue }) => <StatusBadge status={getValue()} />,
  }),
  produksiHelper.display({
    id: "actions",
    header: "Aksi",
    cell: ({ row }) =>
      row.original.status === "AKTIF" ? (
        <CancelButton kind="prod" recordId={row.original.id} />
      ) : null,
  }),
]) as DataTableColumn<ProduksiRowView>[];

export function ProduksiHistoryTable({ rows }: { rows: ProduksiRowView[] }) {
  return (
    <DataTable
      data={rows}
      columns={produksiColumns}
      getRowId={(row) => row.id}
      searchPlaceholder="Cari ID, PO, proses, operator…"
      searchLabel="Cari transaksi produksi"
      itemLabel="transaksi produksi"
      emptyMessage="Tidak ada transaksi produksi yang cocok."
      rowClassName={(row) => rowVoidClass(row.status)}
    />
  );
}

/* ---------- Quality Control ---------- */

export interface QcRowView {
  id: string;
  timestamp: string;
  poId: string;
  stage: string;
  refId: string;
  qtyCheck: number;
  qtyPass: number;
  qtyRework: number;
  qtyScrap: number;
  status: string;
}

const qcHelper = createDataColumnHelper<QcRowView>();

const qcColumns = qcHelper.columns([
  qcHelper.accessor("id", {
    header: "ID",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  qcHelper.accessor("timestamp", {
    header: "Waktu",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <TimeCell iso={getValue()} />,
  }),
  qcHelper.accessor("poId", { header: "PO", sortFn: "alphanumeric" }),
  qcHelper.accessor("stage", { header: "Tahap", sortFn: "text" }),
  qcHelper.accessor("refId", {
    header: "Ref",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  qcHelper.accessor((row) => row.qtyCheck, {
    id: "qty",
    header: "Check/Pass/RW/SC",
    sortFn: "basic",
    meta: { align: "right" },
    cell: ({ row }) => (
      <span className="tabular-nums">
        {row.original.qtyCheck}/{row.original.qtyPass}/{row.original.qtyRework}/{row.original.qtyScrap}
      </span>
    ),
  }),
  qcHelper.accessor("status", {
    header: "Status",
    sortFn: "text",
    cell: ({ getValue }) => <StatusBadge status={getValue()} />,
  }),
  qcHelper.display({
    id: "actions",
    header: "Aksi",
    cell: ({ row }) =>
      row.original.status === "AKTIF" ? (
        <CancelButton kind="qc" recordId={row.original.id} />
      ) : null,
  }),
]) as DataTableColumn<QcRowView>[];

export function QcHistoryTable({ rows }: { rows: QcRowView[] }) {
  return (
    <DataTable
      data={rows}
      columns={qcColumns}
      getRowId={(row) => row.id}
      searchPlaceholder="Cari ID, PO, tahap, ref…"
      searchLabel="Cari transaksi QC"
      itemLabel="transaksi QC"
      emptyMessage="Tidak ada transaksi QC yang cocok."
      rowClassName={(row) => rowVoidClass(row.status)}
    />
  );
}

/* ---------- Perpindahan ---------- */

export interface PerpindahanRowView {
  id: string;
  timestamp: string;
  poId: string;
  flow: string;
  type: string;
  refId: string;
  qty: number;
  status: string;
}

const perpindahanHelper = createDataColumnHelper<PerpindahanRowView>();

const perpindahanColumns = perpindahanHelper.columns([
  perpindahanHelper.accessor("id", {
    header: "ID",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  perpindahanHelper.accessor("timestamp", {
    header: "Waktu",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <TimeCell iso={getValue()} />,
  }),
  perpindahanHelper.accessor("poId", { header: "PO", sortFn: "alphanumeric" }),
  perpindahanHelper.accessor("flow", { header: "Alur", sortFn: "text" }),
  perpindahanHelper.accessor("type", { header: "Jenis", sortFn: "text" }),
  perpindahanHelper.accessor("refId", {
    header: "Ref",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  perpindahanHelper.accessor("qty", {
    header: "Qty",
    sortFn: "basic",
    meta: { align: "right" },
    cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>,
  }),
  perpindahanHelper.accessor("status", {
    header: "Status",
    sortFn: "text",
    cell: ({ getValue }) => <StatusBadge status={getValue()} />,
  }),
  perpindahanHelper.display({
    id: "actions",
    header: "Aksi",
    cell: ({ row }) =>
      row.original.status === "AKTIF" ? (
        <CancelButton kind="mov" recordId={row.original.id} />
      ) : null,
  }),
]) as DataTableColumn<PerpindahanRowView>[];

export function PerpindahanHistoryTable({ rows }: { rows: PerpindahanRowView[] }) {
  return (
    <DataTable
      data={rows}
      columns={perpindahanColumns}
      getRowId={(row) => row.id}
      searchPlaceholder="Cari ID, PO, alur, jenis…"
      searchLabel="Cari transaksi perpindahan"
      itemLabel="transaksi perpindahan"
      emptyMessage="Tidak ada transaksi perpindahan yang cocok."
      rowClassName={(row) => rowVoidClass(row.status)}
    />
  );
}

/* ---------- Pengiriman ---------- */

export interface PengirimanRowView {
  id: string;
  timestamp: string;
  fgId: string;
  poId: string;
  qty: number;
  destination: string;
  docRef: string;
  status: string;
}

const pengirimanHelper = createDataColumnHelper<PengirimanRowView>();

const pengirimanColumns = pengirimanHelper.columns([
  pengirimanHelper.accessor("id", {
    header: "ID",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  pengirimanHelper.accessor("timestamp", {
    header: "Waktu",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <TimeCell iso={getValue()} />,
  }),
  pengirimanHelper.accessor("fgId", {
    header: "FG",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  pengirimanHelper.accessor("poId", { header: "PO", sortFn: "alphanumeric" }),
  pengirimanHelper.accessor("qty", {
    header: "Qty",
    sortFn: "basic",
    meta: { align: "right" },
    cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>,
  }),
  pengirimanHelper.accessor("destination", { header: "Tujuan", sortFn: "text" }),
  pengirimanHelper.accessor("docRef", {
    header: "Dokumen",
    sortFn: "text",
    cell: ({ getValue }) => <span className={dataTableMutedClass}>{getValue() || "—"}</span>,
  }),
  pengirimanHelper.accessor("status", {
    header: "Status",
    sortFn: "text",
    cell: ({ getValue }) => <StatusBadge status={getValue()} />,
  }),
  pengirimanHelper.display({
    id: "actions",
    header: "Aksi",
    cell: ({ row }) =>
      row.original.status === "AKTIF" ? (
        <CancelButton kind="ship" recordId={row.original.id} />
      ) : null,
  }),
]) as DataTableColumn<PengirimanRowView>[];

export function PengirimanHistoryTable({ rows }: { rows: PengirimanRowView[] }) {
  return (
    <DataTable
      data={rows}
      columns={pengirimanColumns}
      getRowId={(row) => row.id}
      searchPlaceholder="Cari ID, FG, PO, tujuan…"
      searchLabel="Cari transaksi pengiriman"
      itemLabel="transaksi pengiriman"
      emptyMessage="Tidak ada transaksi pengiriman yang cocok."
      rowClassName={(row) => rowVoidClass(row.status)}
    />
  );
}

/* ---------- Stok Bersama ---------- */

export interface PoolRowView {
  id: string;
  timestamp: string;
  stage: string;
  keyLabel: string;
  qtyInput: number;
  qtyOk: number;
  qtyScrap: number;
  operatorId: string;
  status: string;
}

const poolHelper = createDataColumnHelper<PoolRowView>();

const poolColumns = poolHelper.columns([
  poolHelper.accessor("id", {
    header: "ID",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  poolHelper.accessor("timestamp", {
    header: "Waktu",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <TimeCell iso={getValue()} />,
  }),
  poolHelper.accessor("stage", { header: "Tahap", sortFn: "text" }),
  poolHelper.accessor("keyLabel", { header: "Key / Cat dasar", sortFn: "text" }),
  poolHelper.accessor((row) => row.qtyInput, {
    id: "qty",
    header: "Input/OK/Scrap",
    sortFn: "basic",
    meta: { align: "right" },
    cell: ({ row }) => (
      <span className="tabular-nums">
        {row.original.qtyInput}/{row.original.qtyOk}/{row.original.qtyScrap}
      </span>
    ),
  }),
  poolHelper.accessor("operatorId", { header: "Operator", sortFn: "text" }),
  poolHelper.accessor("status", {
    header: "Status",
    sortFn: "text",
    cell: ({ getValue }) => <StatusBadge status={getValue()} />,
  }),
]) as DataTableColumn<PoolRowView>[];

export function PoolHistoryTable({ rows }: { rows: PoolRowView[] }) {
  return (
    <DataTable
      data={rows}
      columns={poolColumns}
      getRowId={(row) => row.id}
      searchPlaceholder="Cari ID, tahap, cat dasar, operator…"
      searchLabel="Cari entri stok bersama"
      itemLabel="entri stok bersama"
      emptyMessage="Tidak ada entri stok bersama yang cocok."
      rowClassName={(row) => rowVoidClass(row.status)}
    />
  );
}

/* ---------- Rework & Scrap ---------- */

export interface RsLogRowView {
  id: string;
  kind: "Rework" | "Scrap";
  stagePo: string;
  productLabel: string;
  reason: string;
  handling: string;
  done: number;
  qty: number;
  progressStatus: string;
  status: string;
}

const rsLogHelper = createDataColumnHelper<RsLogRowView>();

const rsLogColumns = rsLogHelper.columns([
  rsLogHelper.accessor("id", {
    header: "ID",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  rsLogHelper.accessor("kind", {
    header: "Jenis",
    sortFn: "text",
    cell: ({ getValue }) => (
      <Badge variant={getValue() === "Scrap" ? "destructive" : "warning"}>{getValue()}</Badge>
    ),
  }),
  rsLogHelper.accessor("stagePo", {
    header: "Tahap / PO",
    sortFn: "text",
    cell: ({ row }) => (
      <>
        {row.original.stagePo}
        <div className={`text-xs ${dataTableMutedClass}`}>{row.original.productLabel}</div>
      </>
    ),
  }),
  rsLogHelper.accessor("reason", { header: "Alasan", sortFn: "text" }),
  rsLogHelper.accessor("handling", { header: "Penanganan", sortFn: "text" }),
  rsLogHelper.accessor((row) => (row.qty > 0 ? row.done / row.qty : 0), {
    id: "progress",
    header: "Progres",
    sortFn: "basic",
    meta: { align: "right" },
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {row.original.done}/{row.original.qty} ({row.original.progressStatus})
      </span>
    ),
  }),
  rsLogHelper.accessor("status", {
    header: "Status",
    sortFn: "text",
    cell: ({ getValue }) => <StatusBadge status={getValue()} />,
  }),
]) as DataTableColumn<RsLogRowView>[];

export function RsLogTable({ rows }: { rows: RsLogRowView[] }) {
  return (
    <DataTable
      data={rows}
      columns={rsLogColumns}
      getRowId={(row) => row.id}
      searchPlaceholder="Cari ID, tahap, PO, alasan…"
      searchLabel="Cari log rework/scrap"
      itemLabel="log rework/scrap"
      emptyMessage="Tidak ada log rework/scrap yang cocok."
      rowClassName={(row) => rowVoidClass(row.status)}
    />
  );
}

export interface RshRowView {
  id: string;
  timestamp: string;
  rsId: string;
  qtyDone: number;
  result: string;
  refMovementId: string;
  status: string;
}

const rshHelper = createDataColumnHelper<RshRowView>();

const rshColumns = rshHelper.columns([
  rshHelper.accessor("id", {
    header: "ID",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  rshHelper.accessor("timestamp", {
    header: "Waktu",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <TimeCell iso={getValue()} />,
  }),
  rshHelper.accessor("rsId", {
    header: "RS",
    sortFn: "alphanumeric",
    cell: ({ getValue }) => <span className={dataTableMonoClass}>{getValue()}</span>,
  }),
  rshHelper.accessor("qtyDone", {
    header: "Qty selesai",
    sortFn: "basic",
    meta: { align: "right" },
    cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>,
  }),
  rshHelper.accessor("result", {
    header: "Hasil",
    sortFn: "text",
    cell: ({ row }) => (
      <>
        {row.original.result}
        {row.original.refMovementId ? (
          <span className={`block text-xs ${dataTableMutedClass}`}>
            otomatis dari {row.original.refMovementId}
          </span>
        ) : null}
      </>
    ),
  }),
  rshHelper.accessor("status", {
    header: "Status",
    sortFn: "text",
    cell: ({ getValue }) => <StatusBadge status={getValue()} />,
  }),
  rshHelper.display({
    id: "actions",
    header: "Aksi",
    cell: ({ row }) =>
      row.original.status === "AKTIF" && !row.original.refMovementId ? (
        <CancelButton kind="rsh" recordId={row.original.id} />
      ) : null,
  }),
]) as DataTableColumn<RshRowView>[];

export function RshHistoryTable({ rows }: { rows: RshRowView[] }) {
  return (
    <DataTable
      data={rows}
      columns={rshColumns}
      getRowId={(row) => row.id}
      searchPlaceholder="Cari ID, RS, hasil…"
      searchLabel="Cari riwayat penanganan"
      itemLabel="riwayat penanganan"
      emptyMessage="Tidak ada riwayat penanganan yang cocok."
      rowClassName={(row) => rowVoidClass(row.status)}
    />
  );
}
