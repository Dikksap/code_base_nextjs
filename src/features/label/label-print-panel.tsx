"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Layers, Loader2, Printer, Search } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorList, Field, formCardClass, selectClass } from "@/features/mes/form-ui";
import { num } from "@/features/laporan/format";
import { recordLabelPrintsAction, type LabelPrintItem } from "./actions";
import type { FgDetail } from "./label-data";
import { LabelSheet, type LabelDesign } from "./label-sheet";

export interface PrintableTemplate extends LabelDesign {
  id: number;
  name: string;
  isDefault: boolean;
}

type CopiesMode = "perUnit" | "one" | "custom";

export interface PrintHistory {
  id: number;
  atText: string;
  fgId: string;
  templateName: string;
  copies: number;
  printedBy: string;
  barcodes: string[];
}

interface Sheet {
  lot: FgDetail;
  barcode: string;
}

/** Stok satu produk: lot aktif yang masih bersisa, terlama dulu. */
interface ProductStock {
  productId: string;
  lots: FgDetail[];
  stock: number;
}

const productName = (l: FgDetail) =>
  [l.productName, l.variant, l.color, l.size].filter(Boolean).join(" — ");

export function LabelPrintPanel({
  templates,
  lots,
  history,
  initialProduct,
}: {
  templates: PrintableTemplate[];
  lots: FgDetail[];
  history: PrintHistory[];
  initialProduct?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const [templateId, setTemplateId] = useState(
    templates.find((t) => t.isDefault)?.id ?? templates[0]?.id ?? 0,
  );
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<CopiesMode>("perUnit");
  const [custom, setCustom] = useState(1);

  const template = templates.find((t) => t.id === templateId) ?? templates[0];

  const products = useMemo(() => {
    const map = new Map<string, ProductStock>();
    for (const lot of [...lots].sort((a, b) => a.atMs - b.atMs)) {
      if (!lot.active || lot.remaining <= 0) continue;
      const p = map.get(lot.productId) ?? { productId: lot.productId, lots: [], stock: 0 };
      p.lots.push(lot);
      p.stock += lot.remaining;
      map.set(lot.productId, p);
    }
    return [...map.values()];
  }, [lots]);

  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(products.some((p) => p.productId === initialProduct) ? [initialProduct!] : []),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.productId} ${productName(p.lots[0])}`.toLowerCase().includes(q),
    );
  }, [products, query]);

  const copiesFor = (p: ProductStock) =>
    mode === "perUnit" ? p.stock : mode === "one" ? 1 : Math.max(1, Math.trunc(custom) || 1);

  const chosen = products.filter((p) => selected.has(p.productId));
  const items: LabelPrintItem[] = chosen.map((p) => ({ productId: p.productId, copies: copiesFor(p) }));
  const total = items.reduce((s, i) => s + i.copies, 0);

  // Area cetak hanya berisi label bernomor resmi (sudah tercatat di server),
  // sehingga Ctrl+P tidak bisa mencetak nomor sementara.
  const [job, setJob] = useState<{ sig: string; template: PrintableTemplate; sheets: Sheet[] } | null>(null);
  const sig = `${templateId}|${JSON.stringify(items)}`;
  const issuedSame = job?.sig === sig;

  useEffect(() => {
    if (!job) return;
    // beri waktu area cetak (termasuk gambar logo) selesai dirender
    const t = setTimeout(() => window.print(), 150);
    return () => clearTimeout(t);
  }, [job]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function print() {
    setErrors([]);
    if (!template) return;
    if (job && issuedSame) {
      setJob({ ...job }); // cetak ulang terbitan yang sama — nomor tidak berubah
      return;
    }
    startTransition(async () => {
      const res = await recordLabelPrintsAction(template.id, items);
      if (!res.ok || !res.allocations) {
        setErrors(res.errors.length ? res.errors : ["Gagal menerbitkan nomor barcode."]);
        return;
      }
      const sheets = res.allocations.flatMap((a) => {
        const lot = lots.find((l) => l.fgId === a.fgId);
        return lot ? a.barcodes.map((barcode) => ({ lot, barcode })) : [];
      });
      const expected = res.allocations.reduce((s, a) => s + a.barcodes.length, 0);
      if (sheets.length !== expected) {
        setErrors(["Stok berubah saat mencetak. Muat ulang halaman, lalu cetak ulang dari riwayat."]);
        return;
      }
      setJob({ sig, template, sheets });
      toast.success(res.message ?? "Nomor barcode diterbitkan.");
    });
  }

  function reprint(row: PrintHistory) {
    const lot = lots.find((l) => l.fgId === row.fgId);
    if (!template || !lot) return;
    setJob({ sig: `riwayat-${row.id}`, template, sheets: row.barcodes.map((barcode) => ({ lot, barcode })) });
  }

  if (!template) return null;
  const paper = job?.template ?? template;

  return (
    <div className="space-y-5">
      {/* Ukuran kertas mengikuti template yang dicetak */}
      <style>{`@media print { @page { size: ${paper.widthMm}mm ${paper.heightMm}mm; margin: 0; } }`}</style>

      <section className={`${formCardClass} print:hidden`}>
        <ErrorList errors={errors} />
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Template label">
            <select
              className={selectClass}
              value={template.id}
              onChange={(e) => setTemplateId(Number(e.target.value))}
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.widthMm} × {t.heightMm} mm){t.isDefault ? " · default" : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Jumlah label per produk">
            <select className={selectClass} value={mode} onChange={(e) => setMode(e.target.value as CopiesMode)}>
              <option value="perUnit">Sebanyak stok tersedia (satu label per unit)</option>
              <option value="one">1 label per produk</option>
              <option value="custom">Jumlah bebas…</option>
            </select>
          </Field>
          {mode === "custom" ? (
            <Field label="Jumlah bebas (maks. sebanyak stok)">
              <Input
                type="number"
                min={1}
                step={1}
                value={custom}
                onChange={(e) => setCustom(Number(e.target.value))}
              />
            </Field>
          ) : (
            <Field label="Total akan dicetak">
              <p className="flex h-10 items-center text-lg font-bold">
                {num(total)} label
                {chosen.length ? <span className="ml-2 text-sm font-normal text-muted-foreground">dari {chosen.length} produk</span> : null}
              </p>
            </Field>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <Button type="button" onClick={print} disabled={pending || !chosen.length}>
            {pending ? <Loader2 className="animate-spin" /> : <Printer />}
            {pending
              ? "Menerbitkan nomor barcode…"
              : issuedSame
                ? `Cetak ulang ${num(total)} label (nomor sama)`
                : `Terbitkan barcode & cetak ${total ? `${num(total)} ` : ""}label`}
          </Button>
          <span className="text-sm text-muted-foreground">
            Isi QR batch-tanggal-kodeProduk-angka. Label dibagi otomatis ke lot terlama yang masih ada stoknya.
          </span>
          <span className="ml-auto flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setSelected(new Set(filtered.map((p) => p.productId)))}>
              Pilih semua hasil filter
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setSelected(new Set())}>
              Bersihkan
            </Button>
          </span>
        </div>
      </section>

      <section className={`${formCardClass} space-y-3 print:hidden`}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-semibold tracking-tight">Pilih produk</h2>
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari produk atau kode…"
              className="pl-8"
            />
          </div>
        </div>
        {filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">Tidak ada produk dengan stok FG yang cocok. Stok bertambah dari QC 2 Pass.</p>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {filtered.map((p) => (
              <li key={p.productId}>
                <label className="flex cursor-pointer items-center gap-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.has(p.productId)}
                    onChange={() => toggle(p.productId)}
                    className="size-4 shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="font-mono font-semibold">{p.productId}</span>
                    <span className="ml-2">{productName(p.lots[0])}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-muted-foreground">
                    Stok {num(p.stock)} dari {p.lots.length} lot
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Pratinjau layar: 1 label per produk terpilih */}
      <section className="space-y-3 print:hidden">
        <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight">
          <Layers className="size-4" /> Pratinjau ({template.name})
        </h2>
        {chosen.length === 0 ? (
          <p className="text-sm text-muted-foreground">Pilih minimal satu produk untuk melihat pratinjau dan mencetak.</p>
        ) : (
          <div className="flex flex-wrap gap-4">
            {chosen.map((p) => (
              <div key={p.productId} className="space-y-1">
                <LabelSheet design={template} data={p.lots[0]} />
                <p className="text-xs text-muted-foreground">
                  {p.productId} × {num(copiesFor(p))} · nomor pada pratinjau masih sementara
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3 print:hidden">
        <h2 className="text-base font-semibold tracking-tight">Pencetakan terakhir</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada label yang dicetak.</p>
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-muted-foreground">
                <tr>
                  {["Waktu", "Lot FG", "Nomor", "Template", "Salinan", "Dicetak oleh", ""].map((h) => (
                    <th key={h} className="px-3 py-2 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b last:border-0">
                    <td className="px-3 py-2">{h.atText}</td>
                    <td className="px-3 py-2 font-mono font-medium">{h.fgId}</td>
                    <td className="px-3 py-2 font-mono text-xs">
                      {h.barcodes.length > 1
                        ? `${h.barcodes[0]} s.d. ${h.barcodes.at(-1)!.split("-").at(-1)}`
                        : (h.barcodes[0] ?? "—")}
                    </td>
                    <td className="px-3 py-2">{h.templateName}</td>
                    <td className="px-3 py-2">{h.copies}</td>
                    <td className="px-3 py-2">{h.printedBy}</td>
                    <td className="px-3 py-2 text-right">
                      {h.barcodes.length && lots.some((l) => l.fgId === h.fgId && l.active) ? (
                        <Button type="button" variant="outline" size="sm" onClick={() => reprint(h)}>
                          <Printer /> Cetak ulang
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      {/* Area cetak: satu label per halaman kertas label */}
      <div className="hidden print:block">
        {job?.sheets.map((s) => (
          <div key={s.barcode} className="break-after-page last:break-after-auto">
            <LabelSheet design={job.template} data={{ ...s.lot, barcode: s.barcode }} />
          </div>
        ))}
      </div>
    </div>
  );
}
