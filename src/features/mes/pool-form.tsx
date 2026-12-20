"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitPoolAction } from "./actions";
import { ErrorList, Field, selectClass, textareaClass } from "./form-ui";
import type { ColorOption } from "./queries";

interface OperatorOption {
  id: string;
  name?: string;
  active: boolean;
}

const num = (s: string) => (s.trim() === "" ? 0 : Number(s));

export function PoolForm({
  operators,
  colors,
}: {
  operators: OperatorOption[];
  colors: ColorOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);

  const [stage, setStage] = useState<"Buffing" | "Basecoat" | "Decal" | "Topcoat">("Buffing");
  const [key, setKey] = useState("");
  const [baseCoat, setBaseCoat] = useState("");
  const [qtyInput, setQtyInput] = useState("");
  const [qtyOk, setQtyOk] = useState("");
  const [qtyScrap, setQtyScrap] = useState("");
  const [operatorId, setOperatorId] = useState("");
  const [note, setNote] = useState("");
  const [tanggal, setTanggal] = useState("");

  const baseCoats = useMemo(
    () => [...new Set(colors.map((c) => c.baseCoat))].sort(),
    [colors],
  );
  const decalGroups = useMemo(
    () => [...new Set(colors.map((c) => c.decalGroup))].sort(),
    [colors],
  );
  const keyListId = stage === "Basecoat" ? "pool-basecoat-list" : "pool-decal-list";
  const keyOptions = stage === "Basecoat" ? baseCoats : decalGroups;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    startTransition(async () => {
      const res = await submitPoolAction({
        stage,
        key: stage === "Buffing" ? "" : key.trim() || undefined,
        baseCoat: stage === "Decal" ? baseCoat.trim() || undefined : "",
        qtyInput: num(qtyInput),
        qtyOk: num(qtyOk),
        qtyScrap: num(qtyScrap),
        operatorId: operatorId || undefined,
        note: note.trim() || undefined,
        tanggal: tanggal || undefined,
      });
      if (res.ok) {
        toast.success(res.message ?? "Stok bersama tersimpan.");
        setQtyInput(""); setQtyOk(""); setQtyScrap("");
        setKey(""); setBaseCoat(""); setNote(""); setTanggal("");
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg border border-current/20 p-6">
      <h2 className="text-lg font-semibold">Input Stok Bersama</h2>
      <ErrorList errors={errors} />
      <p className="text-sm opacity-70">
        Buffing menghasilkan stok bersama; Basecoat mengonsumsi Buffing;
        Decal mengonsumsi cat dasar; Topcoat mengonsumsi kelompok decal.
        Qty_Input harus sama dengan OK + Scrap.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Tahap">
          <select
            className={selectClass}
            value={stage}
            onChange={(e) => setStage(e.target.value as typeof stage)}
          >
            <option value="Buffing">Buffing (menghasilkan buf)</option>
            <option value="Basecoat">Basecoat (konsumsi buf)</option>
            <option value="Decal">Decal (konsumsi cat dasar)</option>
            <option value="Topcoat">Topcoat (konsumsi decal)</option>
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

        {stage === "Decal" && (
          <Field label="Cat dasar yang dikonsumsi">
            <Input
              value={baseCoat}
              onChange={(e) => setBaseCoat(e.target.value)}
              list="pool-basecoat-list"
              placeholder="mis. Hitam Doff"
            />
            <datalist id="pool-basecoat-list">
              {baseCoats.map((b) => <option key={b} value={b} />)}
            </datalist>
          </Field>
        )}
        {stage !== "Buffing" && (
          <Field label={stage === "Basecoat" ? "Cat dasar hasil (key)" : "Kelompok decal (key)"}>
            <Input
              value={key}
              onChange={(e) => setKey(e.target.value)}
              list={keyListId}
              placeholder={stage === "Basecoat" ? "mis. Hitam Doff" : "mis. Strip X"}
            />
            <datalist id={keyListId}>
              {keyOptions.map((b) => <option key={b} value={b} />)}
            </datalist>
          </Field>
        )}

        <Field label="Qty_Input">
          <Input type="number" min={0} step={1} value={qtyInput} onChange={(e) => setQtyInput(e.target.value)} required />
        </Field>
        <Field label="Qty_OK">
          <Input type="number" min={0} step={1} value={qtyOk} onChange={(e) => setQtyOk(e.target.value)} required />
        </Field>
        <Field label="Qty_Scrap">
          <Input type="number" min={0} step={1} value={qtyScrap} onChange={(e) => setQtyScrap(e.target.value)} />
        </Field>
        <Field label="Tanggal (opsional)">
          <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </Field>
      </div>

      <div className="space-y-2">
        <Label>Keterangan</Label>
        <textarea className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "Menyimpan…" : "Simpan Stok Bersama"}
      </Button>
    </form>
  );
}
