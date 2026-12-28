import { formatFgBarcode, labelFieldValues } from "@/domain/label";
import { QrSvg } from "./qr";
import type { FgLabelData } from "@/domain/label";

/** Konfigurasi desain satu template label (subset kolom LabelTemplate). */
export interface LabelDesign {
  title: string;
  header: string;
  footer: string;
  widthMm: number;
  heightMm: number;
  accentColor: string;
  imageUrl: string;
  fields: string[];
  showBarcodeText: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Satu label produk jadi sesuai desain template. Selalu hitam di atas
 * putih (kecuali band aksen) dan berukuran persis kertasnya, agar hasil
 * cetak konsisten di layar dan di printer label.
 */
export function LabelSheet({
  design,
  data,
}: {
  design: LabelDesign;
  data: FgLabelData;
}) {
  const rows = labelFieldValues(data, design.fields);
  const productRow = rows.find((r) => r.key === "product");
  const rest = rows.filter((r) => r.key !== "product");
  const portrait = design.heightMm > design.widthMm;
  const titleMm = clamp(design.heightMm * 0.075, 3, 6);
  const productMm = clamp(Math.min(design.heightMm * 0.08, design.widthMm * 0.06), 3.5, 8);
  const fieldMm = clamp(design.heightMm * 0.045, 2.2, 4.2);
  const qrMm = portrait
    ? clamp(design.widthMm * 0.55, 18, 60)
    : clamp(Math.min(design.heightMm * 0.5, design.widthMm * 0.34), 14, 45);
  const value =
    data.barcode ??
    formatFgBarcode({
      batchId: data.batchId,
      dateCode: data.dateCode,
      productId: data.productId,
      seq: data.nextSeq ?? 1,
    });

  return (
    <article
      className="flex flex-col overflow-hidden bg-white text-black shadow-sm ring-1 ring-black/20"
      style={{
        width: `${design.widthMm}mm`,
        height: `${design.heightMm}mm`,
        padding: `${clamp(design.heightMm * 0.045, 1.5, 4)}mm`,
        fontFamily: "Arial, Helvetica, sans-serif",
      }}
    >
      {/* Kop: gambar logo + judul */}
      <header className="flex items-center gap-[3mm]">
        {design.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- gambar template bisa URL/data URL/path lokal
          <img
            src={design.imageUrl}
            alt=""
            style={{
              height: `${clamp(design.heightMm * 0.16, 5, 14)}mm`,
              width: "auto",
              maxWidth: "35%",
              objectFit: "contain",
            }}
          />
        ) : null}
        <div className="min-w-0 flex-1">
          {design.header ? (
            <p
              className="truncate font-bold uppercase"
              style={{ fontSize: `${fieldMm * 0.9}mm`, color: design.accentColor, letterSpacing: "0.08em" }}
            >
              {design.header}
            </p>
          ) : null}
          <p
            className="truncate font-black uppercase leading-tight"
            style={{ fontSize: `${titleMm}mm`, color: design.accentColor }}
          >
            {design.title}
          </p>
        </div>
      </header>

      <div style={{ height: `${clamp(design.heightMm * 0.018, 0.6, 1.2)}mm`, background: design.accentColor, margin: "1.5mm 0" }} />

      {/* Isi: produk dan field di samping (lanskap) atau di atas (potret) QR */}
      <div className={`flex min-h-0 flex-1 gap-[2mm] ${portrait ? "flex-col" : ""}`}>
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
          {productRow ? (
            <p className="line-clamp-2 break-words font-black leading-tight" style={{ fontSize: `${productMm}mm` }}>
              {productRow.value}
            </p>
          ) : null}
          <dl className="mt-[1.5mm]" style={{ fontSize: `${fieldMm}mm`, lineHeight: 1.4 }}>
            {rest.map((r) => (
              <div key={r.key} className="flex min-w-0 gap-[1.5mm]">
                <dt className="shrink-0 uppercase text-black/55">{r.label}</dt>
                <dd className="min-w-0 break-words font-bold">{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex shrink-0 flex-col items-center justify-center">
          <QrSvg value={value} sizeMm={qrMm} />
          {design.showBarcodeText ? (
            <p
              className="break-all text-center font-mono font-bold"
              style={{ width: `${qrMm}mm`, fontSize: `${qrMm / 16}mm`, lineHeight: 1.2 }}
            >
              {/* dua baris: batch-tanggal / kodeProduk-angka */}
              {value.split(/(?<=-\d{8}-)/).map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </p>
          ) : null}
        </div>
      </div>
      {design.footer ? (
        <p
          className="truncate text-center text-black/60"
          style={{ fontSize: `${fieldMm * 0.85}mm`, marginTop: "1mm" }}
        >
          {design.footer}
        </p>
      ) : null}
    </article>
  );
}
