"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { DIVISIONS, defaultDivision } from "@/domain/jadwal/types";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { firstZodErrors, type MesActionResult } from "@/features/mes/schema";
import { loadPlanning } from "./queries";

const fail = (errors: string[]): MesActionResult => ({ ok: false, errors });

/** Cek sesi/peran, validasi form, jalankan, lalu segarkan semua halaman MES. */
async function run<T>(
  data: FormData,
  schema: z.ZodType<T>,
  adminOnly: boolean,
  work: (input: T, actor: string) => Promise<string>,
): Promise<MesActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail(["Sesi berakhir. Masuk lagi untuk melanjutkan."]);
  if (adminOnly && user.role !== "ADMIN") return fail(["Hanya admin yang dapat mengubah pengaturan ini."]);
  const parsed = schema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return fail(firstZodErrors(parsed.error));
  try {
    const message = await work(parsed.data, user.email);
    revalidatePath("/mes", "layout");
    return { ok: true, errors: [], message };
  } catch (e) {
    return fail([e instanceof Error ? (e.message.split("\n").filter(Boolean).at(-1) ?? "Gagal menyimpan.").slice(0, 200) : "Gagal menyimpan."]);
  }
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal wajib diisi.");
const date = (s: string) => new Date(`${s}T00:00:00Z`);
const required = (label: string) => z.string().trim().min(1, `${label} wajib diisi.`);
const amount = (label: string, max = 1_000_000) =>
  required(label)
    .transform((s) => Number(s.replace(",", ".")))
    .pipe(z.number({ message: `${label} harus angka.` }).min(0, `${label} tidak boleh negatif.`).max(max, `${label} terlalu besar.`));
const optional = (label: string, max = 1_000_000) =>
  z.string().trim().transform((s) => (s === "" ? null : Number(s.replace(",", "."))))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v <= max), `${label} tidak valid.`);

export async function saveScheduleAction(_: MesActionResult | null, data: FormData) {
  const schema = z.object({
    startDate: day,
    bufferWorkdays: amount("Cadangan sebelum deadline", 365),
    handoffWorkdays: amount("Estafet antar proses", 365),
    dryAfterBasecoat: amount("Pengeringan Basecoat", 365),
    dryAfterTopcoat: amount("Pengeringan Topcoat", 365),
    colorChangeMinutes: amount("Waktu ganti warna", 1440),
    workHoursPerDay: amount("Jam kerja", 24).refine((v) => v > 0, "Jam kerja harus lebih dari 0."),
    overallYield: amount("Yield", 100).refine((v) => v > 0, "Yield harus lebih dari 0%."),
  });
  return run(data, schema, true, async (v) => {
    const row = { ...v, startDate: date(v.startDate), overallYield: v.overallYield / 100 };
    await db.scheduleSetting.upsert({ where: { id: 1 }, update: row, create: { id: 1, ...row } });
    return "Pengaturan jadwal tersimpan.";
  });
}

export async function addHolidayAction(_: MesActionResult | null, data: FormData) {
  return run(data, z.object({ date: day, name: z.string().trim().max(100) }), true, async (v) => {
    await db.holiday.upsert({ where: { date: date(v.date) }, update: { name: v.name }, create: { date: date(v.date), name: v.name } });
    return "Hari libur tersimpan.";
  });
}

export async function removeHolidayAction(_: MesActionResult | null, data: FormData) {
  return run(data, z.object({ date: day }), true, async (v) => {
    await db.holiday.deleteMany({ where: { date: date(v.date) } });
    return "Hari libur dihapus.";
  });
}

export async function saveCapacityAction(_: MesActionResult | null, data: FormData) {
  const shape: Record<string, z.ZodType> = {
    useForm: z.enum(["ya", "tidak"]),
    effectiveHours: optional("Jam kerja efektif", 24),
    changeoverMinutes: optional("Waktu ganti", 1440),
  };
  for (const { key, label } of DIVISIONS) {
    shape[`${key}.workers`] = optional(`${label}: jumlah orang`);
    shape[`${key}.minutesPerUnit`] = optional(`${label}: menit per unit`);
    shape[`${key}.lossMinutesPerDay`] = optional(`${label}: waktu hilang`, 1440);
    shape[`${key}.rejectPct`] = optional(`${label}: reject %`, 100);
    shape[`${key}.waitHours`] = optional(`${label}: waktu tunggu`);
    shape[`${key}.knownCapacity`] = optional(`${label}: kapasitas diketahui`);
  }
  return run(data, z.object(shape), true, async (raw) => {
    const v = raw as Record<string, number | null> & { useForm: string };
    const form = { useForm: v.useForm === "ya", effectiveHours: v.effectiveHours ?? null, changeoverMinutes: v.changeoverMinutes ?? null };
    await db.$transaction([
      db.capacityFormSetting.upsert({ where: { id: 1 }, update: form, create: { id: 1, ...form } }),
      ...DIVISIONS.map(({ key }) => {
        const f = (name: string) => v[`${key}.${name}`] ?? null;
        const reject = f("rejectPct");
        const row = {
          workers: f("workers"), minutesPerUnit: f("minutesPerUnit"), lossMinutesPerDay: f("lossMinutesPerDay"),
          rejectPct: reject === null ? null : reject / 100, waitHours: f("waitHours"), knownCapacity: f("knownCapacity"),
        };
        return db.divisionCapacity.upsert({ where: { key }, update: row, create: { key, legacyCapacity: defaultDivision(key).legacyCapacity, ...row } });
      }),
    ]);
    return "Formulir kapasitas tersimpan.";
  });
}

const divisionKey = z.enum(DIVISIONS.map((d) => d.key) as [string, ...string[]], { message: "Pilih divisi." });

export async function saveDailyAction(_: MesActionResult | null, data: FormData) {
  const schema = z
    .object({
      date: day, division: divisionKey, dayType: z.enum(["HARI_PENUH", "SABTU", "LAINNYA"]),
      processed: amount("Jumlah diproses").pipe(z.number().int("Jumlah diproses harus bilangan bulat.")),
      ok: amount("Jumlah OK").pipe(z.number().int("Jumlah OK harus bilangan bulat.")),
      note: z.string().trim().max(300),
    })
    .refine((v) => v.ok <= v.processed, "Jumlah OK tidak boleh melebihi jumlah diproses.");
  return run(data, schema, false, async (v) => {
    const row = { ...v, date: date(v.date) };
    await db.dailyCapacityLog.upsert({ where: { date_division: { date: row.date, division: row.division } }, update: row, create: row });
    return "Data harian tersimpan.";
  });
}

/** "Pakai rata-rata ke formulir kapasitas": kolom I dan J sheet DATA_HARIAN. */
export async function applyAveragesAction(_: MesActionResult | null, data: FormData) {
  return run(data, z.object({}), true, async () => {
    // Hari ini belum selesai, jadi hitungan otomatisnya belum ikut dirata-rata.
    const { daily, today } = await loadPlanning();
    const rows = daily.filter((r) => r.dayType === "HARI_PENUH" && !(r.auto && r.day === today));
    let n = 0;
    for (const { key } of DIVISIONS) {
      const own = rows.filter((r) => r.division === key);
      if (!own.length) continue;
      const processed = own.reduce((t, r) => t + r.processed, 0);
      const ok = own.reduce((t, r) => t + r.ok, 0);
      const row = { knownCapacity: Math.round(processed / own.length), rejectPct: processed ? 1 - ok / processed : 0 };
      await db.divisionCapacity.upsert({ where: { key }, update: row, create: { key, legacyCapacity: defaultDivision(key).legacyCapacity, ...row } });
      n++;
    }
    if (!n) throw new Error("Belum ada baris \"Hari penuh\" untuk dirata-rata.");
    return `Rata-rata dipakai untuk ${n} divisi.`;
  });
}

export async function addVarianceNoteAction(_: MesActionResult | null, data: FormData) {
  const schema = z.object({
    date: day,
    stage: z.enum(["Buffing", "Basecoat", "Decal", "Topcoat", "QC 1", "Assembly", "QC 2"], { message: "Pilih tahap." }),
    reason: required("Alasan").pipe(z.string().max(300, "Alasan terlalu panjang.")),
  });
  return run(data, schema, false, async (v) => {
    await db.varianceNote.createMany({ data: [{ ...v, date: date(v.date) }], skipDuplicates: true });
    return "Catatan alasan tersimpan.";
  });
}

export async function savePoPlanAction(_: MesActionResult | null, data: FormData) {
  const schema = z.object({
    poId: required("PO"),
    priority: optional("Prioritas", 10_000).refine((v) => v === null || Number.isInteger(v), "Prioritas harus bilangan bulat."),
    deadline: z.union([day, z.literal("")]),
  });
  return run(data, schema, true, async (v) => {
    await db.productionOrder.update({
      where: { id: v.poId },
      data: { priority: v.priority, deadline: v.deadline ? date(v.deadline) : null },
    });
    return "Prioritas dan deadline tersimpan.";
  });
}

export async function addDowntimeAction(_: MesActionResult | null, data: FormData) {
  const time = z.string().regex(/^\d{2}:\d{2}$/, "Jam mulai dan selesai wajib diisi.");
  const schema = z
    .object({
      date: day, processId: required("Tahap"), startTime: time, endTime: time,
      cause: z.enum(["Kerusakan Mesin", "Setup / Changeover", "Material Habis", "Listrik Padam", "Tidak Ada Operator", "Maintenance", "Lainnya"], { message: "Pilih penyebab." }),
      machine: z.string().trim().max(100), note: z.string().trim().max(300),
    })
    .refine((v) => v.startTime !== v.endTime, "Jam mulai dan selesai sama; durasi tidak boleh 0 menit.");
  return run(data, schema, false, async ({ date: d, ...v }, actor) => {
    const proc = await db.process.findUnique({ where: { id: v.processId } });
    if (!proc || !proc.active || !["Produksi", "QC"].includes(proc.kind)) throw new Error("Pilih tahap produksi atau QC.");
    const at = new Date(`${d}T00:00:00+07:00`);
    const minutesOf = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
    const minutes = (minutesOf(v.endTime) - minutesOf(v.startTime) + 1440) % 1440;
    const same = await db.downtime.findFirst({ where: { at, processId: v.processId, startTime: v.startTime, endTime: v.endTime, machine: v.machine } });
    if (same) throw new Error("Downtime duplikat: sudah tercatat.");
    const row = await db.downtime.create({ data: { at, minutes, ...v } });
    await db.auditLog.create({ data: { actor, action: "DOWNTIME", record: String(row.id), reason: "Input downtime", detail: `${proc.name}; ${minutes} menit; ${v.cause}` } });
    return `Downtime tersimpan: ${minutes} menit.`;
  });
}
