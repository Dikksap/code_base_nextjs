"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitMovementAction } from "./actions";
import { ErrorList, Field, FormHeader, formCardClass, selectClass, textareaClass } from "./form-ui";
import type { MovementQueueItem } from "./queries";

interface OperatorOption {
  id: string;
  name?: string;
  active: boolean;
}

export function PerpindahanForm({
  queue,
  operators,
}: {
  queue: MovementQueueItem[];
  operators: OperatorOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);

  const [refKey, setRefKey] = useState("");
  const [operatorId, setOperatorId] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [tanggal, setTanggal] = useState("");

  const item = queue.find((c) => `${c.type}|${c.refId}` === refKey);
  const waiting = (type: MovementQueueItem["type"]) => queue.filter((c) => c.type === type).reduce((t, c) => t + c.remaining, 0);

  function pick(key: string) {
    setRefKey(key);
    setErrors([]);
    setQty(String(queue.find((c) => `${c.type}|${c.refId}` === key)?.remaining ?? ""));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    if (!item) return;
    startTransition(async () => {
      const res = await submitMovementAction({
        poId: item.poId,
        batchId: item.batchId,
        productId: item.productId,
        fromProcess: item.fromProcess,
        toProcess: item.toProcess,
        type: item.type,
        qty: Number(qty),
        refId: item.refId,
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

  if (!queue.length) {
    return (
      <EmptyState
        icon={ArrowLeftRight}
        title="Semua sudah dipindahkan"
        description="Belum ada yang perlu dipindahkan. Daftar terisi lagi setelah ada input produksi atau QC."
      />
    );
  }

  return (
    <form onSubmit={submit} className={formCardClass}>
      <FormHeader
        icon={ArrowLeftRight}
        title="Input Perpindahan"
        description={`Perlu dipindahkan: ke Rework ${waiting("REWORK")} | kembali ke QC 1 ${waiting("RETURN")} | lanjut proses ${waiting("NORMAL")} unit.`}
      />
      <ErrorList errors={errors} />

      <Field label="1. Pilih perpindahan yang akan dicatat">
        <select className={selectClass} value={item ? refKey : ""} onChange={(e) => pick(e.target.value)}>
          <option value="">— Pilih perpindahan —</option>
          {queue.map((c) => (
            <option key={`${c.type}|${c.refId}`} value={`${c.type}|${c.refId}`}>{c.label}</option>
          ))}
        </select>
      </Field>

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="2. Jumlah unit dipindah" hint={item ? `Sisa: ${item.remaining}` : undefined}>
          <Input type="number" min={1} max={item?.remaining} step={1} value={qty} onChange={(e) => setQty(e.target.value)} required />
        </Field>
        <Field label="3. Operator">
          <select className={selectClass} value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
            <option value="">— Pilih operator —</option>
            {operators.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Tanggal (kosong = sekarang)">
          <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </Field>
      </div>

      <Field label="Keterangan (opsional)">
        <textarea className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </Field>

      <div className="flex justify-end border-t pt-4">
        <Button type="submit" disabled={pending || !item}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          {pending ? "Menyimpan…" : "Simpan Perpindahan"}
        </Button>
      </div>
    </form>
  );
}
