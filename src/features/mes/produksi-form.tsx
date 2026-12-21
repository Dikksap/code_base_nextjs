"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Factory, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitProductionAction } from "./actions";
import { ErrorList, Field, FormHeader, formCardClass, selectClass, textareaClass } from "./form-ui";
import type { PoOption } from "./queries";
import { CauseTargetFields } from "./rework-fields";

interface ProductOption {
  id: string;
  name: string;
  variant: string;
  color: string;
  size: string;
  active: boolean;
}
interface ProcessOption {
  id: string;
  name: string;
  kind: string;
  active: boolean;
}
interface OperatorOption {
  id: string;
  name?: string;
  processId: string;
  active: boolean;
}
type Reasons = Record<"REWORK_REASON" | "REWORK_HANDLING" | "SCRAP_REASON" | "SCRAP_HANDLING", string[]>;

const num = (s: string) => (s.trim() === "" ? 0 : Number(s));

export function ProduksiForm({
  pos,
  products,
  processes,
  operators,
  reasons,
}: {
  pos: PoOption[];
  products: ProductOption[];
  processes: ProcessOption[];
  operators: OperatorOption[];
  reasons: Reasons;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);

  const [poId, setPoId] = useState(pos[0]?.id ?? "");
  const po = pos.find((p) => p.id === poId);
  const [productId, setProductId] = useState(pos[0]?.productId ?? "");
  const [processId, setProcessId] = useState("");
  const [operatorId, setOperatorId] = useState("");
  const [qtyInput, setQtyInput] = useState("");
  const [qtyOk, setQtyOk] = useState("");
  const [qtyRework, setQtyRework] = useState("");
  const [qtyScrap, setQtyScrap] = useState("");
  const [reworkReason, setReworkReason] = useState("");
  const [reworkHandling, setReworkHandling] = useState("");
  const [route, setRoute] = useState({ cause: "", target: "" });
  const [scrapReason, setScrapReason] = useState("");
  const [scrapHandling, setScrapHandling] = useState("");
  const [note, setNote] = useState("");
  const [tanggal, setTanggal] = useState("");

  // Ukuran baru dipilih mulai Assembly (P06); sebelum itu produk mengikuti PO.
  const sized = processId === "P06" || processId === "P07";
  // Produk pada form = produk PO atau varian ukuran segrup (nama/varian/warna sama).
  const productOptions = useMemo(() => {
    if (!po) return [];
    const base = products.find((p) => p.id === po.productId);
    if (!base) return products.filter((p) => p.active);
    return products.filter(
      (p) =>
        p.active &&
        p.name === base.name &&
        p.variant === base.variant &&
        p.color === base.color,
    );
  }, [po, products]);

  const operatorOptions = useMemo(
    () => operators.filter((o) => o.active && o.processId === processId),
    [operators, processId],
  );

  const hasRework = num(qtyRework) > 0;
  const hasScrap = num(qtyScrap) > 0;

  function onPoChange(id: string) {
    setPoId(id);
    const next = pos.find((p) => p.id === id);
    setProductId(next?.productId ?? "");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    if (!po) return;
    startTransition(async () => {
      const res = await submitProductionAction({
        poId: po.id,
        batchId: po.batchId,
        productId: (sized && productId) || po.productId,
        processId: processId || undefined,
        operatorId: operatorId || undefined,
        qtyInput: num(qtyInput),
        qtyOk: num(qtyOk),
        qtyRework: num(qtyRework),
        qtyScrap: num(qtyScrap),
        reworkReason: hasRework ? reworkReason : undefined,
        reworkHandling: hasRework ? reworkHandling : undefined,
        reworkCause: hasRework ? route.cause : undefined,
        reworkTarget: hasRework ? route.target : undefined,
        scrapReason: hasScrap ? scrapReason : undefined,
        scrapHandling: hasScrap ? scrapHandling : undefined,
        note: note.trim() || undefined,
        tanggal: tanggal || undefined,
      });
      if (res.ok) {
        toast.success(res.message ?? "Produksi tersimpan.");
        setQtyInput(""); setQtyOk(""); setQtyRework(""); setQtyScrap("");
        setReworkReason(""); setReworkHandling(""); setRoute({ cause: "", target: "" });
        setScrapReason(""); setScrapHandling("");
        setNote(""); setTanggal("");
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  }

  if (!pos.length) {
    return (
      <EmptyState
        icon={Factory}
        title="Belum ada PO aktif"
        description="Belum ada PO Released/In Progress. Admin membuat dan me-release PO di halaman Master."
      />
    );
  }

  return (
    <form onSubmit={submit} className={formCardClass}>
      <FormHeader
        icon={Factory}
        title="Input Produksi"
        description="Isi data hasil produksi untuk PO yang sedang berjalan."
      />
      <ErrorList errors={errors} />

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="PO">
          <select className={selectClass} value={poId} onChange={(e) => onPoChange(e.target.value)}>
            {pos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id} • {p.productLabel} • Target {p.target}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Batch (otomatis dari PO)">
          <Input value={po?.batchId ?? ""} readOnly />
        </Field>
        {sized ? (
          <Field label="Ukuran">
            <select className={selectClass} value={productId} onChange={(e) => setProductId(e.target.value)}>
              {productOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} - {p.variant} - {p.color} - {p.size}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field label="Proses">
          <select
            className={selectClass}
            value={processId}
            onChange={(e) => {
              setProcessId(e.target.value);
              setOperatorId("");
            }}
          >
            <option value="">— Pilih proses —</option>
            {processes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id} • {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Operator (bertugas di proses terpilih)">
          <select
            className={selectClass}
            value={operatorId}
            onChange={(e) => setOperatorId(e.target.value)}
            disabled={!processId}
          >
            <option value="">— Pilih operator —</option>
            {operatorOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.id})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tanggal (opsional)">
          <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </Field>
      </div>

      <div className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Qty Input">
          <Input type="number" min={0} step={1} value={qtyInput} onChange={(e) => setQtyInput(e.target.value)} required />
        </Field>
        <Field label="Qty OK">
          <Input type="number" min={0} step={1} value={qtyOk} onChange={(e) => setQtyOk(e.target.value)} required />
        </Field>
        <Field label="Qty Rework">
          <Input type="number" min={0} step={1} value={qtyRework} onChange={(e) => setQtyRework(e.target.value)} />
        </Field>
        <Field label="Qty Scrap">
          <Input type="number" min={0} step={1} value={qtyScrap} onChange={(e) => setQtyScrap(e.target.value)} />
        </Field>
      </div>

      {hasRework && (
        <div className="grid gap-4 rounded-lg border bg-muted/30 p-4 md:grid-cols-2">
          <Field label="Alasan rework">
            <select className={selectClass} value={reworkReason} onChange={(e) => setReworkReason(e.target.value)}>
              <option value="">— Pilih alasan rework —</option>
              {reasons.REWORK_REASON.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          <Field label="Penanganan rework">
            <select className={selectClass} value={reworkHandling} onChange={(e) => setReworkHandling(e.target.value)}>
              <option value="">— Pilih penanganan —</option>
              {reasons.REWORK_HANDLING.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          <div className="md:col-span-2">
            {processId === "P04" || processId === "P06" ? (
              <CauseTargetFields pid={processId} value={route} onChange={setRoute} />
            ) : (
              <p className="text-sm text-destructive">Rework hanya dicatat dari Topcoat, Assembly, QC 1, atau QC 2.</p>
            )}
          </div>
        </div>
      )}
      {hasScrap && (
        <div className="grid gap-4 rounded-lg border bg-muted/30 p-4 md:grid-cols-2">
          <Field label="Alasan scrap">
            <select className={selectClass} value={scrapReason} onChange={(e) => setScrapReason(e.target.value)}>
              <option value="">— Pilih alasan scrap —</option>
              {reasons.SCRAP_REASON.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          <Field label="Penanganan scrap">
            <select className={selectClass} value={scrapHandling} onChange={(e) => setScrapHandling(e.target.value)}>
              <option value="">— Pilih rencana penanganan —</option>
              {reasons.SCRAP_HANDLING.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
        </div>
      )}

      <Field label="Keterangan (opsional)">
        <textarea className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </Field>

      <div className="flex justify-end border-t pt-4">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          {pending ? "Menyimpan…" : "Simpan Produksi"}
        </Button>
      </div>
    </form>
  );
}
