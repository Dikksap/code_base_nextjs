"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ClipboardList,
  Loader2,
  ListPlus,
  Package,
  Palette,
  Plus,
  Power,
  Rocket,
  UserRound,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
  cancelPoAction,
  createColorAction,
  createOperatorAction,
  createPoAction,
  createProductAction,
  createReasonAction,
  releasePoAction,
  setOperatorActiveAction,
  setProductActiveAction,
} from "./actions";
import { ErrorList, selectClass } from "./form-ui";
import type { MesActionResult } from "./schema";

function useMesSubmit(onOk?: () => void) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const run = (fn: () => Promise<MesActionResult>) => {
    setErrors([]);
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message ?? "Tersimpan.");
        onOk?.();
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  };
  return { pending, errors, setErrors, run };
}

function MiniFormHeader({ icon: IconComponent, title }: { icon: LucideIcon; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
        <IconComponent className="size-3.5" />
      </span>
      <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
    </div>
  );
}

export function ProductForm() {
  const { pending, errors, run } = useMesSubmit();
  const [name, setName] = useState("");
  const [variant, setVariant] = useState("");
  const [color, setColor] = useState("");
  const [size, setSize] = useState("");
  return (
    <form
      className="space-y-4 rounded-xl border bg-card p-5 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createProductAction({ name, variant, color, size }));
      }}
    >
      <MiniFormHeader icon={Package} title="Tambah Produk" />
      <ErrorList errors={errors} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input aria-label="Nama produk" placeholder="Nama produk" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input aria-label="Varian" placeholder="Varian" value={variant} onChange={(e) => setVariant(e.target.value)} required />
        <Input aria-label="Warna" placeholder="Warna" value={color} onChange={(e) => setColor(e.target.value)} required />
        <Input aria-label="Ukuran" placeholder="Ukuran (atau Semua ukuran)" value={size} onChange={(e) => setSize(e.target.value)} required />
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Plus />}
        {pending ? "Menyimpan…" : "Tambah Produk"}
      </Button>
    </form>
  );
}

export function OperatorForm({
  processes,
}: {
  processes: { id: string; name: string; active: boolean }[];
}) {
  const { pending, errors, run } = useMesSubmit();
  const [name, setName] = useState("");
  const [processId, setProcessId] = useState(processes[0]?.id ?? "");
  return (
    <form
      className="space-y-4 rounded-xl border bg-card p-5 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createOperatorAction({ name, processId }));
      }}
    >
      <MiniFormHeader icon={UserRound} title="Tambah Operator" />
      <ErrorList errors={errors} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input aria-label="Nama operator" placeholder="Nama operator" value={name} onChange={(e) => setName(e.target.value)} required />
        <select aria-label="Proses tugas" className={selectClass} value={processId} onChange={(e) => setProcessId(e.target.value)}>
          {processes.map((p) => (
            <option key={p.id} value={p.id}>{p.id} • {p.name}</option>
          ))}
        </select>
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Plus />}
        {pending ? "Menyimpan…" : "Tambah Operator"}
      </Button>
    </form>
  );
}

export function ColorForm() {
  const { pending, errors, run } = useMesSubmit();
  const [productName, setProductName] = useState("");
  const [variant, setVariant] = useState("");
  const [color, setColor] = useState("");
  const [baseCoat, setBaseCoat] = useState("");
  const [decalGroup, setDecalGroup] = useState("");
  return (
    <form
      className="space-y-4 rounded-xl border bg-card p-5 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createColorAction({ productName, variant, color, baseCoat, decalGroup }));
      }}
    >
      <MiniFormHeader icon={Palette} title="Tambah Pemetaan Warna" />
      <ErrorList errors={errors} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Input aria-label="Nama produk" placeholder="Nama produk" value={productName} onChange={(e) => setProductName(e.target.value)} required />
        <Input aria-label="Varian" placeholder="Varian" value={variant} onChange={(e) => setVariant(e.target.value)} required />
        <Input aria-label="Warna" placeholder="Warna" value={color} onChange={(e) => setColor(e.target.value)} required />
        <Input aria-label="Cat dasar" placeholder="Cat dasar" value={baseCoat} onChange={(e) => setBaseCoat(e.target.value)} required />
        <Input aria-label="Kelompok decal" placeholder="Kelompok decal" value={decalGroup} onChange={(e) => setDecalGroup(e.target.value)} required />
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Plus />}
        {pending ? "Menyimpan…" : "Tambah Pemetaan"}
      </Button>
    </form>
  );
}

export function ReasonForm() {
  const { pending, errors, run } = useMesSubmit();
  const [kind, setKind] = useState<"REWORK_REASON" | "REWORK_HANDLING" | "SCRAP_REASON" | "SCRAP_HANDLING">("REWORK_REASON");
  const [label, setLabel] = useState("");
  return (
    <form
      className="space-y-4 rounded-xl border bg-card p-5 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createReasonAction({ kind, label }));
      }}
    >
      <MiniFormHeader icon={ListPlus} title="Tambah Alasan / Penanganan" />
      <ErrorList errors={errors} />
      <div className="grid gap-3 sm:grid-cols-2">
        <select aria-label="Jenis" className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="REWORK_REASON">Alasan rework</option>
          <option value="REWORK_HANDLING">Penanganan rework</option>
          <option value="SCRAP_REASON">Alasan scrap</option>
          <option value="SCRAP_HANDLING">Penanganan scrap</option>
        </select>
        <Input aria-label="Label alasan atau penanganan" placeholder="Label" value={label} onChange={(e) => setLabel(e.target.value)} required />
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Plus />}
        {pending ? "Menyimpan…" : "Tambah Pilihan"}
      </Button>
    </form>
  );
}

export function PoForm({
  products,
}: {
  products: { id: string; label: string; active: boolean }[];
}) {
  const { pending, errors, run } = useMesSubmit();
  const active = products.filter((p) => p.active);
  const [batchId, setBatchId] = useState("");
  const [productId, setProductId] = useState(active[0]?.id ?? "");
  const [target, setTarget] = useState("");
  return (
    <form
      className="space-y-4 rounded-xl border bg-card p-5 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createPoAction({ batchId, productId, target: Number(target) }));
      }}
    >
      <MiniFormHeader icon={ClipboardList} title="Buat PO (Draft)" />
      <ErrorList errors={errors} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Input aria-label="Batch" placeholder="Batch, mis. B-2612" value={batchId} onChange={(e) => setBatchId(e.target.value)} required />
        <select aria-label="Produk PO" className={selectClass} value={productId} onChange={(e) => setProductId(e.target.value)}>
          {active.map((p) => (
            <option key={p.id} value={p.id}>{p.label} ({p.id})</option>
          ))}
        </select>
        <Input aria-label="Target qty" type="number" min={1} step={1} placeholder="Target qty" value={target} onChange={(e) => setTarget(e.target.value)} required />
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Plus />}
        {pending ? "Menyimpan…" : "Simpan PO"}
      </Button>
    </form>
  );
}

export function ActiveToggleButton({
  entity,
  id,
  active,
}: {
  entity: "product" | "operator";
  id: string;
  active: boolean;
}) {
  const { pending, run } = useMesSubmit();
  return (
    <Button
      type="button"
      size="sm"
      variant={active ? "outline" : "secondary"}
      disabled={pending}
      onClick={() =>
        run(() =>
          entity === "product"
            ? setProductActiveAction({ id, active: !active })
            : setOperatorActiveAction({ id, active: !active }),
        )
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <Power />}
      {pending ? "Memproses…" : active ? "Nonaktifkan" : "Aktifkan"}
    </Button>
  );
}

export function PoActionButtons({ id, status }: { id: string; status: string }) {
  const { pending, errors, run } = useMesSubmit();
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {status === "Draft" && (
          <Button type="button" size="sm" disabled={pending} onClick={() => run(() => releasePoAction({ id }))}>
            {pending ? <Loader2 className="animate-spin" /> : <Rocket />}
            Release
          </Button>
        )}
        {(status === "Draft" || status === "Released") && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={pending}
            onClick={() => setOpen(true)}
          >
            <XCircle />
            Batalkan PO
          </Button>
        )}
      </div>
      <ErrorList errors={errors} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batalkan PO {id}?</DialogTitle>
            <DialogDescription>
              PO akan ditandai Cancelled. Tindakan ini hanya dapat dilakukan
              untuk PO tanpa transaksi produksi.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Tutup
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                run(() => cancelPoAction({ id }));
              }}
            >
              {pending ? "Membatalkan…" : "Ya, batalkan PO"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
