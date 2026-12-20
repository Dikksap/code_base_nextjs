"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, Truck } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitShipmentAction } from "./actions";
import { ErrorList, Field, FormHeader, formCardClass, selectClass, textareaClass } from "./form-ui";
import type { FgLot } from "./queries";

interface OperatorOption {
  id: string;
  name?: string;
  active: boolean;
}

export function PengirimanForm({
  lots,
  operators,
}: {
  lots: FgLot[];
  operators: OperatorOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);

  const [fgId, setFgId] = useState(lots[0]?.id ?? "");
  const lot = useMemo(() => lots.find((l) => l.id === fgId), [lots, fgId]);
  const [qty, setQty] = useState("");
  const [destination, setDestination] = useState("");
  const [docRef, setDocRef] = useState("");
  const [note, setNote] = useState("");
  const [operatorId, setOperatorId] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    if (!lot) return;
    startTransition(async () => {
      const res = await submitShipmentAction({
        fgId: lot.id,
        qty: Number(qty),
        destination: destination.trim() || undefined,
        docRef: docRef.trim() || undefined,
        note: note.trim() || undefined,
        operatorId: operatorId || undefined,
      });
      if (res.ok) {
        toast.success(res.message ?? "Pengiriman tersimpan.");
        setQty(""); setDestination(""); setDocRef(""); setNote("");
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  }

  if (!lots.length) {
    return (
      <EmptyState
        icon={Truck}
        title="Belum ada lot Finished Goods"
        description="Belum ada lot Finished Goods dengan sisa. Lot terbentuk otomatis dari QC 2 Pass."
      />
    );
  }

  return (
    <form onSubmit={submit} className={formCardClass}>
      <FormHeader
        icon={Truck}
        title="Input Pengiriman"
        description="Catat pengiriman parsial dari lot Finished Goods."
      />
      <ErrorList errors={errors} />

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Lot Finished Goods">
          <select className={selectClass} value={fgId} onChange={(e) => setFgId(e.target.value)}>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.id} • {l.label} • sisa {l.remaining} dari {l.qtyFg} (PO {l.poId})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Operator">
          <select className={selectClass} value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
            <option value="">— Pilih operator —</option>
            {operators.map((o) => (
              <option key={o.id} value={o.id}>{o.name} ({o.id})</option>
            ))}
          </select>
        </Field>
        <Field label="Qty kirim" hint={lot ? `Maksimum sisa lot: ${lot.remaining}` : undefined}>
          <Input type="number" min={0} step={1} value={qty} onChange={(e) => setQty(e.target.value)} required />
        </Field>
        <Field label="Tujuan">
          <Input value={destination} onChange={(e) => setDestination(e.target.value)} required placeholder="mis. Toko Sinar Jaya" />
        </Field>
        <Field label="Dokumen ref (opsional)">
          <Input value={docRef} onChange={(e) => setDocRef(e.target.value)} placeholder="mis. SJ-001" />
        </Field>
      </div>

      <Field label="Keterangan (opsional)">
        <textarea className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </Field>

      <div className="flex justify-end border-t pt-4">
        <Button type="submit" disabled={pending || !lot}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          {pending ? "Menyimpan…" : "Simpan Pengiriman"}
        </Button>
      </div>
    </form>
  );
}
