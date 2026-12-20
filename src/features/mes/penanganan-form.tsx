"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitPenangananAction } from "./actions";
import { ErrorList, Field, selectClass, textareaClass } from "./form-ui";

export interface OpenScrapOption {
  id: string;
  label: string;
  poId: string;
  stage: string;
  qty: number;
  left: number;
  reason: string;
  handling: string;
}

interface OperatorOption {
  id: string;
  name?: string;
  active: boolean;
}

export function PenangananForm({
  openScrap,
  operators,
  handlingSuggestions,
}: {
  openScrap: OpenScrapOption[];
  operators: OperatorOption[];
  handlingSuggestions: string[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);

  const [rsId, setRsId] = useState(openScrap[0]?.id ?? "");
  const item = useMemo(() => openScrap.find((o) => o.id === rsId), [openScrap, rsId]);
  const [qty, setQty] = useState("");
  const [result, setResult] = useState("");
  const [note, setNote] = useState("");
  const [operatorId, setOperatorId] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    if (!item) return;
    startTransition(async () => {
      const res = await submitPenangananAction({
        rsId: item.id,
        qty: Number(qty),
        result: result.trim() || undefined,
        note: note.trim() || undefined,
        operatorId: operatorId || undefined,
      });
      if (res.ok) {
        toast.success(res.message ?? "Penanganan tersimpan.");
        setQty(""); setResult(""); setNote("");
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  }

  if (!openScrap.length) {
    return (
      <p className="rounded-lg border border-current/20 p-6 text-sm opacity-70">
        Tidak ada item scrap terbuka. Item rework terbuka ditutup lewat
        perpindahan RETURN ke QC 1.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg border border-current/20 p-6">
      <h2 className="text-lg font-semibold">Tutup Penanganan Scrap</h2>
      <ErrorList errors={errors} />

      <div className="grid gap-4 md:grid-cols-2">
        <Field
          label="Item scrap terbuka"
          hint={item ? `${item.stage} • PO ${item.poId} • ${item.reason} • rencana: ${item.handling}` : undefined}
        >
          <select className={selectClass} value={rsId} onChange={(e) => setRsId(e.target.value)}>
            {openScrap.map((o) => (
              <option key={o.id} value={o.id}>
                {o.id} • {o.label} • sisa {o.left} dari {o.qty}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Operator (opsional)">
          <select className={selectClass} value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
            <option value="">—</option>
            {operators.map((o) => (
              <option key={o.id} value={o.id}>{o.name} ({o.id})</option>
            ))}
          </select>
        </Field>
        <Field label="Jumlah ditangani" hint={item ? `Maksimum sisa: ${item.left}` : undefined}>
          <Input type="number" min={0} step={1} value={qty} onChange={(e) => setQty(e.target.value)} required />
        </Field>
        <Field label="Hasil penanganan">
          <Input
            value={result}
            onChange={(e) => setResult(e.target.value)}
            required
            placeholder="mis. Dibuang ke limbah"
            list="scrap-handling-suggestions"
          />
          <datalist id="scrap-handling-suggestions">
            {handlingSuggestions.map((h) => (
              <option key={h} value={h} />
            ))}
          </datalist>
        </Field>
      </div>

      <div className="space-y-2">
        <Label>Keterangan</Label>
        <textarea className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </div>

      <Button type="submit" disabled={pending || !item}>
        {pending ? "Menyimpan…" : "Simpan Penanganan"}
      </Button>
    </form>
  );
}
