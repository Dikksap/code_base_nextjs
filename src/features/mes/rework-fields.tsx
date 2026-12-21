"use client";

import { STAGES } from "@/domain/jadwal/realisasi";
import { workProcs } from "@/domain/rework";
import { Field, selectClass } from "./form-ui";

export interface CauseTarget { cause: string; target: string }

export const procName = (id: string): string => STAGES.find((s) => s.pid === id)?.name ?? id;

/** Tujuan mengikuti penyebab sampai diubah sendiri. */
export const withCause = (value: CauseTarget, cause: string): CauseTarget => ({
  cause,
  target: !value.target || value.target === value.cause ? cause : value.target,
});

/** Divisi penyebab dan tujuan rework; pilihannya divisi yang sudah dilalui sampai titik tolakan `pid`. */
export function CauseTargetFields({ pid, value, onChange }: { pid: string; value: CauseTarget; onChange: (v: CauseTarget) => void }) {
  const options = workProcs(pid).map((id) => <option key={id} value={id}>{procName(id)}</option>);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Field label="Divisi penyebab">
        <select className={selectClass} value={value.cause} onChange={(e) => onChange(withCause(value, e.target.value))} required>
          <option value="">— Pilih divisi —</option>
          {options}
        </select>
      </Field>
      <Field label="Tujuan rework">
        <select className={selectClass} value={value.target} onChange={(e) => onChange({ ...value, target: e.target.value })} required>
          <option value="">— Pilih tujuan —</option>
          {options}
        </select>
      </Field>
    </div>
  );
}
