"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ambilPengguna, hapusBanyakPengguna, hapusPengguna } from "./api";
import { PenggunaForm } from "./pengguna-form";
import type { Pengguna } from "./schema";

const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  filterFns: { includesString: filterFn_includesString },
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
  rowSelectionFeature,
});

const helper = createColumnHelper<typeof features, Pengguna>();
const DATA_KOSONG: Pengguna[] = [];

type DialogFormState = { mode: "baru" } | { mode: "ubah"; pengguna: Pengguna } | null;
type KonfirmasiHapus = { ids: string[]; keterangan: string } | null;

export function PenggunaTable({ currentUserId }: { currentUserId: string }) {
  const queryClient = useQueryClient();
  const [sorting, setSorting] = useState<SortingState>([{ id: "createdAt", desc: true }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [globalFilter, setGlobalFilter] = useState("");
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [dialogForm, setDialogForm] = useState<DialogFormState>(null);
  const [konfirmasiHapus, setKonfirmasiHapus] = useState<KonfirmasiHapus>(null);

  const query = useQuery({ queryKey: ["pengguna"], queryFn: ambilPengguna });
  const data = query.data ?? DATA_KOSONG;

  const hapusMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length === 1) return hapusPengguna(ids[0]);
      return hapusBanyakPengguna(ids);
    },
    onSuccess: async (_result, ids) => {
      await queryClient.invalidateQueries({ queryKey: ["pengguna"] });
      setRowSelection((prev) => {
        const next = { ...prev };
        for (const id of ids) delete next[id];
        return next;
      });
      setKonfirmasiHapus(null);
      toast.success(ids.length === 1 ? "Pengguna berhasil dihapus." : `${ids.length} pengguna berhasil dihapus.`);
    },
    onError: (error) => toast.error(error.message),
  });

  const columns = useMemo(
    () =>
      helper.columns([
        helper.display({
          id: "select",
          header: () => (
            <input
              type="checkbox"
              aria-label="Pilih semua di halaman ini"
              className="size-4 cursor-pointer accent-primary"
              checked={table.getIsAllPageRowsSelected()}
              ref={(el) => {
                if (el) el.indeterminate = table.getIsSomePageRowsSelected() && !table.getIsAllPageRowsSelected();
              }}
              onChange={(e) => table.toggleAllPageRowsSelected(e.target.checked)}
            />
          ),
          cell: ({ row }) => (
            <input
              type="checkbox"
              aria-label={`Pilih ${row.original.name}`}
              className="size-4 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-40"
              checked={row.getIsSelected()}
              disabled={!row.getCanSelect()}
              onClick={row.getToggleSelectedHandler()}
              readOnly
            />
          ),
        }),
        helper.accessor("name", { header: "Nama", sortFn: "text" }),
        helper.accessor("email", { header: "Email", sortFn: "text" }),
        helper.accessor("role", {
          header: "Peran",
          sortFn: "alphanumeric",
          cell: ({ getValue }) => (
            <Badge variant={getValue() === "ADMIN" ? "default" : "secondary"}>
              {getValue() === "ADMIN" ? "Admin" : "Pengguna"}
            </Badge>
          ),
        }),
        helper.accessor("createdAt", {
          header: "Dibuat",
          // ISO string terurut leksikografis sama dengan urutan waktu.
          sortFn: "alphanumeric",
          cell: ({ getValue }) =>
            new Date(getValue()).toLocaleDateString("id-ID", { dateStyle: "medium" }),
        }),
        helper.display({
          id: "actions",
          header: "Aksi",
          // Tombol langsung, bukan menu dropdown: dialog yang dibuka dari
          // DropdownMenuItem.onSelect rapuh terhadap urutan tutup-menu/
          // buka-dialog antar-layer Radix (dialog bisa langsung tertutup).
          cell: ({ row }) => {
            const pengguna = row.original;
            const diriSendiri = pengguna.id === currentUserId;
            return (
              <div className="flex justify-end gap-0.5">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Ubah ${pengguna.name}`}
                  title="Ubah"
                  onClick={() => setDialogForm({ mode: "ubah", pengguna })}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label={`Hapus ${pengguna.name}`}
                  title={diriSendiri ? "Tidak dapat menghapus akun Anda sendiri" : "Hapus"}
                  disabled={diriSendiri}
                  onClick={() =>
                    setKonfirmasiHapus({ ids: [pengguna.id], keterangan: pengguna.name })
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            );
          },
        }),
      ]),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `table` diuraikan dari state di bawah; kolom hanya bergantung pada identitas user aktif.
    [currentUserId],
  );

  const table = useTable({
    features,
    columns,
    data,
    getRowId: (row) => row.id,
    enableRowSelection: (row) => row.original.id !== currentUserId,
    state: { sorting, pagination, globalFilter, rowSelection },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    onGlobalFilterChange: setGlobalFilter,
    onRowSelectionChange: setRowSelection,
    globalFilterFn: "includesString",
  });

  const selectedIds = table.getSelectedRowIds();

  const totalRows = table.getFilteredRowModel().rows.length;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={globalFilter}
            onChange={(e) => {
              setGlobalFilter(e.target.value);
              setPagination((prev) => ({ ...prev, pageIndex: 0 }));
            }}
            placeholder="Cari nama atau email…"
            className="pl-9"
            aria-label="Cari pengguna"
          />
        </div>
        {selectedIds.length > 0 && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() =>
              setKonfirmasiHapus({
                ids: selectedIds,
                keterangan: `${selectedIds.length} pengguna terpilih`,
              })
            }
          >
            <Trash2 />
            Hapus {selectedIds.length} terpilih
          </Button>
        )}
        <Button className="sm:ml-auto" onClick={() => setDialogForm({ mode: "baru" })}>
          <Plus />
          Tambah Pengguna
        </Button>
      </div>

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="hover:bg-transparent">
                {group.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 uppercase transition-colors hover:text-foreground"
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
            {query.isPending ? (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    Memuat pengguna…
                  </span>
                </TableCell>
              </TableRow>
            ) : query.isError ? (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-destructive">
                  {query.error.message}
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <Users className="size-6 opacity-50" />
                    Tidak ada pengguna yang cocok.
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined}>
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>
          {selectedIds.length > 0
            ? `${selectedIds.length} dari ${totalRows} pengguna dipilih`
            : `${totalRows} pengguna`}
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft />
            Sebelumnya
          </Button>
          <span className="px-1 tabular-nums">
            Hal. {table.state.pagination.pageIndex + 1} / {Math.max(table.getPageCount(), 1)}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            Berikutnya
            <ChevronRight />
          </Button>
        </div>
      </div>

      {dialogForm && (
        <PenggunaForm
          pengguna={dialogForm.mode === "ubah" ? dialogForm.pengguna : null}
          onClose={() => setDialogForm(null)}
        />
      )}

      <Dialog
        open={konfirmasiHapus !== null}
        onOpenChange={(open) => !open && setKonfirmasiHapus(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Pengguna</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus {konfirmasiHapus?.keterangan}? Tindakan ini tidak dapat
              dibatalkan dan sesi pengguna tersebut ikut berakhir.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setKonfirmasiHapus(null)}>
              Batal
            </Button>
            <Button
              variant="destructive"
              disabled={hapusMutation.isPending}
              onClick={() => konfirmasiHapus && hapusMutation.mutate(konfirmasiHapus.ids)}
            >
              {hapusMutation.isPending ? "Menghapus…" : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
