"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Save, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { StageStatus } from "@/domain/jadwal/realisasi";
import { fmtDay } from "@/domain/jadwal/tanggal";
import type { StageOptions, StageTarget } from "@/domain/stage";
import { num, pct } from "@/features/laporan/format";
import { submitStageAction } from "./actions";
import { ErrorList, Field, formCardClass, selectClass, textareaClass } from "./form-ui";
import { CauseTargetFields } from "./rework-fields";

type Reasons = Record<"REWORK_REASON" | "REWORK_HANDLING" | "SCRAP_REASON" | "SCRAP_HANDLING", string[]>;

const TARGET_TONE: Record<StageStatus, string> = {
  Sesuai: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  Mepet: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  Tertinggal: "bg-destructive/15 text-destructive",
  "-": "bg-muted text-muted-foreground",
};

const toNum = (s: string) => (s.trim() === "" ? 0 : Number(s));

function Select({ label, value, onChange, placeholder, items }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  items: { value: string; label: string }[];
}) {
  return (
    <Field label={label}>
      <select className={selectClass} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{placeholder}</option>
        {items.map((i) => <option key={i.value} value={i.value}>{i.label}</option>)}
      </select>
    </Field>
  );
}

const plain = (list: string[]) => list.map((x) => ({ value: x, label: x }));

export function StageForm({ proc, options, reasons, target }: { proc: string; options: StageOptions; reasons: Reasons; target?: StageTarget }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const [success, setSuccess] = useState("");

  const [operatorId, setOperatorId] = useState(options.operators.length === 1 ? options.operators[0]!.id : "");
  const [pick, setPick] = useState("");
  const [size, setSize] = useState("");
  const [qty, setQty] = useState("");
  const [rework, setRework] = useState("");
  const [scrap, setScrap] = useState("");
  const [reworkReason, setReworkReason] = useState("");
  const [reworkHandling, setReworkHandling] = useState("");
  const [route, setRoute] = useState({ cause: "", target: "" });
  const [scrapReason, setScrapReason] = useState("");
  const [scrapHandling, setScrapHandling] = useState("");
  const [note, setNote] = useState("");
  const [tanggal, setTanggal] = useState("");

  const choice = options.choices.find((c) => c.value === pick);
  const sizes = options.sizes[pick] ?? [];
  const chosenSize = sizes.length === 1 ? sizes[0]! : sizes.includes(size) ? size : "";
  const rw = options.rework ? toNum(rework) : 0;
  const sc = options.defects ? toNum(scrap) : 0;
  const ok = toNum(qty) - rw - sc;

  const available = options.pickLabel ? choice?.tersedia : options.sisa;
  // Scrap tidak mengurangi kebutuhan PO: Buffing dan Decal dibatasi pada yang tidak dibuang (stok dicek server).
  const limited = proc === "P01" || proc === "P03" ? toNum(qty) - sc : toNum(qty);
  const over = available !== undefined && limited > available;
  const targetLeft = target ? Math.max(0, target.daily - target.dailyActual) : 0;
  const qtyHint = [
    available === undefined ? null : `Tersedia: ${available} pcs`,
    target && target.daily > 0 ? (targetLeft > 0 ? `Sisa target hari ini: ${num(targetLeft)} pcs` : "Target hari ini tercapai") : null,
  ].filter(Boolean).join(" · ") || undefined;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    setSuccess("");
    startTransition(async () => {
      const res = await submitStageAction({
        proc,
        operatorId,
        pick: pick || undefined,
        size: chosenSize || undefined,
        qty: toNum(qty),
        rework: rw,
        scrap: sc,
        note: note.trim() || undefined,
        reworkReason: rw > 0 ? reworkReason : undefined,
        reworkHandling: rw > 0 ? reworkHandling : undefined,
        reworkCause: rw > 0 ? route.cause : undefined,
        reworkTarget: rw > 0 ? route.target : undefined,
        scrapReason: sc > 0 ? scrapReason : undefined,
        scrapHandling: sc > 0 ? scrapHandling : undefined,
        tanggal: tanggal || undefined,
      });
      if (res.ok) {
        setSuccess(res.message ?? "Tersimpan.");
        toast.success(`${options.title} tersimpan.`);
        setQty(""); setRework(""); setScrap(""); setNote("");
        setReworkReason(""); setReworkHandling(""); setRoute({ cause: "", target: "" });
        setScrapReason(""); setScrapHandling("");
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  }

  return (
    <form onSubmit={submit} className={formCardClass}>
      <ErrorList errors={errors} />
      {success ? (
        <Alert>
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          <AlertDescription className="whitespace-pre-line">{success}</AlertDescription>
        </Alert>
      ) : null}

      {options.info ? <p className="rounded-lg border bg-muted/30 p-3 text-sm">{options.info}</p> : null}
      {options.tanpaMapping.length ? (
        <Alert variant="warning">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <AlertDescription>Warna ini belum ada di Master Warna: {options.tanpaMapping.join(", ")}</AlertDescription>
        </Alert>
      ) : null}
      {options.pickLabel && !options.choices.length ? (
        <Alert variant="warning">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <AlertDescription>Belum ada PO aktif yang cocok. Buat Production Order dulu.</AlertDescription>
        </Alert>
      ) : null}

      {target ? (
        <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
          <div className="space-y-0.5">
            <p className="text-xs text-muted-foreground">Target hari ini · {fmtDay(target.day)}</p>
            <p className="text-lg font-semibold tabular-nums">{num(target.daily)} pcs</p>
            <p className="text-xs text-muted-foreground">
              Realisasi {num(target.dailyActual)} pcs
              {target.daily > 0 ? ` · ${pct(target.dailyActual / target.daily)}` : ""}
              {target.daily > 0 ? (targetLeft > 0 ? ` · sisa ${num(targetLeft)} pcs` : " · tercapai") : ""}
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs text-muted-foreground">Kumulatif s/d hari ini</p>
            <p className="text-lg font-semibold tabular-nums">{num(target.cumActual)} / {num(target.cumTarget)} pcs</p>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              {target.cumTarget ? `${pct(target.cumActual / target.cumTarget)} dari target` : "belum ada target"}
              {target.status !== "-" ? (
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TARGET_TONE[target.status]}`}>{target.status}</span>
              ) : null}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Select
          label="Operator" value={operatorId} onChange={setOperatorId} placeholder="— Pilih operator —"
          items={options.operators.map((o) => ({ value: o.id, label: o.name }))}
        />
        <Field label="Tanggal (opsional)">
          <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </Field>
        {options.pickLabel ? (
          <div className="md:col-span-2">
            <Select
              label={options.pickLabel} value={pick} onChange={setPick} placeholder="— Pilih —"
              items={options.choices}
            />
          </div>
        ) : null}
        {options.size ? (
          <Select label="Ukuran" value={chosenSize} onChange={setSize} placeholder="— Pilih ukuran —" items={plain(sizes)} />
        ) : null}
      </div>

      <div className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-3">
        <Field label="Jumlah dikerjakan (pcs)" hint={qtyHint}>
          <Input type="number" min={1} step={1} value={qty} onChange={(e) => setQty(e.target.value)} required />
        </Field>
        {options.rework ? (
          <Field label="Rework (dikerjakan ulang)">
            <Input type="number" min={0} step={1} value={rework} onChange={(e) => setRework(e.target.value)} />
          </Field>
        ) : null}
        {options.defects ? (
          <Field label="Scrap (dibuang)">
            <Input type="number" min={0} step={1} value={scrap} onChange={(e) => setScrap(e.target.value)} />
          </Field>
        ) : null}
        <p className="text-sm font-medium sm:col-span-3" aria-live="polite">
          {ok < 0 ? "Rework + scrap melebihi jumlah dikerjakan." : `Hasil OK: ${ok}`}
          {over ? <span className="block text-destructive">Melebihi yang tersedia ({available} pcs).</span> : null}
        </p>
      </div>

      {rw > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Select label="Alasan rework" value={reworkReason} onChange={setReworkReason} placeholder="— Pilih alasan —" items={plain(reasons.REWORK_REASON)} />
          <Select label="Penanganan rework" value={reworkHandling} onChange={setReworkHandling} placeholder="— Pilih penanganan —" items={plain(reasons.REWORK_HANDLING)} />
          <div className="md:col-span-2">
            <CauseTargetFields pid={proc} value={route} onChange={setRoute} />
          </div>
        </div>
      ) : null}
      {sc > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Select label="Alasan scrap" value={scrapReason} onChange={setScrapReason} placeholder="— Pilih alasan —" items={plain(reasons.SCRAP_REASON)} />
          <Select label="Penanganan scrap" value={scrapHandling} onChange={setScrapHandling} placeholder="— Pilih rencana penanganan —" items={plain(reasons.SCRAP_HANDLING)} />
        </div>
      ) : null}

      <Field label="Keterangan (opsional)">
        <textarea className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </Field>

      <div className="flex justify-end border-t pt-4">
        <Button type="submit" disabled={pending || over || ok < 0}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          {pending ? "Menyimpan…" : "Simpan"}
        </Button>
      </div>
    </form>
  );
}
