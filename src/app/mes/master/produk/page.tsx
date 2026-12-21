import { Suspense } from "react";
import { Package } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { ProductForm } from "@/features/mes/master-forms";
import { ProductTable, type ProductTableView } from "@/features/mes/master-tables";
import { loadSnapshotDb } from "@/features/mes/queries";

export const metadata = { title: "Produk — Master MES" };

export default function MasterProdukPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <MasterProdukContent />
    </Suspense>
  );
}

async function MasterProdukContent() {
  const S = await loadSnapshotDb();

  const productRows: ProductTableView[] = [...S.products].reverse().map((p) => ({
    id: p.id,
    name: p.name,
    variant: p.variant,
    color: p.color,
    size: p.size,
    active: p.active,
  }));

  return (
    <section className="space-y-3">
      <ProductForm />
      {productRows.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Belum ada produk"
          description="Tambahkan produk terlebih dahulu melalui form di atas."
        />
      ) : (
        <ProductTable rows={productRows} />
      )}
    </section>
  );
}
