import { z } from "zod";
import { STAGES, type StageName } from "@/domain/jadwal/realisasi";

const text = (label: string, max = 2000) => z.string().trim().max(max, `${label} terlalu panjang.`);
const required = (label: string, max = 120) => text(label, max).min(1, `${label} wajib diisi.`);
const PARTS = ["{DIV}", "{YYYY}", "{MM}", "{NNN}"];

export const templateSchema = z.object({
  name: required("Nama template"),
  title: required("Judul"),
  numberFormat: required("Format nomor", 60).refine(
    (v) => PARTS.every((p) => v.includes(p)),
    `Format nomor harus memuat ${PARTS.join(", ")}.`,
  ),
  opening: text("Kalimat pembuka"),
  instructions: text("Instruksi"),
  signers: text("Penanda tangan", 300)
    .transform((s) => s.split("\n").map((l) => l.trim()).filter(Boolean))
    .pipe(z.array(z.string()).min(1, "Isi minimal satu jabatan penanda tangan.").max(4, "Maksimal 4 penanda tangan.")),
});

export const spkSchema = z.object({
  templateId: z.coerce.number({ message: "Pilih template." }).int().positive("Pilih template."),
  date: z.iso.date("Tanggal tidak valid."),
  stage: z.enum(STAGES.map((s) => s.name) as [StageName, ...StageName[]], { message: "Pilih divisi." }),
  target: z.coerce.number({ message: "Target harus angka." }).int("Target harus bilangan bulat.").positive("Target harus lebih dari 0.").max(1_000_000, "Target terlalu besar."),
  operators: z.array(z.string().min(1)).min(1, "Pilih minimal satu operator."),
  note: text("Catatan", 1000),
});
