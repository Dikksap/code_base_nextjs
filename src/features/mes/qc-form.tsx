"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { QC_PROC } from "@/domain/config";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitQcAction } from "./actions";
import { ErrorList, Field, FormHeader, formCardClass, selectClass, textareaClass } from "./form-ui";
import type { PoOption, QcCandidate } from "./queries";

interface OperatorOption {
  id: string;
  name?: string;
  processId: string;
  active: boolean;
}
type Reasons = Record<"REWORK_REASON" | "REWORK_HANDLING" | "SCRAP_REASON" | "SCRAP_HANDLING", string[]>;

const num = (s: string) => (s.trim() === "" ? 0 : Number(s));

export function QcForm({
  pos,
  selectedPo,
  candidatesByStage,
  operators,
  productLabels,
  reasons,
}: {
  pos: PoOption[];
  selectedPo: PoOption | null;
  candidatesByStage: Record<"QC 1" | "QC 2", QcCandidate[]>;
  operators: OperatorOption[];
  productLabels: Record<string, string>;
  reasons: Reasons;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);

  const [stage, setStage] = useState<"QC 1" | "QC 2">("QC 1");
  const [refId, setRefId] = useState("");
  const [operatorId, setOperatorId] = useState("");
  const [qtyCheck, setQtyCheck] = useState("");
  const [qtyPass, setQtyPass] = useState("");
  const [qtyRework, setQtyRework] = useState("");
  const [qtyScrap, setQtyScrap] = useState("");
  const [reworkReason, setReworkReason] = useState("");
  const [reworkHandling, setReworkHandling] = useState("");
  const [scrapReason, setScrapReason] = useState("");
  const [scrapHandling, setScrapHandling] = useState("");
  const [note, setNote] = useState("");
  const [tanggal, setTanggal] = useState("");

  const candidates = candidatesByStage[stage];
  const candidate = useMemo(
    () => candidates.find((c) => c.refId === refId),
    [candidates, refId],
  );
  const operatorOptions = useMemo(
    () => operators.filter((o) => o.active && o.processId === QC_PROC[stage]),
    [operators, stage],
  );

  const hasRework = num(qtyRework) > 0;
  const hasScrap = num(qtyScrap) > 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    if (!selectedPo || !candidate) return;
    startTransition(async () => {
      const res = await submitQcAction({
        poId: selectedPo.id,
        batchId: selectedPo.batchId,
        productId: candidate.productId,
        stage,
        refId: candidate.refId,
        operatorId: operatorId || undefined,
        qtyCheck: num(qtyCheck),
        qtyPass: num(qtyPass),
        qtyRework: num(qtyRework),
        qtyScrap: num(qtyScrap),
        reworkReason: hasRework ? reworkReason : undefined,
        reworkHandling: hasRework ? reworkHandling : undefined,
        scrapReason: hasScrap ? scrapReason : undefined,
        scrapHandling: hasScrap ? scrapHandling : undefined,
        note: note.trim() || undefined,
        tanggal: tanggal || undefined,
      });
      if (res.ok) {
        toast.success(res.message ?? "QC tersimpan.");
        setQtyCheck(""); setQtyPass(""); setQtyRework(""); setQtyScrap("");
        setReworkReason(""); setReworkHandling("");
        setScrapReason(""); setScrapHandling("");
        setNote(""); setTanggal(""); setRefId("");
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  }

  if (!pos.length || !selectedPo) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Belum ada PO aktif"
        description="Belum ada PO Released/In Progress. Admin membuat dan me-release PO di halaman Master."
      />
    );
  }

  return (
    <form onSubmit={submit} className={formCardClass}>
      <FormHeader
        icon={ShieldCheck}
        title="Input QC"
        description={
          stage === "QC 2"
            ? "Qty Pass pada QC 2 otomatis menjadi Finished Goods (satu lot per QC)."
            : "Periksa unit dari Topcoat atau hasil RETURN."
        }
      />
      <ErrorList errors={errors} />

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="PO">
          <select
            className={selectClass}
            value={selectedPo.id}
            onChange={(e) => router.push(`/mes/qc?po=${e.target.value}`)}
          >
            {pos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id} • {p.productLabel} • Target {p.target}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tahap QC">
          <select
            className={selectClass}
            value={stage}
            onChange={(e) => {
              setStage(e.target.value as "QC 1" | "QC 2");
              setRefId("");
              setOperatorId("");
            }}
          >
            <option value="QC 1">QC 1 (memeriksa Topcoat + hasil RETURN)</option>
            <option value="QC 2">QC 2 (memeriksa Assembly)</option>
          </select>
        </Field>
        <Field label="Transaksi referensi" hint={`Sisa belum diperiksa: ${candidates.length} referensi.`}>
          <select className={selectClass} value={refId} onChange={(e) => setRefId(e.target.value)}>
            <option value="">— Pilih referensi —</option>
            {candidates.map((c) => (
              <option key={c.refId} value={c.refId}>{c.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Produk (dari referensi)">
          <Input readOnly value={candidate ? (productLabels[candidate.productId] ?? candidate.productId) : "—"} />
        </Field>
        <Field label="Operator QC">
          <select className={selectClass} value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
            <option value="">— Pilih operator —</option>
            {operatorOptions.map((o) => (
              <option key={o.id} value={o.id}>{o.name} ({o.id})</option>
            ))}
          </select>
        </Field>
        <Field label="Tanggal (opsional)">
          <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </Field>
      </div>

      <div className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Qty Check" hint={candidate ? `Maksimum sisa referensi: ${candidate.remaining}` : undefined}>
          <Input type="number" min={0} step={1} value={qtyCheck} onChange={(e) => setQtyCheck(e.target.value)} required />
        </Field>
        <Field label="Qty Pass">
          <Input type="number" min={0} step={1} value={qtyPass} onChange={(e) => setQtyPass(e.target.value)} required />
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
        <Button type="submit" disabled={pending || !candidate}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          {pending ? "Menyimpan…" : "Simpan QC"}
        </Button>
      </div>
    </form>
  );
}
