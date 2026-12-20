"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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

export function ProductForm() {
  const { pending, errors, run } = useMesSubmit();
  const [name, setName] = useState("");
  const [variant, setVariant] = useState("");
  const [color, setColor] = useState("");
  const [size, setSize] = useState("");
  return (
    <form
      className="space-y-3 rounded-lg border border-current/20 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createProductAction({ name, variant, color, size }));
      }}
    >
      <h3 className="font-semibold">Tambah Produk</h3>
      <ErrorList errors={errors} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input placeholder="Nama produk" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input placeholder="Varian" value={variant} onChange={(e) => setVariant(e.target.value)} required />
        <Input placeholder="Warna" value={color} onChange={(e) => setColor(e.target.value)} required />
        <Input placeholder="Ukuran (atau Semua ukuran)" value={size} onChange={(e) => setSize(e.target.value)} required />
      </div>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</Button>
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
      className="space-y-3 rounded-lg border border-current/20 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createOperatorAction({ name, processId }));
      }}
    >
      <h3 className="font-semibold">Tambah Operator</h3>
      <ErrorList errors={errors} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input placeholder="Nama operator" value={name} onChange={(e) => setName(e.target.value)} required />
        <select className={selectClass} value={processId} onChange={(e) => setProcessId(e.target.value)}>
          {processes.map((p) => (
            <option key={p.id} value={p.id}>{p.id} • {p.name}</option>
          ))}
        </select>
      </div>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</Button>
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
      className="space-y-3 rounded-lg border border-current/20 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createColorAction({ productName, variant, color, baseCoat, decalGroup }));
      }}
    >
      <h3 className="font-semibold">Tambah Pemetaan Warna</h3>
      <ErrorList errors={errors} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input placeholder="Nama produk" value={productName} onChange={(e) => setProductName(e.target.value)} required />
        <Input placeholder="Varian" value={variant} onChange={(e) => setVariant(e.target.value)} required />
        <Input placeholder="Warna" value={color} onChange={(e) => setColor(e.target.value)} required />
        <Input placeholder="Cat dasar" value={baseCoat} onChange={(e) => setBaseCoat(e.target.value)} required />
        <Input placeholder="Kelompok decal" value={decalGroup} onChange={(e) => setDecalGroup(e.target.value)} required />
      </div>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</Button>
    </form>
  );
}

export function ReasonForm() {
  const { pending, errors, run } = useMesSubmit();
  const [kind, setKind] = useState<"REWORK_REASON" | "REWORK_HANDLING" | "SCRAP_REASON" | "SCRAP_HANDLING">("REWORK_REASON");
  const [label, setLabel] = useState("");
  return (
    <form
      className="space-y-3 rounded-lg border border-current/20 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createReasonAction({ kind, label }));
      }}
    >
      <h3 className="font-semibold">Tambah Alasan / Penanganan</h3>
      <ErrorList errors={errors} />
      <div className="grid gap-3 sm:grid-cols-2">
        <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="REWORK_REASON">Alasan rework</option>
          <option value="REWORK_HANDLING">Penanganan rework</option>
          <option value="SCRAP_REASON">Alasan scrap</option>
          <option value="SCRAP_HANDLING">Penanganan scrap</option>
        </select>
        <Input placeholder="Label" value={label} onChange={(e) => setLabel(e.target.value)} required />
      </div>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Menyimpan…" : "Simpan"}</Button>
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
      className="space-y-3 rounded-lg border border-current/20 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createPoAction({ batchId, productId, target: Number(target) }));
      }}
    >
      <h3 className="font-semibold">Buat PO (Draft)</h3>
      <ErrorList errors={errors} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Input placeholder="Batch, mis. B-2612" value={batchId} onChange={(e) => setBatchId(e.target.value)} required />
        <select className={selectClass} value={productId} onChange={(e) => setProductId(e.target.value)}>
          {active.map((p) => (
            <option key={p.id} value={p.id}>{p.label} ({p.id})</option>
          ))}
        </select>
        <Input type="number" min={1} step={1} placeholder="Target qty" value={target} onChange={(e) => setTarget(e.target.value)} required />
      </div>
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Menyimpan…" : "Simpan PO"}</Button>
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
      {pending ? "…" : active ? "Nonaktifkan" : "Aktifkan"}
    </Button>
  );
}

export function PoActionButtons({ id, status }: { id: string; status: string }) {
  const { pending, run } = useMesSubmit();
  return (
    <div className="flex gap-2">
      {status === "Draft" && (
        <Button type="button" size="sm" disabled={pending} onClick={() => run(() => releasePoAction({ id }))}>
          Release
        </Button>
      )}
      {(status === "Draft" || status === "Released") && (
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={pending}
          onClick={() => {
            if (window.confirm(`Batalkan PO ${id}? PO tanpa transaksi produksi.`)) {
              run(() => cancelPoAction({ id }));
            }
          }}
        >
          Batalkan PO
        </Button>
      )}
    </div>
  );
}
