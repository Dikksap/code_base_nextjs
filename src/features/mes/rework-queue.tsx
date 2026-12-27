"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { P } from "@/domain/config";
import { workProcs } from "@/domain/rework";
import { submitReworkStepAction } from "./actions";
import { ErrorList, Field, FormHeader, formCardClass, selectClass } from "./form-ui";
import type { ReworkQueueItem } from "./queries";
import { CauseTargetFields } from "./rework-fields";
import { procName } from "./rework-names";

type Reasons = Record<"REWORK_REASON" | "REWORK_HANDLING" | "SCRAP_REASON" | "SCRAP_HANDLING", string[]>;
interface Operator { id: string; name?: string }

const num = (s: string) => (s.trim() === "" ? 0 : Number(s));
const INSPECTS: string[] = [P.TOPCOAT, P.QC1, P.ASSEMBLY, P.QC2];
const EMPTY = {
  ok: "", rework: "", scrap: "", back: "", backTo: "", size: "", reason: "", handling: "",
  scrapReason: "", scrapHandling: "", note: "", tanggal: "", cause: "", target: "",
};

function Pick({ label, value, onChange, items }: { label: string; value: string; onChange: (v: string) => void; items: string[] }) {
  return (
    <Field label={label}>
      <select className={selectClass} value={value} onChange={(e) => onChange(e.target.value)} required>
        <option value="">— Pilih —</option>
        {items.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
    </Field>
  );
}

function Qty({ label, value, max, onChange }: { label: string; value: string; max: number; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <Input type="number" min={0} max={max} step={1} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

function Row({ proc, item, operatorId, reasons }: { proc: string; item: ReworkQueueItem; operatorId: string; reasons: Reasons }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const [d, setD] = useState(EMPTY);
  const set = (patch: Partial<typeof EMPTY>) => setD((x) => ({ ...x, ...patch }));
  const inspection = proc === P.QC1 || proc === P.QC2 || item.inspection;
  // Kartu stok bersama hanya boleh ditolak lagi saat diperiksa ulang.
  const canReject = item.pool ? item.inspection : INSPECTS.includes(proc);
  const earlier = workProcs(proc).filter((w) => w < proc);
  const [ok, rework, scrap, back] = [num(d.ok), num(d.rework), num(d.scrap), num(d.back)];
  const size = item.sizes.length === 1 ? item.sizes[0]! : d.size;
  const total = ok + rework + scrap + back;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    startTransition(async () => {
      const res = await submitReworkStepAction({
        cardId: item.cardId, proc, round: item.round, operatorId,
        qtyOk: ok, qtyRework: rework, qtyScrap: scrap, qtySendBack: back,
        targetProc: rework > 0 ? d.target : back > 0 ? d.backTo : undefined,
        causeProc: rework > 0 ? d.cause : undefined,
        reason: rework > 0 ? d.reason : undefined,
        handling: rework > 0 ? d.handling : undefined,
        scrapReason: scrap > 0 ? d.scrapReason : undefined,
        scrapHandling: scrap > 0 ? d.scrapHandling : undefined,
        size: ok > 0 && size ? size : undefined,
        note: d.note.trim() || undefined,
        tanggal: d.tanggal || undefined,
      });
      if (res.ok) {
        toast.success(res.message ?? "Rework tersimpan.");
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
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold">{item.cardId}</span>
        {item.inspection ? <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">Periksa ulang</span> : null}
        <span>{item.origin}</span>
        <span className="text-muted-foreground">
          Ditolak di {item.rejectStage} · penyebab {procName(item.causeProc)} · <strong>{item.qty} pcs</strong> · umur {item.ageDays} hari · putaran {item.round}
        </span>
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Qty label={inspection ? "Lolos" : "Selesai"} value={d.ok} max={item.qty} onChange={(ok) => set({ ok })} />
        {canReject ? <Qty label="Rework lagi" value={d.rework} max={item.qty} onChange={(rework) => set({ rework })} /> : null}
        <Qty label="Scrap" value={d.scrap} max={item.qty} onChange={(scrap) => set({ scrap })} />
        {earlier.length && !item.inspection ? <Qty label="Kirim mundur" value={d.back} max={item.qty} onChange={(back) => set({ back })} /> : null}
        {proc === P.ASSEMBLY && ok > 0 ? <Pick label="Ukuran" value={size} onChange={(v) => set({ size: v })} items={item.sizes} /> : null}
        {back > 0 ? (
          <Field label="Dikirim ke">
            <select className={selectClass} value={d.backTo} onChange={(e) => set({ backTo: e.target.value })} required>
              <option value="">— Pilih divisi —</option>
              {earlier.map((id) => <option key={id} value={id}>{procName(id)}</option>)}
            </select>
          </Field>
        ) : null}
      </div>
      {rework > 0 ? (
        <div className="space-y-3">
          <CauseTargetFields pid={item.pool ? earlier.at(-1)! : proc} value={{ cause: d.cause, target: d.target }} onChange={set} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Pick label="Alasan rework" value={d.reason} onChange={(reason) => set({ reason })} items={reasons.REWORK_REASON} />
            <Pick label="Penanganan rework" value={d.handling} onChange={(handling) => set({ handling })} items={reasons.REWORK_HANDLING} />
          </div>
        </div>
      ) : null}
      {scrap > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Pick label="Alasan scrap" value={d.scrapReason} onChange={(scrapReason) => set({ scrapReason })} items={reasons.SCRAP_REASON} />
          <Pick label="Penanganan scrap" value={d.scrapHandling} onChange={(scrapHandling) => set({ scrapHandling })} items={reasons.SCRAP_HANDLING} />
        </div>
      ) : null}
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Tanggal (opsional)">
          <Input type="date" value={d.tanggal} onChange={(e) => set({ tanggal: e.target.value })} />
        </Field>
        <div className="min-w-48 flex-1">
          <Field label="Keterangan (opsional)">
            <Input value={d.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        </div>
        <Button type="submit" disabled={pending || !operatorId || total <= 0 || total > item.qty}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          {pending ? "Menyimpan…" : "Simpan"}
        </Button>
      </div>
    </form>
  );
}

/** Antrean kartu rework satu divisi, terpisah dari input helm biasa. Tidak tampil bila kosong. */
export function ReworkQueue({ proc, items, operators, reasons }: { proc: string; items: ReworkQueueItem[]; operators: Operator[]; reasons: Reasons }) {
  const [chosen, setOperatorId] = useState("");
  const operatorId = chosen || (operators.length === 1 ? operators[0]!.id : "");
  if (!items.length) return null;
  return (
    <section className={formCardClass}>
      <FormHeader
        icon={RotateCcw}
        title={`Antrean rework · ${procName(proc)}`}
        description={`${items.reduce((t, i) => t + i.qty, 0)} pcs menunggu, yang paling lama ditolak di atas.`}
      />
      <div className="max-w-xs">
        <Field label="Operator">
          <select className={selectClass} value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
            <option value="">— Pilih operator —</option>
            {operators.map((o) => <option key={o.id} value={o.id}>{o.name ?? o.id}</option>)}
          </select>
        </Field>
      </div>
      {items.map((item) => (
        <Row key={`${item.cardId}-${item.round}`} proc={proc} item={item} operatorId={operatorId} reasons={reasons} />
      ))}
    </section>
  );
}
