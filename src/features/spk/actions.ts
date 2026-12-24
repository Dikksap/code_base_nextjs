"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { StageName } from "@/domain/jadwal/realisasi";
import { formatSpkNumber, operatorsFor } from "@/domain/spk";
import { firstZodErrors, type MesActionResult } from "@/features/mes/schema";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { spkSchema, templateSchema } from "./schema";

const fail = (errors: string[]): MesActionResult => ({ ok: false, errors });
const SESSION_MSG = "Sesi berakhir. Masuk lagi untuk melanjutkan.";
const SAVE_MSG = "Gagal menyimpan ke database. Coba lagi.";

export async function saveTemplateAction(_: MesActionResult | null, data: FormData): Promise<MesActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail([SESSION_MSG]);
  if (user.role !== "ADMIN") return fail(["Hanya admin yang dapat mengubah template."]);
  const parsed = templateSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  const id = Number(data.get("id")) || 0;
  const row = { ...parsed.data, active: data.get("active") !== null };
  try {
    if (id) await db.spkTemplate.update({ where: { id }, data: row });
    else await db.spkTemplate.create({ data: row });
  } catch {
    return fail([SAVE_MSG]);
  }
  revalidatePath("/mes/spk", "layout");
  return { ok: true, errors: [], message: "Template tersimpan." };
}

export async function createSpkAction(_: MesActionResult | null, data: FormData): Promise<MesActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail([SESSION_MSG]);
  const parsed = spkSchema.safeParse({ ...Object.fromEntries(data), operators: data.getAll("operators") });
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  const v = parsed.data;
  const stage: StageName = v.stage;
  let id: number;
  try {
    const [template, operators] = await Promise.all([
      db.spkTemplate.findFirst({ where: { id: v.templateId, active: true } }),
      db.operator.findMany(),
    ]);
    if (!template) return fail(["Template tidak ditemukan atau sudah nonaktif."]);
    const allowed = new Set(operatorsFor(operators, stage).map((o) => o.name));
    if (!v.operators.every((name) => allowed.has(name))) return fail(["Ada operator yang bukan anggota aktif divisi ini."]);

    const month = v.date.slice(0, 7);
    const [year, mm] = month.split("-").map(Number);
    ({ id } = await db.$transaction(async (tx) => {
      // Kunci per divisi agar dua pengguna tidak mendapat nomor yang sama.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"spk:" + stage}))`;
      const last = await tx.spk.aggregate({
        _max: { seq: true },
        where: { stage, date: { gte: new Date(Date.UTC(year, mm - 1, 1)), lt: new Date(Date.UTC(year, mm, 1)) } },
      });
      const seq = (last._max.seq ?? 0) + 1;
      return tx.spk.create({
        data: {
          number: formatSpkNumber(template.numberFormat, stage, v.date, seq),
          seq, stage,
          date: new Date(`${v.date}T00:00:00Z`),
          target: v.target,
          operators: v.operators,
          note: v.note,
          title: template.title,
          opening: template.opening,
          instructions: template.instructions,
          signers: template.signers,
          createdBy: user.email,
        },
        select: { id: true },
      });
    }));
  } catch {
    return fail([SAVE_MSG]);
  }
  revalidatePath("/mes/spk", "layout");
  redirect(`/mes/spk/${id}`);
}
