/**
 * Pemetaan workbook Google Sheets (.xlsx) ke baris database. Murni (tanpa file/Prisma) agar bisa diuji.
 * Sheet tabel dibaca per nama kolom; sheet berbentuk formulir dibaca per sel.
 */
export type Cell = string | number | boolean | Date | null;
export type Workbook = Record<string, Cell[][]>;

const DAY_MS = 86_400_000;
const WIB_MS = 7 * 3_600_000;
const BULAN = ["jan", "feb", "mar", "apr", "mei", "jun", "jul", "agu", "sep", "okt", "nov", "des"];

const text = (v: Cell | undefined) => (v == null ? "" : v instanceof Date ? v.toISOString() : String(v).trim());

/** Nilai tanggal/waktu sheet sebagai "jam dinding" dalam milidetik UTC; null bila tidak terbaca. */
export function wallMs(v: Cell | undefined): number | null {
  if (v instanceof Date) return v.getTime();
  if (typeof v === "number") return Date.UTC(1899, 11, 30) + Math.round(v * DAY_MS);
  const m = /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/.exec(text(v));
  if (m) {
    const month = BULAN.indexOf(m[2]!.toLowerCase());
    return month < 0 ? null : Date.UTC(Number(m[3]), month, Number(m[1]));
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(v));
  return iso ? Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) : null;
}
/** Cap waktu sheet (WIB) menjadi UTC. */
const instant = (ms: number) => new Date(ms - WIB_MS);
/** Tanggal saja, untuk kolom DATE. */
const dateOnly = (ms: number) => new Date(Math.floor(ms / DAY_MS) * DAY_MS);
const clock = (v: Cell | undefined): string => {
  const ms = wallMs(v);
  if (ms == null) return text(v);
  const min = Math.round((((ms % DAY_MS) + DAY_MS) % DAY_MS) / 60_000);
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
};

export const DIVISION_BY_NAME: Record<string, string> = {
  "Buffing": "BUFFING", "Basecoat": "BASECOAT", "Decal - varian Motif": "DECAL_MOTIF", "Decal - varian Solid": "DECAL_SOLID",
  "Topcoat": "TOPCOAT", "QC 1": "QC1", "Assembly": "ASSEMBLY", "QC 2": "QC2",
};
const DAY_TYPE: Record<string, "HARI_PENUH" | "SABTU" | "LAINNYA"> = { "Hari penuh": "HARI_PENUH", "Sabtu": "SABTU", "Lainnya": "LAINNYA" };
const PO_STATUS: Record<string, "Draft" | "Released" | "InProgress" | "Completed" | "Cancelled"> = {
  "Draft": "Draft", "Released": "Released", "In Progress": "InProgress", "Completed": "Completed", "Cancelled": "Cancelled",
};

export function buildPlan(wb: Workbook) {
  const errors: string[] = [];
  const warnings: string[] = [];

  const sheet = (name: string) => {
    const rows = wb[name];
    if (!rows) errors.push(`Sheet ${name} tidak ada di workbook.`);
    return rows ?? [];
  };
  /** Baris tabel ber-header; baris tanpa kolom pertama (hanya rumus) dilewati. */
  const table = <T>(name: string, map: (get: (h: string) => Cell, where: string) => T): T[] => {
    const rows = sheet(name);
    const header = (rows[0] ?? []).map(text);
    return rows.slice(1).flatMap((r, i) => {
      if (!text(r[0])) return [];
      const where = `${name} baris ${i + 2}`;
      return [map((h) => {
        const c = header.indexOf(h);
        if (c < 0) errors.push(`${name}: kolom ${h} tidak ada.`);
        return r[c] ?? null;
      }, where)];
    });
  };

  const num = (v: Cell, where: string, opts: { int?: boolean } = {}) => {
    const n = v === null || text(v) === "" ? 0 : Number(v);
    if (!Number.isFinite(n) || n < 0 || (opts.int && !Number.isInteger(n))) errors.push(`${where}: angka tidak valid "${text(v)}".`);
    return n;
  };
  const optNum = (v: Cell | undefined, where: string) => (v == null || text(v) === "" ? null : num(v, where));
  const when = (v: Cell | undefined, where: string) => {
    const ms = wallMs(v);
    if (ms == null) errors.push(`${where}: tanggal tidak terbaca "${text(v)}".`);
    return ms ?? 0;
  };
  const enumOf = <T extends string>(v: Cell, allowed: readonly T[], where: string): T => {
    const s = text(v) as T;
    if (!allowed.includes(s)) errors.push(`${where}: nilai "${s}" tidak dikenal (${allowed.join(", ")}).`);
    return s;
  };
  const status = (g: (h: string) => Cell, w: string) => enumOf(g("Status_Data"), ["AKTIF", "VOID"] as const, w);
  const base = (g: (h: string) => Cell, w: string) => ({
    at: instant(when(g("Timestamp"), w)), poId: text(g("PO_ID")), batchId: text(g("Batch_ID")), productId: text(g("Product_ID")),
  });
  const noRepair = (g: (h: string) => Cell, w: string) => {
    if (Number(g("Qty_Repair")) > 0) warnings.push(`${w}: Qty_Repair ${text(g("Qty_Repair"))} diabaikan (alur Repair sudah dihapus).`);
  };
  const qcStage = (v: Cell, w: string) => (enumOf(v, ["QC 1", "QC 2"] as const, w) === "QC 2" ? ("QC2" as const) : ("QC1" as const));

  const pos = table("PRODUCTION_ORDER", (g, w) => {
    const id = text(g("PO_ID"));
    const status_ = PO_STATUS[text(g("Status_PO"))];
    if (!status_) errors.push(`${w}: Status_PO "${text(g("Status_PO"))}" tidak dikenal.`);
    const priority = text(g("Prioritas (opsional)"));
    const fallback = /(\d+)$/.exec(id)?.[1];
    const deadline = text(g("Deadline"));
    return {
      id, productId: text(g("Product_ID")), batchId: text(g("Batch_ID")), target: num(g("Target_Produksi"), w, { int: true }),
      status: status_ ?? "Draft", createdAt: instant(when(g("Tanggal_PO"), w)),
      deadline: deadline ? dateOnly(when(g("Deadline"), w)) : null,
      priority: priority ? num(priority, w, { int: true }) : fallback ? Number(fallback) : null,
    };
  });

  const productions = table("TRANSAKSI_PRODUKSI", (g, w) => {
    noRepair(g, w);
    return {
      id: text(g("Transaction_ID")), ...base(g, w), processId: text(g("Process_ID")), operatorId: text(g("Operator_ID")),
      qtyInput: num(g("Qty_Input"), w, { int: true }), qtyOk: num(g("Qty_OK"), w, { int: true }),
      qtyRework: num(g("Qty_Rework"), w, { int: true }), qtyScrap: num(g("Qty_Reject"), w, { int: true }),
      note: text(g("Keterangan")), status: status(g, w),
    };
  });
  const movements = table("TRANSAKSI_PERPINDAHAN", (g, w) => ({
    id: text(g("Movement_ID")), ...base(g, w), fromProcess: text(g("From_Process")), toProcess: text(g("To_Process")),
    type: enumOf(g("Movement_Type"), ["NORMAL", "REWORK", "RETURN"] as const, w), qty: num(g("Qty"), w, { int: true }),
    refId: text(g("Reference_Transaction_ID")), operatorId: text(g("Operator_ID")), note: text(g("Keterangan")), status: status(g, w),
  }));
  const qcs = table("TRANSAKSI_QC", (g, w) => {
    noRepair(g, w);
    return {
      id: text(g("QC_ID")), ...base(g, w), stage: qcStage(g("QC_Stage"), w), refId: text(g("Reference_Transaction_ID")),
      qtyCheck: num(g("Qty_Check"), w, { int: true }), qtyPass: num(g("Qty_Pass"), w, { int: true }),
      qtyRework: num(g("Qty_Rework"), w, { int: true }), qtyScrap: num(g("Qty_Reject"), w, { int: true }),
      operatorId: text(g("Operator_ID")), note: text(g("Keterangan")), status: status(g, w),
    };
  });
  const finishedGoods = table("FINISHED_GOODS", (g, w) => ({
    id: text(g("FG_ID")), ...base(g, w), qtyFg: num(g("Qty_FG"), w, { int: true }), refQcId: text(g("Reference_QC_ID")),
    label: text(g("Produk")), note: text(g("Keterangan")), status: status(g, w),
  }));
  const shipments = table("PENGIRIMAN", (g, w) => ({
    id: text(g("Shipment_ID")), at: instant(when(g("Timestamp"), w)), fgId: text(g("FG_ID")), poId: text(g("PO_ID")),
    productId: text(g("Product_ID")), qty: num(g("Qty_Kirim"), w, { int: true }), destination: text(g("Tujuan")),
    docRef: text(g("Dokumen_Ref")), note: text(g("Keterangan")), status: status(g, w),
  }));
  const reworkScrap = table("LOG_REWORK_SCRAP", (g, w) => ({
    id: text(g("RS_ID")), ...base(g, w), kind: enumOf(g("Jenis"), ["Rework", "Scrap"] as const, w), stage: text(g("Tahap")),
    label: text(g("Produk")), refId: text(g("Referensi_ID")), qty: num(g("Qty"), w, { int: true }), reason: text(g("Alasan")),
    handling: text(g("Cara_Penanganan")), note: text(g("Catatan")), operatorId: text(g("Operator_ID")), status: status(g, w),
  }));
  const handling = table("RIWAYAT_PENANGANAN", (g, w) => ({
    id: text(g("Riwayat_ID")), at: instant(when(g("Timestamp"), w)), rsId: text(g("RS_ID")),
    qtyDone: num(g("Qty_Selesai"), w, { int: true }), result: text(g("Hasil_Penanganan")), note: text(g("Catatan")),
    operatorId: text(g("Operator_ID")), refMovementId: text(g("Ref_Movement_ID")), status: status(g, w),
  }));
  const pool = table("STOK_BERSAMA", (g, w) => ({
    id: text(g("Stok_ID")), at: instant(when(g("Timestamp"), w)),
    stage: enumOf(g("Tahap"), ["Buffing", "Basecoat", "Decal", "Topcoat"] as const, w), key: text(g("Kunci")),
    baseCoat: text(g("Cat_Dasar")), qtyInput: num(g("Qty_Input"), w, { int: true }), qtyOk: num(g("Qty_OK"), w, { int: true }),
    qtyScrap: num(g("Qty_Reject"), w, { int: true }), operatorId: text(g("Operator_ID")), note: text(g("Keterangan")), status: status(g, w),
  }));
  const downtime = table("DOWNTIME", (g, w) => ({
    code: text(g("Downtime_ID")), at: instant(dateOnly(when(g("Tanggal"), w)).getTime()), processId: text(g("Process_ID")),
    machine: text(g("Nama_Mesin")), startTime: clock(g("Jam_Mulai")), endTime: clock(g("Jam_Selesai")),
    minutes: num(g("Durasi_Menit"), w, { int: true }), cause: text(g("Penyebab")), note: text(g("Keterangan")),
  }));

  /* ---------- Sheet berbentuk formulir ---------- */
  const cellOf = (name: string) => {
    const rows = sheet(name);
    return (ref: string): Cell => {
      const m = /^([A-Z])(\d+)$/.exec(ref)!;
      return rows[Number(m[2]) - 1]?.[m[1]!.charCodeAt(0) - 65] ?? null;
    };
  };

  const pj = cellOf("PENGATURAN_JADWAL");
  const fk = cellOf("FORM_KAPASITAS");
  const pick = (ref: string, fallback: Cell) => (text(fk(ref)) === "" ? fallback : fk(ref));
  const setting = {
    startDate: dateOnly(when(pj("B5"), "PENGATURAN_JADWAL!B5")),
    bufferWorkdays: num(pj("B19"), "PENGATURAN_JADWAL!B19"),
    handoffWorkdays: num(pj("B20"), "PENGATURAN_JADWAL!B20"),
    dryAfterBasecoat: num(pj("B14"), "PENGATURAN_JADWAL!B14"),
    dryAfterTopcoat: num(pj("B15"), "PENGATURAN_JADWAL!B15"),
    colorChangeMinutes: num(pick("E6", pj("B16")), "FORM_KAPASITAS!E6"),
    workHoursPerDay: num(pick("E5", pj("B17")), "FORM_KAPASITAS!E5"),
    overallYield: num(pick("E7", pj("B18")), "FORM_KAPASITAS!E7"),
  };

  const holidays: { date: Date; name: string }[] = [];
  for (let row = 5; text(pj(`E${row}`)) !== ""; row++) {
    const date = dateOnly(when(pj(`E${row}`), `PENGATURAN_JADWAL!E${row}`));
    if (holidays.some((h) => h.date.getTime() === date.getTime())) errors.push(`PENGATURAN_JADWAL!E${row}: tanggal libur ganda.`);
    else holidays.push({ date, name: "" });
  }

  const divisions = [];
  for (let row = 11; row <= 18; row++) {
    const name = text(fk(`A${row}`));
    const key = DIVISION_BY_NAME[name];
    if (!key) { errors.push(`FORM_KAPASITAS!A${row}: divisi "${name}" tidak dikenal.`); continue; }
    const at = (c: string) => optNum(fk(`${c}${row}`), `FORM_KAPASITAS!${c}${row}`);
    divisions.push({
      key, legacyCapacity: at("K") ?? 0, workers: at("B"), minutesPerUnit: at("C"), lossMinutesPerDay: at("D"),
      rejectPct: at("E"), waitHours: at("F"), knownCapacity: at("G"), note: "",
    });
  }
  const capacityForm = {
    useForm: text(fk("C4")).toLowerCase() === "ya",
    effectiveHours: optNum(fk("C5"), "FORM_KAPASITAS!C5"),
    changeoverMinutes: optNum(fk("C6"), "FORM_KAPASITAS!C6"),
  };

  const dh = sheet("DATA_HARIAN");
  const daily = dh.slice(15).flatMap((r, i) => {
    if (!text(r[0]) || !text(r[1])) return [];
    const where = `DATA_HARIAN baris ${i + 16}`;
    const division = DIVISION_BY_NAME[text(r[1])];
    if (!division) { warnings.push(`${where}: divisi "${text(r[1])}" tidak dikenal, dilewati.`); return []; }
    const dayType = DAY_TYPE[text(r[2])];
    if (!dayType) errors.push(`${where}: jenis hari "${text(r[2])}" tidak dikenal.`);
    const processed = num(r[3] ?? null, where, { int: true });
    const ok = num(r[4] ?? null, where, { int: true });
    if (ok > processed) errors.push(`${where}: jumlah OK melebihi jumlah diproses.`);
    return [{ date: dateOnly(when(r[0], where)), division, dayType: dayType ?? "LAINNYA", processed, ok, note: text(r[7]) }];
  });
  const seenDaily = new Set<string>();
  for (const d of daily) {
    const key = `${d.date.toISOString()}|${d.division}`;
    if (seenDaily.has(key)) errors.push(`DATA_HARIAN: baris ganda untuk ${d.division} tanggal ${d.date.toISOString().slice(0, 10)}.`);
    seenDaily.add(key);
  }

  // Log audit boleh tidak ada (bukan data transaksi).
  const audit = wb["LOG_AUDIT"]
    ? table("LOG_AUDIT", (g, w) => ({
        at: instant(when(g("Timestamp"), w)), actor: text(g("User")), action: text(g("Aksi")),
        record: text(g("Record_ID")), reason: text(g("Alasan")), detail: text(g("Detail")),
      }))
    : [];

  const analysis = sheet("ANALISIS_SELISIH");
  const title = analysis.findIndex((r) => text(r[0]).startsWith("D. CATATAN ALASAN"));
  const notes = title < 0 ? [] : analysis.slice(title + 2).flatMap((r, i) => {
    if (!text(r[0]) || !text(r[2])) return [];
    return [{ date: dateOnly(when(r[0], `ANALISIS_SELISIH baris ${title + 3 + i}`)), stage: text(r[1]), reason: text(r[2]) }];
  });

  return {
    errors: [...new Set(errors)], warnings,
    data: { pos, productions, movements, qcs, finishedGoods, shipments, reworkScrap, handling, pool, downtime, setting, divisions, capacityForm, holidays, daily, notes, audit },
  };
}

export type ImportData = ReturnType<typeof buildPlan>["data"];
