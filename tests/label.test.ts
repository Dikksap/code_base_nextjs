import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import {
  allocateLabels,
  formatFgBarcode,
  jakartaDateCode,
  labelFieldValues,
  normalizeCodeSegment,
  parseFgBarcode,
  parseFgCode,
  qrMatrix,
  seqRange,
  type FgLabelData,
} from "@/domain/label";
import { labelTemplateSchema } from "@/features/label/schema";

describe("format barcode batch-tanggal-kodeProduk-angka", () => {
  it("menyusun batch-tanggal-kodeProduk-angka, segmen dinormalisasi", () => {
    expect(
      formatFgBarcode({ batchId: "B-2612", dateCode: "20261224", productId: "prd-001", seq: 1 }),
    ).toBe("B2612-20261224-PRD001-001");
    expect(
      formatFgBarcode({ batchId: "BATCH-SIM", dateCode: "20261224", productId: "G00022", seq: 42 }),
    ).toBe("BATCHSIM-20261224-G00022-042");
    expect(normalizeCodeSegment(" b-26/12 ")).toBe("B2612");
  });

  it("angka minimal 3 digit dan tumbuh melewati 999", () => {
    const at = (seq: number) => formatFgBarcode({ batchId: "B1", dateCode: "20261224", productId: "G1", seq });
    expect(at(7)).toBe("B1-20261224-G1-007");
    expect(at(1000)).toBe("B1-20261224-G1-1000");
  });

  it("tanggal dari waktu Jakarta (YYYYMMDD)", () => {
    // 2026-12-24T17:30Z = 2026-12-25 00:30 WIB → sudah tanggal 25
    expect(jakartaDateCode(new Date("2026-12-24T17:30:00Z"))).toBe("20261225");
    expect(jakartaDateCode(new Date("2026-12-24T03:00:00Z"))).toBe("20261224");
  });

  it("mengurai barcode format baru (round-trip), huruf kecil diterima", () => {
    expect(parseFgBarcode("B2612-20261224-G00022-042")).toEqual({
      batch: "B2612", date: "20261224", productCode: "G00022", seq: 42,
    });
    expect(parseFgBarcode(" b2612-20261224-g00022-042\n")?.seq).toBe(42);
  });

  it("menolak tanggal tidak nyata, seq 0, dan bentuk lain", () => {
    expect(parseFgBarcode("B1-20260230-G1-001")).toBeNull();
    expect(parseFgBarcode("B1-20261301-G1-001")).toBeNull();
    expect(parseFgBarcode("B1-20261224-G1-000")).toBeNull();
    expect(parseFgBarcode("FG-000001")).toBeNull();
    expect(parseFgBarcode("B1-20261224-G1")).toBeNull();
  });

  it("rentang alokasi nomor urut berurutan", () => {
    expect(seqRange(41, 3)).toEqual([41, 42, 43]);
    expect(seqRange(1, 0)).toEqual([]);
  });
});

describe("barcode lama FG (kompatibilitas scan)", () => {
  it("mengambil kode FG dari teks scan polos, URL, dan teks bebas", () => {
    expect(parseFgCode("FG-000123")).toBe("FG-000123");
    expect(parseFgCode("  fg-000123\n")).toBe("FG-000123");
    expect(parseFgCode("https://mes.local/mes/scan-fg?code=FG-000777")).toBe("FG-000777");
    expect(parseFgCode("lot FG-000042 siap kirim")).toBe("FG-000042");
  });

  it("menolak teks tanpa pola FG", () => {
    expect(parseFgCode("PO-2612-004")).toBeNull();
    expect(parseFgCode("bukan barcode")).toBeNull();
    expect(parseFgCode("")).toBeNull();
  });
});

describe("matriks QR", () => {
  const decode = (value: string) => {
    const m = qrMatrix(value);
    const scale = 4, quiet = 4;
    const size = (m.length + quiet * 2) * scale;
    const px = new Uint8ClampedArray(size * size * 4).fill(255);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (m[Math.floor(y / scale) - quiet]?.[Math.floor(x / scale) - quiet]) {
          px.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
        }
      }
    }
    return jsQR(px, size, size)?.data;
  };

  it.each([
    "B2612-20261224-G00022-001",
    "BATCHSIM-20261224-G00022-1000",
    "FG-000001",
    "teks huruf kecil",
  ])("terbaca kembali oleh dekoder: %s", (value) => {
    expect(decode(value)).toBe(value);
  });

  it("nilai label standar muat di QR versi 2 (25 modul)", () => {
    expect(qrMatrix("B2612-20261224-G00022-001")).toHaveLength(25);
  });
});

describe("pembagian label per produk ke lot (terlama dulu)", () => {
  const lots = [
    { fgId: "FG-000002", atMs: 200, remaining: 5 },
    { fgId: "FG-000001", atMs: 100, remaining: 3 },
    { fgId: "FG-000003", atMs: 300, remaining: 0 },
  ];

  it("menghabiskan lot terlama sebelum lot berikutnya", () => {
    expect(allocateLabels(lots, 6)).toEqual([
      { fgId: "FG-000001", copies: 3 },
      { fgId: "FG-000002", copies: 3 },
    ]);
    expect(allocateLabels(lots, 2)).toEqual([{ fgId: "FG-000001", copies: 2 }]);
  });

  it("menolak jumlah di atas stok atau bukan bilangan bulat positif", () => {
    expect(allocateLabels(lots, 9)).toBeNull();
    expect(allocateLabels(lots, 0)).toBeNull();
    expect(allocateLabels(lots, 1.5)).toBeNull();
    expect(allocateLabels([], 1)).toBeNull();
  });
});

const fg: FgLabelData = {
  fgId: "FG-000001",
  label: "Helm RSV - STD - Hitam - M",
  productId: "G00022",
  productName: "Helm RSV",
  variant: "STD",
  color: "Hitam",
  size: "M",
  poId: "PO-2612-004",
  batchId: "B-2612",
  qtyFg: 25,
  dateText: "24 Des 2026, 10.00",
  dateCode: "20261224",
  refQcId: "QC-000009",
  note: "Otomatis dari QC 2 Pass",
};

describe("field label", () => {
  it("hanya menampilkan field terpilih, berurutan tetap, dan yang kosong disembunyikan", () => {
    const rows = labelFieldValues(fg, ["qty", "product", "size", "fgId"]);
    expect(rows.map((r) => r.key)).toEqual(["fgId", "product", "size", "qty"]);
    expect(rows.find((r) => r.key === "qty")?.value).toBe("25 pcs");

    const kosong = labelFieldValues({ ...fg, variant: "" }, ["variant", "color"]);
    expect(kosong.map((r) => r.key)).toEqual(["color"]);
  });

  it("field asing diabaikan", () => {
    expect(labelFieldValues(fg, ["tidakAda"])).toEqual([]);
  });
});

const templateBase = {
  name: "Standar 100×60",
  title: "LABEL PRODUK JADI",
  header: "RSV MANUFACTURE",
  footer: "Scan barcode untuk cek stok",
  widthMm: "100",
  heightMm: "60",
  accentColor: "#1f3864",
  imageUrl: "/logo.png",
  fields: ["product", "size", "qty"],
  showBarcodeText: "on",
  active: "on",
  isDefault: "on",
};

describe("validasi template label", () => {
  it("menerima template lengkap dan mengurai angka", () => {
    const t = labelTemplateSchema.parse(templateBase);
    expect(t.widthMm).toBe(100);
    expect(t.fields).toEqual(["product", "size", "qty"]);
  });

  it.each([
    ["ukuran terlalu kecil", { widthMm: "10" }],
    ["ukuran terlalu besar", { heightMm: "999" }],
    ["warna bukan hex", { accentColor: "biru" }],
    ["tanpa field", { fields: [] }],
    ["field asing", { fields: ["product", "ajaib"] }],
    ["gambar bukan URL/data-image", { imageUrl: "javascript:alert(1)" }],
  ])("menolak %s", (_nama, patch) => {
    expect(labelTemplateSchema.safeParse({ ...templateBase, ...patch }).success).toBe(false);
  });

  it("gambar data URL yang sah diterima, termasuk hasil unggahan", () => {
    const dataUrl = "data:image/png;base64,iVBORw0KGgo=";
    expect(labelTemplateSchema.safeParse({ ...templateBase, imageUrl: dataUrl }).success).toBe(true);
  });
});
