import type { Snapshot } from "../types";
import { act, byId, sum } from "../util";
import type { Capacity } from "./kapasitas";
import { buildCalendar } from "./kalender";
import { diffDays } from "./tanggal";
import type { ScheduleSettings } from "./types";

export interface PoPlan { priority: number | null; deadline: string | null }

export interface ScheduleRow {
  order: number; poId: string; product: string; priority: number | null;
  remaining: number; toProcess: number; bottleneck: string; bottleneckCap: number;
  changeover: number; startAt: number; endAt: number;
  startDate: string | null; endMainDate: string | null; endDate: string | null;
  deadline: string | null; slackDays: number | null;
  status: "Aman" | "Mepet" | "Terlambat" | "Tanpa deadline";
}

const EPS = 1e-6;

export function buildSchedule(
  S: Snapshot,
  cap: Capacity,
  settings: ScheduleSettings,
  holidays: ReadonlySet<string>,
  plans: Record<string, PoPlan>,
): ScheduleRow[] {
  const cal = buildCalendar(settings.startDate, holidays);
  const firstCumAtLeast = (x: number) => cal.find((d) => d.cum >= x - EPS)?.day ?? null;

  const items = S.pos
    .filter((po) => !["Cancelled", "Draft", "Completed"].includes(po.status))
    .map((po, index) => {
      const p = byId(S.products, po.productId);
      const remaining = Math.max(0, po.target - sum(S.fg.filter((f) => act(f) && f.poId === po.id), (f) => f.qtyFg));
      const toProcess = cap.yield > 0 ? Math.ceil(remaining / cap.yield - 1e-9) : 0;
      // Urutan daftar = urutan penentu bila dua divisi sama lambatnya (seperti sheet).
      const list: [string, number][] = [
        ["Decal", p?.variant === "Motif" ? cap.used.DECAL_MOTIF : cap.used.DECAL_SOLID],
        ["Topcoat", cap.used.TOPCOAT], ["Basecoat", cap.used.BASECOAT], ["Buffing", cap.used.BUFFING],
        ["QC 1", cap.used.QC1], ["Assembly", cap.used.ASSEMBLY], ["QC 2", cap.used.QC2],
      ];
      const [bottleneck, bottleneckCap] = list.reduce((a, b) => (b[1] < a[1] ? b : a));
      const plan = plans[po.id] ?? { priority: null, deadline: null };
      return {
        poId: po.id, color: p?.color ?? "", product: p ? `${p.name} - ${p.variant} - ${p.color}` : po.productId,
        remaining, toProcess, bottleneck, bottleneckCap,
        days: bottleneckCap > 0 ? toProcess / bottleneckCap : 0, index, ...plan,
      };
    })
    .sort((a, b) => (a.priority ?? 1000 + a.days) - (b.priority ?? 1000 + b.days) || a.index - b.index);

  let end = 0;
  let prevColor: string | null = null;
  return items.map((it, i) => {
    const changeover = prevColor !== null && it.color !== prevColor ? cap.colorChangeMinutes / (cap.workHours * 60) : 0;
    const startAt = end;
    end = startAt + changeover + it.days;
    prevColor = it.color;
    const total = end + cap.dryBasecoat + cap.dryTopcoat + settings.handoffWorkdays;
    const startDate = cal.find((d) => d.cum > startAt + EPS)?.day ?? null;
    const endDate = firstCumAtLeast(total);
    let status: ScheduleRow["status"] = "Tanpa deadline";
    if (it.deadline) {
      const withBuffer = firstCumAtLeast(total + settings.bufferWorkdays);
      status = !endDate ? "Terlambat"
        : withBuffer && withBuffer <= it.deadline ? "Aman"
          : endDate <= it.deadline ? "Mepet" : "Terlambat";
    }
    return {
      order: i + 1, poId: it.poId, product: it.product, priority: it.priority,
      remaining: it.remaining, toProcess: it.toProcess, bottleneck: it.bottleneck, bottleneckCap: it.bottleneckCap,
      changeover, startAt, endAt: end, startDate, endMainDate: firstCumAtLeast(end), endDate,
      deadline: it.deadline, slackDays: it.deadline && endDate ? diffDays(it.deadline, endDate) : null, status,
    };
  });
}

