"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionForm } from "@/features/laporan/action-form";
import { Field, formCardClass, selectClass } from "@/features/mes/form-ui";
import { LABEL_FIELDS, LABEL_PAPER_PRESETS } from "@/domain/label";
import { deleteLabelTemplateAction, saveLabelTemplateAction } from "./actions";
import type { FgDetail } from "./label-data";
import { LabelSheet, type LabelDesign } from "./label-sheet";

export interface EditableTemplate extends LabelDesign {
  id: number;
  name: string;
  active: boolean;
  isDefault: boolean;
}

const MAX_IMAGE_BYTES = 512 * 1024;

export function TemplateEditor({
  current,
  sample,
}: {
  current: EditableTemplate | null;
  sample: FgDetail;
}) {
  const router = useRouter();
  const [pendingDelete, startDelete] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(current?.name ?? "");
  const [title, setTitle] = useState(current?.title ?? "LABEL PRODUK JADI");
  const [header, setHeader] = useState(current?.header ?? "RSV MANUFACTURE");
  const [footer, setFooter] = useState(current?.footer ?? "Scan barcode untuk memeriksa stok Finished Goods");
  const [widthMm, setWidthMm] = useState(current?.widthMm ?? 100);
  const [heightMm, setHeightMm] = useState(current?.heightMm ?? 75);
  const [accentColor, setAccentColor] = useState(current?.accentColor ?? "#1f3864");
  const [imageUrl, setImageUrl] = useState(current?.imageUrl ?? "/logo.png");
  const [fields, setFields] = useState<string[]>(
    current?.fields ?? ["product", "variant", "color", "size", "po", "batch", "date"],
  );
  const [showBarcodeText, setShowBarcodeText] = useState(current?.showBarcodeText ?? true);
  const [active, setActive] = useState(current?.active ?? true);
  const [isDefault, setIsDefault] = useState(current?.isDefault ?? false);

  const design: LabelDesign = {
    title: title || "LABEL",
    header,
    footer,
    widthMm: Number(widthMm) || 100,
    heightMm: Number(heightMm) || 75,
    accentColor: /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : "#1f3864",
    imageUrl,
    fields,
    showBarcodeText,
  };

  function toggleField(key: string, checked: boolean) {
    setFields((prev) => (checked ? [...prev, key] : prev.filter((f) => f !== key)));
  }

  function onFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("File harus berupa gambar.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error(`Gambar terlalu besar (${Math.round(file.size / 1024)} KB). Maksimal 512 KB.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageUrl(reader.result);
        toast.success("Gambar dimuat ke template.");
      }
    };
    reader.readAsDataURL(file);
  }

  function onDelete() {
    if (!current) return;
    if (!window.confirm(`Hapus template "${current.name}"? Catatan cetak lama tetap tersimpan.`)) return;
    startDelete(async () => {
      const res = await deleteLabelTemplateAction(current.id);
      if (res.ok) {
        toast.success(res.message ?? "Template dihapus.");
        router.push("/mes/label-fg/template");
        router.refresh();
      } else {
        toast.error(res.errors.join(" "));
      }
    });
  }

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_420px]">
      <ActionForm
        action={saveLabelTemplateAction}
        submit="Simpan template"
        className={`${formCardClass} max-w-none`}
      >
        <input type="hidden" name="id" value={current?.id ?? ""} />
        <input type="hidden" name="imageUrl" value={imageUrl} />

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nama template">
            <Input name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Standar 100 × 75 mm" required />
          </Field>
          <Field label="Preset ukuran kertas">
            <select
              className={selectClass}
              defaultValue=""
              onChange={(e) => {
                const p = LABEL_PAPER_PRESETS.find((x) => `${x.widthMm}x${x.heightMm}` === e.target.value);
                if (p) {
                  setWidthMm(p.widthMm);
                  setHeightMm(p.heightMm);
                }
              }}
            >
              <option value="">— Pilih preset…</option>
              {LABEL_PAPER_PRESETS.map((p) => (
                <option key={p.name} value={`${p.widthMm}x${p.heightMm}`}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Judul label">
            <Input name="title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </Field>
          <Field label="Kop/header (kecil di atas judul)">
            <Input name="header" value={header} onChange={(e) => setHeader(e.target.value)} />
          </Field>
          <Field label="Lebar label (mm)">
            <Input type="number" name="widthMm" min={30} max={210} step={1} value={widthMm} onChange={(e) => setWidthMm(Number(e.target.value))} required />
          </Field>
          <Field label="Tinggi label (mm)">
            <Input type="number" name="heightMm" min={20} max={300} step={1} value={heightMm} onChange={(e) => setHeightMm(Number(e.target.value))} required />
          </Field>
          <Field label="Warna aksen">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={design.accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="h-10 w-12 shrink-0 cursor-pointer rounded-md border bg-card"
                aria-label="Pilih warna aksen"
              />
              <Input name="accentColor" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} required className="font-mono" />
            </div>
          </Field>
          <Field label="Kaki label (footer)">
            <Input name="footer" value={footer} onChange={(e) => setFooter(e.target.value)} />
          </Field>
        </div>

        <fieldset className="space-y-2 border-t pt-4">
          <legend className="text-sm font-medium">Gambar / logo pada label</legend>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="URL gambar" hint="http(s)://…, /logo.png, atau unggah file. Kosongkan untuk tanpa gambar.">
              <Input
                value={imageUrl.startsWith("data:") ? "" : imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="/logo.png atau https://…"
                className="font-mono md:w-80"
              />
            </Field>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
              <ImagePlus /> Unggah gambar (maks. 512 KB)
            </Button>
            {imageUrl ? (
              <Button type="button" variant="ghost" onClick={() => setImageUrl("")}>
                <Trash2 /> Hapus gambar
              </Button>
            ) : null}
          </div>
          {imageUrl.startsWith("data:") ? (
            <p className="text-xs text-muted-foreground">Gambar hasil unggahan tersimpan di dalam template.</p>
          ) : null}
        </fieldset>

        <fieldset className="space-y-2 border-t pt-4">
          <legend className="text-sm font-medium">Field yang tampil pada label</legend>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
            {LABEL_FIELDS.map((f) => (
              <label key={f.key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="fields"
                  value={f.key}
                  checked={fields.includes(f.key)}
                  onChange={(e) => toggleField(f.key, e.target.checked)}
                />
                {f.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="space-y-1.5 border-t pt-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="showBarcodeText" checked={showBarcodeText} onChange={(e) => setShowBarcodeText(e.target.checked)} />
            Tampilkan teks kode di bawah QR
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Aktif (bisa dipilih saat mencetak label)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isDefault" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
            Jadikan template default
          </label>
        </div>

        {current ? (
          <div className="border-t pt-3">
            <Button type="button" variant="destructive" onClick={onDelete} disabled={pendingDelete || current.isDefault}>
              <Trash2 /> {pendingDelete ? "Menghapus…" : "Hapus template ini"}
            </Button>
            {current.isDefault ? (
              <p className="mt-1 text-xs text-muted-foreground">Template default tidak bisa dihapus. Jadikan template lain default dulu.</p>
            ) : null}
          </div>
        ) : null}
      </ActionForm>

      <aside className={`${formCardClass} sticky top-4 space-y-3`}>
        <div>
          <h2 className="text-base font-semibold tracking-tight">Pratinjau langsung</h2>
          <p className="text-sm text-muted-foreground">
            Contoh memakai lot pertama: <span className="font-mono">{sample.fgId}</span>. Ukuran sesuai kertas.
          </p>
        </div>
        <div className="overflow-x-auto rounded-lg bg-muted/40 p-3">
          <LabelSheet design={design} data={sample} />
        </div>
        <p className="text-xs text-muted-foreground">
          QR berisi batch-tanggal-kodeProduk-angka urut (mis. B2612-20261224-G00022-001).
          Desain berubah langsung mengikuti isian, warna, gambar, dan field terpilih.
        </p>
      </aside>
    </div>
  );
}
