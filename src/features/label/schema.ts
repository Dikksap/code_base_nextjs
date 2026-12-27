import { z } from "zod";
import { LABEL_FIELD_KEYS } from "@/domain/label";

const text = (label: string, max = 2000) => z.string().trim().max(max, `${label} terlalu panjang.`);
const required = (label: string, max = 120) => text(label, max).min(1, `${label} wajib diisi.`);

/** Checkbox HTML: "on" bila dicentang, absen (undefined) bila tidak. */
const checkbox = z
  .union([z.literal("on"), z.boolean()])
  .optional()
  .transform((v) => v === true || v === "on");

const imageUrl = text("Gambar", 750_000).refine(
  (v) =>
    v === "" ||
    v.startsWith("/") ||
    v.startsWith("http://") ||
    v.startsWith("https://") ||
    v.startsWith("data:image/"),
  "Gambar harus berupa URL (http/https), path lokal (/logo.png), atau hasil unggahan.",
);

export const labelTemplateSchema = z.object({
  name: required("Nama template"),
  title: required("Judul label"),
  header: text("Kop/header", 300),
  footer: text("Kaki label", 300),
  widthMm: z.coerce
    .number({ message: "Lebar label harus angka." })
    .min(30, "Lebar label minimal 30 mm.")
    .max(210, "Lebar label maksimal 210 mm."),
  heightMm: z.coerce
    .number({ message: "Tinggi label harus angka." })
    .min(20, "Tinggi label minimal 20 mm.")
    .max(300, "Tinggi label maksimal 300 mm."),
  accentColor: text("Warna aksen", 7).regex(
    /^#[0-9a-fA-F]{6}$/,
    "Warna aksen harus kode hex (mis. #1f3864).",
  ),
  imageUrl,
  fields: z
    .array(
      z.string().refine((k) => (LABEL_FIELD_KEYS as readonly string[]).includes(k), "Field label tidak dikenal."),
    )
    .min(1, "Pilih minimal satu field yang tampil pada label."),
  showBarcodeText: checkbox,
  active: checkbox,
  isDefault: checkbox,
});

export type LabelTemplateInput = z.infer<typeof labelTemplateSchema>;
