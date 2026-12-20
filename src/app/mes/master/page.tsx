import { redirect } from "next/navigation";
import {
  ClipboardList,
  ListPlus,
  Package,
  Palette,
  Settings2,
  UserRound,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { productLabel } from "@/domain/rs";
import {
  ColorTable,
  OperatorTable,
  PoTable,
  ProductTable,
  type ColorTableView,
  type OperatorTableView,
  type PoTableView,
  type ProductTableView,
} from "@/features/mes/master-tables";
import {
  ColorForm,
  OperatorForm,
  PoForm,
  ProductForm,
  ReasonForm,
} from "@/features/mes/master-forms";
import {
  colorsList,
  loadSnapshotDb,
  processName,
  reasonsByKind,
} from "@/features/mes/queries";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Master MES" };

const KIND_LABEL: Record<string, string> = {
  REWORK_REASON: "Alasan rework",
  REWORK_HANDLING: "Penanganan rework",
  SCRAP_REASON: "Alasan scrap",
  SCRAP_HANDLING: "Penanganan scrap",
};

function SectionTitle({
  icon: IconComponent,
  title,
}: {
  icon: typeof Settings2;
  title: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <IconComponent className="size-5 text-muted-foreground" />
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
    </div>
  );
}

export default async function MesMasterPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/beranda");

  const S = await loadSnapshotDb();
  const [colors, reasons] = await Promise.all([colorsList(), reasonsByKind()]);

  const poRows: PoTableView[] = [...S.pos].reverse().map((po) => ({
    id: po.id,
    batchId: po.batchId,
    productLabel: productLabel(S, po.id),
    target: po.target,
    status: po.status,
  }));
  const productRows: ProductTableView[] = [...S.products].reverse().map((p) => ({
    id: p.id,
    name: p.name,
    variant: p.variant,
    color: p.color,
    size: p.size,
    active: p.active,
  }));
  const operatorRows: OperatorTableView[] = [...S.operators].reverse().map((o) => ({
    id: o.id,
    name: o.name ?? "—",
    processName: processName(S, o.processId),
    active: o.active,
  }));
  const colorRows: ColorTableView[] = colors.map((c, i) => ({
    key: `${c.productName}-${c.variant}-${c.color}-${i}`,
    productName: c.productName,
    variant: c.variant,
    color: c.color,
    baseCoat: c.baseCoat,
    decalGroup: c.decalGroup,
  }));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-4 py-8 lg:px-8">
      <PageHeader
        icon={Settings2}
        title="Master MES"
        description="Produk, operator, PO, pemetaan warna, dan pilihan alasan/penanganan. Halaman ini hanya untuk admin."
      />

      <section className="space-y-4">
        <SectionTitle icon={ClipboardList} title="Production Order" />
        <PoForm
          products={S.products.map((p) => ({
            id: p.id,
            label: productLabel(S, p.id),
            active: p.active,
          }))}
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

      <section className="space-y-4">
        <SectionTitle icon={Package} title="Produk" />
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

      <section className="space-y-4">
        <SectionTitle icon={UserRound} title="Operator" />
        <OperatorForm processes={S.processes.filter((p) => p.active)} />
        {operatorRows.length === 0 ? (
          <EmptyState
            icon={UserRound}
            title="Belum ada operator"
            description="Tambahkan operator dan tentukan proses tugasnya."
          />
        ) : (
          <OperatorTable rows={operatorRows} />
        )}
      </section>

      <section className="space-y-4">
        <SectionTitle icon={Palette} title="Pemetaan Warna (MASTER_WARNA)" />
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

      <section className="space-y-4">
        <SectionTitle icon={ListPlus} title="Alasan & Penanganan" />
        <ReasonForm />
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(reasons).map(([kind, labels]) => (
            <Card key={kind} className="p-5">
              <h3 className="text-sm font-semibold">{KIND_LABEL[kind] ?? kind}</h3>
              {labels.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">Belum ada pilihan.</p>
              ) : (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {labels.map((l) => (
                    <li key={l}>
                      <Badge variant="secondary" className="font-normal">{l}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      </section>
    </main>
  );
}
