import { Suspense } from "react";
import { ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { colorLabel } from "@/domain/rs";
import { PoForm } from "@/features/mes/master-forms";
import { PoTable, type PoTableView } from "@/features/mes/master-tables";
import { loadSnapshotDb } from "@/features/mes/queries";

export const metadata = { title: "Production Order — Master MES" };

export default function MasterPoPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <MasterPoContent />
    </Suspense>
  );
}

async function MasterPoContent() {
  const S = await loadSnapshotDb();

  const poRows: PoTableView[] = [...S.pos].reverse().map((po) => ({
    id: po.id,
    batchId: po.batchId,
    productLabel: colorLabel(S, po.productId),
    target: po.target,
    status: po.status,
  }));

  return (
    <section className="space-y-3">
      <PoForm
        // Satu pilihan per warna akhir; produk pertama di kelompok itu jadi acuan (ukuran ditentukan di Assembly).
        products={[...new Map(S.products.filter((p) => p.active).map((p) => [colorLabel(S, p.id), p])).entries()].map(
          ([label, p]) => ({ id: p.id, label, active: true }),
        )}
      />
      {poRows.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Belum ada PO"
          description="Buat PO Draft terlebih dahulu untuk memulai produksi."
        />
      ) : (
        <PoTable rows={poRows} />
      )}
    </section>
  );
}
