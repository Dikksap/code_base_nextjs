import { redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { productLabel } from "@/domain/rs";
import {
  ActiveToggleButton,
  ColorForm,
  OperatorForm,
  PoActionButtons,
  PoForm,
  ProductForm,
  ReasonForm,
} from "@/features/mes/master-forms";
import {
  colorsList,
  loadSnapshotDb,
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

export default async function MesMasterPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/beranda");

  const S = await loadSnapshotDb();
  const [colors, reasons] = await Promise.all([colorsList(), reasonsByKind()]);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-10">
      <header>
        <h1 className="text-3xl font-bold">Master MES</h1>
        <p className="opacity-70">
          Produk, operator, PO, pemetaan warna, dan pilihan alasan/penanganan.
          Halaman ini hanya untuk admin.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Production Order</h2>
        <PoForm
          products={S.products.map((p) => ({
            id: p.id,
            label: productLabel(S, p.id),
            active: p.active,
          }))}
        />
        {S.pos.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada PO.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>PO</TableHead>
                <TableHead>Batch</TableHead>
                <TableHead>Produk</TableHead>
                <TableHead className="text-right">Target</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...S.pos].reverse().map((po) => (
                <TableRow key={po.id}>
                  <TableCell className="font-mono text-xs">{po.id}</TableCell>
                  <TableCell>{po.batchId}</TableCell>
                  <TableCell>{productLabel(S, po.productId)}</TableCell>
                  <TableCell className="text-right">{po.target}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        po.status === "Cancelled"
                          ? "destructive"
                          : po.status === "Draft"
                            ? "outline"
                            : "secondary"
                      }
                    >
                      {po.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <PoActionButtons id={po.id} status={po.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Produk</h2>
        <ProductForm />
        {S.products.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada produk.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Nama</TableHead>
                <TableHead>Varian</TableHead>
                <TableHead>Warna</TableHead>
                <TableHead>Ukuran</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...S.products].reverse().map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{p.id}</TableCell>
                  <TableCell>{p.name}</TableCell>
                  <TableCell>{p.variant}</TableCell>
                  <TableCell>{p.color}</TableCell>
                  <TableCell>{p.size}</TableCell>
                  <TableCell>
                    <Badge variant={p.active ? "outline" : "destructive"}>
                      {p.active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <ActiveToggleButton entity="product" id={p.id} active={p.active} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Operator</h2>
        <OperatorForm processes={S.processes.filter((p) => p.active)} />
        {S.operators.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada operator.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Nama</TableHead>
                <TableHead>Proses tugas</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...S.operators].reverse().map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-mono text-xs">{o.id}</TableCell>
                  <TableCell>{o.name}</TableCell>
                  <TableCell>{o.processId}</TableCell>
                  <TableCell>
                    <Badge variant={o.active ? "outline" : "destructive"}>
                      {o.active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <ActiveToggleButton entity="operator" id={o.id} active={o.active} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Pemetaan Warna (MASTER_WARNA)</h2>
        <ColorForm />
        {colors.length === 0 ? (
          <p className="text-sm opacity-70">Belum ada pemetaan warna.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produk</TableHead>
                <TableHead>Varian</TableHead>
                <TableHead>Warna</TableHead>
                <TableHead>Cat dasar</TableHead>
                <TableHead>Kelompok decal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {colors.map((c, i) => (
                <TableRow key={`${c.productName}-${c.variant}-${c.color}-${i}`}>
                  <TableCell>{c.productName}</TableCell>
                  <TableCell>{c.variant}</TableCell>
                  <TableCell>{c.color}</TableCell>
                  <TableCell>{c.baseCoat}</TableCell>
                  <TableCell>{c.decalGroup}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Alasan &amp; Penanganan</h2>
        <ReasonForm />
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(reasons).map(([kind, labels]) => (
            <div key={kind} className="rounded-lg border border-current/20 p-4">
              <h3 className="font-semibold">{KIND_LABEL[kind] ?? kind}</h3>
              {labels.length === 0 ? (
                <p className="mt-2 text-sm opacity-70">—</p>
              ) : (
                <ul className="mt-2 list-inside list-disc text-sm">
                  {labels.map((l) => <li key={l}>{l}</li>)}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
