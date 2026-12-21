"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { QC_PROC } from "@/domain/config";
import { rejectPid } from "@/domain/rework";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitQcAction } from "./actions";
import { ErrorList, Field, FormHeader, formCardClass, selectClass, textareaClass } from "./form-ui";
import type { QcQueueItem } from "./queries";
import { CauseTargetFields } from "./rework-fields";

interface OperatorOption {
  id: string;
  name?: string;
  processId: string;
  active: boolean;
}
type Reasons = Record<"REWORK_REASON" | "REWORK_HANDLING" | "SCRAP_REASON" | "SCRAP_HANDLING", string[]>;
type Stage = QcQueueItem["stage"];
interface Line { key: number; reason: string; handling: string; qty: string; cause: string; target: string }
interface Draft { check: string; rework: Line[]; scrap: Line[] }

const num = (s: string) => (s.trim() === "" ? 0 : Number(s));
const total = (lines: Line[]) => lines.reduce((t, l) => t + num(l.qty), 0);
let lineKey = 0;

function ReasonLines({ kind, lines, reasons, handlings, onChange, rejectAt }: {
  kind: "rework" | "scrap"; lines: Line[]; reasons: string[]; handlings: string[]; onChange: (lines: Line[]) => void;
  /** Diisi untuk baris rework: titik tolakan, menentukan pilihan penyebab/tujuan. */
  rejectAt?: string;
}) {
  const set = (key: number, patch: Partial<Line>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  return (
    <div className="space-y-2">
      {lines.map((l) => (
        <div key={l.key} className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_6rem_auto]">
          <select aria-label={`Alasan ${kind}`} className={selectClass} value={l.reason} onChange={(e) => set(l.key, { reason: e.target.value })}>
            <option value="">— Alasan {kind} —</option>
            {reasons.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select aria-label={`Penanganan ${kind}`} className={selectClass} value={l.handling} onChange={(e) => set(l.key, { handling: e.target.value })}>
            <option value="">— Penanganan —</option>
            {handlings.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <Input aria-label={`Jumlah ${kind}`} type="number" min={1} step={1} placeholder="pcs" value={l.qty} onChange={(e) => set(l.key, { qty: e.target.value })} required />
          <Button type="button" variant="outline" aria-label={`Hapus baris ${kind}`} onClick={() => onChange(lines.filter((x) => x.key !== l.key))}>
            <X />
          </Button>
        </div>
        {rejectAt ? (
          <CauseTargetFields pid={rejectAt} value={{ cause: l.cause, target: l.target }} onChange={(v) => set(l.key, v)} />
        ) : null}
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...lines, { key: ++lineKey, reason: "", handling: "", qty: "", cause: "", target: "" }])}>
        <Plus /> Tambah alasan {kind}
      </Button>
    </div>
  );
}

export function QcForm({
  queue,
  operators,
  reasons,
  unmoved,
}: {
  queue: QcQueueItem[];
  operators: OperatorOption[];
  reasons: Reasons;
  /** Unit hasil Topcoat / Rework yang belum dipindahkan ke QC 1. */
  unmoved: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const [chosenStage, setStage] = useState<Stage>("QC 1");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [operatorId, setOperatorId] = useState("");
  const [note, setNote] = useState("");
  const [tanggal, setTanggal] = useState("");

  // Bila tahap terpilih sudah kosong, pindah ke tahap yang masih punya barang.
  const stage: Stage = queue.some((c) => c.stage === chosenStage) ? chosenStage : (queue[0]?.stage ?? "QC 1");
  const items = queue.filter((c) => c.stage === stage);
  const picked = items.filter((c) => drafts[c.refId]);
  const operatorOptions = operators.filter((o) => o.active && o.processId === QC_PROC[stage]);
  const operator = operatorOptions.some((o) => o.id === operatorId)
    ? operatorId
    : operatorOptions.length === 1 ? operatorOptions[0]!.id : "";
  const waiting = (s: Stage) => queue.filter((c) => c.stage === s).reduce((t, c) => t + c.remaining, 0);
  const pass = (refId: string) => {
    const d = drafts[refId]!;
    return num(d.check) - total(d.rework) - total(d.scrap);
  };
  const sumOf = (f: (refId: string) => number) => picked.reduce((t, c) => t + f(c.refId), 0);

  const toggle = (item: QcQueueItem, on: boolean) => {
    setErrors([]);
    setDrafts((all) => {
      const next = { ...all };
      if (on) next[item.refId] = { check: String(item.remaining), rework: [], scrap: [] };
      else delete next[item.refId];
      return next;
    });
  };
  const patch = (refId: string, change: Partial<Draft>) => setDrafts((all) => ({ ...all, [refId]: { ...all[refId]!, ...change } }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    const lines = (list: Line[]) => list.map((l) => ({ reason: l.reason, handling: l.handling, qty: num(l.qty) }));
    const reworkLines = (list: Line[]) => list.map((l) => ({ reason: l.reason, handling: l.handling, qty: num(l.qty), causeProc: l.cause, targetProc: l.target }));
    startTransition(async () => {
      const res = await submitQcAction({
        stage,
        operatorId: operator,
        note: note.trim() || undefined,
        tanggal: tanggal || undefined,
        items: picked.map((c) => ({
          poId: c.poId, batchId: c.batchId, productId: c.productId, refId: c.refId,
          qtyCheck: num(drafts[c.refId]!.check),
          reworkLines: reworkLines(drafts[c.refId]!.rework),
          scrapLines: lines(drafts[c.refId]!.scrap),
        })),
      });
      if (res.ok) {
        toast.success(res.message ?? "QC tersimpan.");
        setDrafts({}); setNote(""); setTanggal("");
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  }

  const moveHint = unmoved > 0 ? (
    <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
      {unmoved} unit belum dipindahkan ke QC 1.{" "}
      <Link href="/mes/perpindahan" className="font-medium underline">Catat di Perpindahan</Link> dulu agar muncul di daftar QC.
    </p>
  ) : null;

  if (!queue.length) {
    return (
      <>
        {moveHint}
        <EmptyState
          icon={ShieldCheck}
          title="Tidak ada barang yang menunggu QC"
          description="Untuk QC 1: pindahkan hasil Topcoat ke QC 1 lewat menu Perpindahan. Untuk QC 2: selesaikan Assembly dulu."
        />
      </>
    );
  }

  return (
    <form onSubmit={submit} className={formCardClass}>
      <FormHeader
        icon={ShieldCheck}
        title="Input QC"
        description="Centang semua barang yang diperiksa, lalu isi hanya yang rusak. Sisanya otomatis lolos."
      />
      <ErrorList errors={errors} />
      {moveHint}

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="1. Tahap QC">
          <select className={selectClass} value={stage} onChange={(e) => { setStage(e.target.value as Stage); setDrafts({}); setErrors([]); }}>
            {(["QC 1", "QC 2"] as const).map((s) => (
              <option key={s} value={s} disabled={!waiting(s)}>{s} (menunggu {waiting(s)} unit)</option>
            ))}
          </select>
        </Field>
        <Field label="Operator QC">
          <select className={selectClass} value={operator} onChange={(e) => setOperatorId(e.target.value)} required>
            <option value="">— Pilih operator —</option>
            {operatorOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </Field>
        <Field label="Tanggal (kosong = sekarang)">
          <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </Field>
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium">2. Barang yang diperiksa{stage === "QC 2" ? " (yang lolos menjadi Finished Goods)" : ""}</legend>
        {items.map((c) => {
          const d = drafts[c.refId];
          return (
            <div key={c.refId} className={`rounded-lg border p-3 ${d ? "bg-muted/30" : ""}`}>
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" className="mt-0.5 size-4" checked={!!d} onChange={(e) => toggle(c, e.target.checked)} />
                <span className="font-medium">{c.label.replace(`${c.stage} | `, "")}</span>
              </label>
              {d ? (
                <div className="mt-3 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Jumlah diperiksa">
                      <Input type="number" min={1} max={c.remaining} step={1} value={d.check} onChange={(e) => patch(c.refId, { check: e.target.value })} required />
                    </Field>
                    <Field label="Lolos (otomatis)" hint={pass(c.refId) < 0 ? "Rework + scrap melebihi jumlah diperiksa." : `Rework ${total(d.rework)} | Scrap ${total(d.scrap)}`}>
                      <Input readOnly value={pass(c.refId)} className="bg-muted font-semibold" />
                    </Field>
                  </div>
                  <ReasonLines kind="rework" rejectAt={rejectPid(stage)} lines={d.rework} reasons={reasons.REWORK_REASON} handlings={reasons.REWORK_HANDLING} onChange={(rework) => patch(c.refId, { rework })} />
                  <ReasonLines kind="scrap" lines={d.scrap} reasons={reasons.SCRAP_REASON} handlings={reasons.SCRAP_HANDLING} onChange={(scrap) => patch(c.refId, { scrap })} />
                </div>
              ) : null}
            </div>
          );
        })}
      </fieldset>

      <Field label="Keterangan (opsional)">
        <textarea className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p className="text-sm">
          {picked.length} barang · diperiksa <strong>{sumOf((id) => num(drafts[id]!.check))}</strong> · lolos <strong>{sumOf(pass)}</strong> · rework {sumOf((id) => total(drafts[id]!.rework))} · scrap {sumOf((id) => total(drafts[id]!.scrap))}
        </p>
        <Button type="submit" disabled={pending || !picked.length || picked.some((c) => pass(c.refId) < 0)}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          {pending ? "Menyimpan…" : "Simpan QC"}
        </Button>
      </div>
    </form>
  );
}
