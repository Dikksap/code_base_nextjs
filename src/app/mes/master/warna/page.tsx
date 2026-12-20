import { Palette } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { ColorForm } from "@/features/mes/master-forms";
import { ColorTable, type ColorTableView } from "@/features/mes/master-tables";
import { colorsList } from "@/features/mes/queries";

export const metadata = { title: "Pemetaan Warna — Master MES" };

export default async function MasterWarnaPage() {
  const colors = await colorsList();

  const colorRows: ColorTableView[] = colors.map((c, i) => ({
    key: `${c.productName}-${c.variant}-${c.color}-${i}`,
    productName: c.productName,
    variant: c.variant,
    color: c.color,
    baseCoat: c.baseCoat,
    decalGroup: c.decalGroup,
  }));

  return (
    <section className="space-y-3">
      <ColorForm />
      {colorRows.length === 0 ? (
        <EmptyState
          icon={Palette}
          title="Belum ada pemetaan warna"
          description="Tambahkan pemetaan produk ke cat dasar dan kelompok decal."
        />
      ) : (
        <ColorTable rows={colorRows} />
      )}
    </section>
  );
}
