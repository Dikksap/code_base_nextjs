"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PoolStage } from "@/domain/types";
import { submitCheckAction } from "./actions";
import { CancelButton } from "./cancel-button";
import { ErrorList, Field, FormHeader, formCardClass, selectClass } from "./form-ui";
import { procName } from "./rework-names";

type Reasons = Record<"REWORK_REASON" | "REWORK_HANDLING" | "SCRAP_REASON" | "SCRAP_HANDLING", string[]>;

export interface CheckLotView { stage: PoolStage; key: string; qty: number; age: string; causes: string[] }
export interface CheckRecentView { id: string; at: string; key: string; summary: string; active: boolean }

const num = (s: string) => (s.trim() === "" ? 0 : Number(s));
const EMPTY = { pass: "", rework: "", scrap: "", cause: "", target: "", reason: "", handling: "", scrapReason: "", scrapHandling: "", note: "" };

function Pick({ label, value, onChange, items, name }: { label: string; value: string; onChange: (v: string) => void; items: string[]; name?: (v: string) => string }) {
  return (
    <Field label={label}>
      <select className={selectClass} value={value} onChange={(e) => onChange(e.target.value)} required>
        <option value="">— Pilih —</option>
        {items.map((x) => <option key={x} value={x}>{name ? name(x) : x}</option>)}
      </select>
    </Field>
  );
}

function Qty({ label, value, max, onChange }: { label: string; value: string; max: number; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <Input type="number" inputMode="numeric" min={0} max={max} step={1} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

function Lot({ lot, operatorId, tanggal, reasons }: { lot: CheckLotView; operatorId: string; tanggal: string; reasons: Reasons }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const [d, setD] = useState(EMPTY);
  const set = (patch: Partial<typeof EMPTY>) => setD((x) => ({ ...x, ...patch }));
  const [pass, rework, scrap] = [num(d.pass), num(d.rework), num(d.scrap)];
  const total = pass + rework + scrap;
  // Penyebab bawaan = divisi pembuat (pilihan terakhir); tujuan bawaan = penyebab.
  const cause = d.cause || lot.causes.at(-1)!;
  const target = d.target || cause;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    startTransition(async () => {
      const res = await submitCheckAction({
        stage: lot.stage, key: lot.key, operatorId, qtyPass: pass, qtyRework: rework, qtyScrap: scrap,
        causeProc: rework + scrap > 0 ? cause : undefined,
        targetProc: rework > 0 ? target : undefined,
        reason: rework > 0 ? d.reason : undefined,
        handling: rework > 0 ? d.handling : undefined,
        scrapReason: scrap > 0 ? d.scrapReason : undefined,
        scrapHandling: scrap > 0 ? d.scrapHandling : undefined,
        note: d.note.trim() || undefined,
        tanggal: tanggal || undefined,
      });
      if (res.ok) {
        toast.success(res.message ?? "Pemeriksaan tersimpan.");
        setD(EMPTY);
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border p-3">
      <ErrorList errors={errors} />
      <p className="flex flex-wrap items-baseline gap-x-3 text-sm">
        <span className="font-semibold">{lot.key || "Semua"}</span>
        <span className="text-muted-foreground"><strong>{lot.qty} pcs</strong> menunggu · paling lama {lot.age}</span>
      </p>
      <div className="grid grid-cols-3 gap-2">
        <Qty label="Lolos" value={d.pass} max={lot.qty} onChange={(pass) => set({ pass })} />
        <Qty label="Rework" value={d.rework} max={lot.qty} onChange={(rework) => set({ rework })} />
        <Qty label="Scrap" value={d.scrap} max={lot.qty} onChange={(scrap) => set({ scrap })} />
      </div>
      {rework + scrap > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {rework > 0 ? <Pick label="Kirim ke" value={target} onChange={(target) => set({ target })} items={lot.causes} name={procName} /> : null}
          <Pick label="Divisi penyebab" value={cause} onChange={(cause) => set({ cause })} items={lot.causes} name={procName} />
          {rework > 0 ? <Pick label="Alasan rework" value={d.reason} onChange={(reason) => set({ reason })} items={reasons.REWORK_REASON} /> : null}
          {rework > 0 ? <Pick label="Penanganan rework" value={d.handling} onChange={(handling) => set({ handling })} items={reasons.REWORK_HANDLING} /> : null}
          {scrap > 0 ? <Pick label="Alasan scrap" value={d.scrapReason} onChange={(scrapReason) => set({ scrapReason })} items={reasons.SCRAP_REASON} /> : null}
          {scrap > 0 ? <Pick label="Penanganan scrap" value={d.scrapHandling} onChange={(scrapHandling) => set({ scrapHandling })} items={reasons.SCRAP_HANDLING} /> : null}
        </div>
      ) : null}
      <Field label="Keterangan (opsional)">
        <Input value={d.note} onChange={(e) => set({ note: e.target.value })} />
      </Field>
      <Button type="submit" className="w-full sm:w-auto" disabled={pending || !operatorId || total <= 0 || total > lot.qty}>
        {pending ? <Loader2 className="animate-spin" /> : <Save />}
        {pending ? "Menyimpan…" : "Simpan pemeriksaan"}
      </Button>
    </form>
  );
}

/** Pemeriksaan terima hasil divisi sebelumnya. Selalu tampil agar divisi tahu tempat melaporkan reject. */
export function CheckForm({ from, lots, operators, reasons, recent }: {
  from: string; lots: CheckLotView[]; operators: { id: string; name?: string }[]; reasons: Reasons; recent: CheckRecentView[];
}) {
  const [chosen, setOperatorId] = useState("");
  const operatorId = chosen || (operators.length === 1 ? operators[0]!.id : "");
  const [tanggal, setTanggal] = useState("");
  return (
    <section className={formCardClass}>
      <FormHeader icon={ClipboardCheck} title={`Menunggu diperiksa · dari ${from}`} description={`${lots.reduce((t, l) => t + l.qty, 0)} pcs. Hanya yang lolos yang bisa dikerjakan.`} />
      {lots.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Operator pemeriksa">
            <select className={selectClass} value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
              <option value="">— Pilih operator —</option>
              {operators.map((o) => <option key={o.id} value={o.id}>{o.name ?? o.id}</option>)}
            </select>
          </Field>
          <Field label="Tanggal periksa (opsional)">
            <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </Field>
        </div>
      ) : null}
      {!lots.length ? (
        <p className="text-sm text-muted-foreground">
          Belum ada hasil {from} yang menunggu. Isian Lolos, Rework, dan Scrap muncul di sini setelah {from} menyimpan input baru. Hasil lama sebelum pembaruan sudah dianggap lolos.
        </p>
      ) : null}
      {lots.map((lot) => <Lot key={`${lot.stage}|${lot.key}`} lot={lot} operatorId={operatorId} tanggal={tanggal} reasons={reasons} />)}
      {recent.length ? (
        <details>
          <summary className="cursor-pointer text-sm font-semibold">Pemeriksaan terakhir</summary>
          <ul className="mt-2 space-y-2">
            {recent.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 border-t pt-2 text-sm">
                <span>{r.at} · {r.key || "Semua"} · {r.summary}</span>
                {r.active ? <CancelButton kind="check" recordId={r.id} /> : <span className="text-muted-foreground">Dibatalkan</span>}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
