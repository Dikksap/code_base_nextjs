"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitShipmentAction } from "./actions";
import { ErrorList, Field, selectClass, textareaClass } from "./form-ui";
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
      <p className="rounded-lg border border-current/20 p-6 text-sm opacity-70">
        Belum ada lot Finished Goods dengan sisa. Lot terbentuk otomatis dari
        QC 2 Pass.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg border border-current/20 p-6">
      <h2 className="text-lg font-semibold">Input Pengiriman</h2>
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

      <div className="space-y-2">
        <Label>Keterangan</Label>
        <textarea className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </div>

      <Button type="submit" disabled={pending || !lot}>
        {pending ? "Menyimpan…" : "Simpan Pengiriman"}
      </Button>
    </form>
  );
}
