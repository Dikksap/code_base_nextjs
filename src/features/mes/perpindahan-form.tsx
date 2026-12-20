"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitMovementAction } from "./actions";
import { ErrorList, Field, FormHeader, formCardClass, selectClass, textareaClass } from "./form-ui";
import type { MovementCandidate, PoOption } from "./queries";

interface OperatorOption {
  id: string;
  name?: string;
  active: boolean;
}

type MovType = "NORMAL" | "REWORK" | "RETURN";
const TYPES: { value: MovType; label: string; hint: string }[] = [
  { value: "NORMAL", label: "NORMAL (proses berikutnya)", hint: "QC 2 Pass tidak dipindah; otomatis menjadi FG." },
  { value: "REWORK", label: "REWORK (ke area Rework P10)", hint: "Dari hasil produksi/QC yang dinyatakan rework." },
  { value: "RETURN", label: "RETURN (Rework → QC 1)", hint: "Menutup item rework secara otomatis." },
];

export function PerpindahanForm({
  pos,
  selectedPo,
  candidates,
  operators,
  productLabels,
  processNames,
}: {
  pos: PoOption[];
  selectedPo: PoOption | null;
  candidates: MovementCandidate[];
  operators: OperatorOption[];
  productLabels: Record<string, string>;
  processNames: Record<string, string>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);

  const [type, setType] = useState<MovType>("NORMAL");
  const [refKey, setRefKey] = useState("");
  const [operatorId, setOperatorId] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [tanggal, setTanggal] = useState("");

  const typeCandidates = useMemo(
    () => candidates.filter((c) => c.type === type),
    [candidates, type],
  );
  const candidate = useMemo(
    () => typeCandidates.find((c) => `${c.type}|${c.refId}` === refKey),
    [typeCandidates, refKey],
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    if (!selectedPo || !candidate) return;
    startTransition(async () => {
      const res = await submitMovementAction({
        poId: selectedPo.id,
        batchId: selectedPo.batchId,
        productId: candidate.productId,
        fromProcess: candidate.fromProcess,
        toProcess: candidate.toProcess,
        type: candidate.type,
        qty: Number(qty),
        refId: candidate.refId,
        operatorId: operatorId || undefined,
        note: note.trim() || undefined,
        tanggal: tanggal || undefined,
      });
      if (res.ok) {
        toast.success(res.message ?? "Perpindahan tersimpan.");
        setQty(""); setNote(""); setTanggal(""); setRefKey("");
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  }

  if (!pos.length || !selectedPo) {
    return (
      <EmptyState
        icon={ArrowLeftRight}
        title="Belum ada PO aktif"
        description="Belum ada PO Released/In Progress. Admin membuat dan me-release PO di halaman Master."
      />
    );
  }

  return (
    <form onSubmit={submit} className={formCardClass}>
      <FormHeader
        icon={ArrowLeftRight}
        title="Input Perpindahan"
        description="Pindahkan unit antar proses sesuai alur yang ditentukan referensi."
      />
      <ErrorList errors={errors} />

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="PO">
          <select
            className={selectClass}
            value={selectedPo.id}
            onChange={(e) => router.push(`/mes/perpindahan?po=${e.target.value}`)}
          >
            {pos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id} • {p.productLabel} • Target {p.target}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Jenis perpindahan" hint={TYPES.find((t) => t.value === type)?.hint}>
          <select
            className={selectClass}
            value={type}
            onChange={(e) => {
              setType(e.target.value as MovType);
              setRefKey("");
            }}
          >
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Transaksi referensi" hint={`Sisa tersedia: ${typeCandidates.length} referensi ${type}.`}>
          <select className={selectClass} value={refKey} onChange={(e) => setRefKey(e.target.value)}>
            <option value="">— Pilih referensi —</option>
            {typeCandidates.map((c) => (
              <option key={`${c.type}|${c.refId}`} value={`${c.type}|${c.refId}`}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Alur (otomatis dari referensi)">
          <Input
            readOnly
            value={
              candidate
                ? `${candidate.fromProcess} ${processNames[candidate.fromProcess] ?? ""} → ${candidate.toProcess} ${processNames[candidate.toProcess] ?? ""}`
                : "— pilih referensi —"
            }
          />
        </Field>
        <Field label="Produk (dari referensi)">
          <Input readOnly value={candidate ? (productLabels[candidate.productId] ?? candidate.productId) : "—"} />
        </Field>
        <Field label="Operator">
          <select className={selectClass} value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
            <option value="">— Pilih operator —</option>
            {operators.map((o) => (
              <option key={o.id} value={o.id}>{o.name} ({o.id})</option>
            ))}
          </select>
        </Field>
        <Field label="Qty" hint={candidate ? `Maksimum sisa referensi: ${candidate.remaining}` : undefined}>
          <Input type="number" min={0} step={1} value={qty} onChange={(e) => setQty(e.target.value)} required />
        </Field>
        <Field label="Tanggal (opsional)">
          <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </Field>
      </div>

      <Field label="Keterangan (opsional)">
        <textarea className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </Field>

      <div className="flex justify-end border-t pt-4">
        <Button type="submit" disabled={pending || !candidate}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          {pending ? "Menyimpan…" : "Simpan Perpindahan"}
        </Button>
      </div>
    </form>
  );
}
