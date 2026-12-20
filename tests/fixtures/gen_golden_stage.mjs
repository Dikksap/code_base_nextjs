/**
 * Menjalankan `submitStage` ASLI dari sheet/code.gs di Node (spreadsheet tiruan di memori)
 * dan merekam hasilnya sebagai acuan paritas untuk src/domain/stage.ts.
 *
 *   TZ=Asia/Jakarta node tests/fixtures/gen_golden_stage.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const code = fs.readFileSync(path.join(__dirname, "../../sheet/code.gs"), "utf8");
const START = "2026-12-21T08:00:00";
let tick = 0;

/* ---------- Spreadsheet tiruan ---------- */

const sheets = new Map();
function makeSheet(name, headers, rows = []) {
  const data = [headers, ...rows.map((r) => headers.map((h) => (r[h] === undefined ? "" : r[h])))];
  const range = (row, col, nr = 1, nc = 1) => ({
    setValues(v) {
      for (let i = 0; i < nr; i++) {
        while (data.length < row + i) data.push(headers.map(() => ""));
        for (let j = 0; j < nc; j++) data[row - 1 + i][col - 1 + j] = v[i][j];
      }
      return this;
    },
    setValue(v) { return this.setValues([[v]]); },
    setNumberFormat() { return this; },
  });
  sheets.set(name, { getDataRange: () => ({ getValues: () => data.map((r) => r.slice()) }), getRange: range });
}

const context = vm.createContext({
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (n) => sheets.get(n) ?? null }) },
  LockService: { getDocumentLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Session: { getActiveUser: () => ({ getEmail: () => "golden" }) },
  Date,
  console,
});
vm.runInContext(code, context);
context.MES.now = () => new Date(new Date(START).getTime() + 1000 * tick++);

/* ---------- Master ---------- */

const F = "Helm Falcon";
const product = (id, variant, color, size) => ({ Product_ID: id, Nama_Produk: F, Varian: variant, Warna: color, Ukuran: size, Status_Aktif: "Aktif" });
const master = {
  products: [
    product("G001", "Motif", "BOB", "Semua ukuran"),
    product("G002", "Solid", "Hitam", "Semua ukuran"),
    product("G003", "Solid", "Pink", "Semua ukuran"),
    product("P001", "Motif", "BOB", "M"),
    product("P002", "Motif", "BOB", "L"),
    product("P003", "Solid", "Hitam", "M"),
  ],
  processes: [
    ["P01", "Buffing", "Produksi"], ["P02", "Basecoat", "Produksi"], ["P03", "Decal", "Produksi"], ["P04", "Topcoat", "Produksi"],
    ["P05", "QC 1", "QC"], ["P06", "Assembly", "Produksi"], ["P07", "QC 2", "QC"], ["P08", "Finished Goods", "Gudang"], ["P10", "Rework", "Rework"],
  ].map(([id, name, kind]) => ({ Process_ID: id, Nama_Proses: name, Jenis_Proses: kind, Status_Aktif: "Aktif" })),
  operators: ["P01", "P02", "P03", "P04", "P05", "P06", "P07"].map((p, i) => ({ Operator_ID: `OP-00${i + 1}`, Nama_Operator: `Operator ${p}`, Process_ID: p, Status_Aktif: "Aktif" })),
  pos: [
    { PO_ID: "PO-A", Batch_ID: "B-A", Product_ID: "G001", Target_Produksi: 60, Status_PO: "Released" },
    { PO_ID: "PO-B", Batch_ID: "B-B", Product_ID: "G001", Target_Produksi: 50, Status_PO: "Released" },
    { PO_ID: "PO-C", Batch_ID: "B-C", Product_ID: "G002", Target_Produksi: 30, Status_PO: "Released" },
    { PO_ID: "PO-D", Batch_ID: "B-D", Product_ID: "G003", Target_Produksi: 10, Status_PO: "Released" },
  ],
  colors: [
    { Nama_Produk: F, Varian: "Motif", Warna: "BOB", Cat_Dasar: "Black", Kelompok_Decal: "Decal BOB" },
    { Nama_Produk: F, Varian: "Solid", Warna: "Hitam", Cat_Dasar: "Black", Kelompok_Decal: "Decal Solid" },
  ],
  /** Peringkat jadwal: PO-B didahulukan agar pembagian terbukti mengikuti peringkat, bukan urutan PO. */
  rank: { "PO-B": 1, "PO-A": 2, "PO-C": 3, "PO-D": 4 },
};

const TX = ["Timestamp", "PO_ID", "Batch_ID", "Product_ID"];
const Q = ["Qty_Repair", "Qty_Rework", "Qty_Reject", "Operator_ID", "Keterangan", "Status_Data"];
makeSheet("MASTER_PRODUK", ["Product_ID", "Nama_Produk", "Varian", "Warna", "Ukuran", "Status_Aktif"], master.products);
makeSheet("MASTER_PROSES", ["Process_ID", "Nama_Proses", "Jenis_Proses", "Status_Aktif"], master.processes);
makeSheet("MASTER_OPERATOR", ["Operator_ID", "Nama_Operator", "Process_ID", "Status_Aktif"], master.operators);
makeSheet("PRODUCTION_ORDER", ["PO_ID", "Batch_ID", "Product_ID", "Target_Produksi", "Status_PO", "Keterangan"], master.pos);
makeSheet("MASTER_WARNA", ["Nama_Produk", "Varian", "Warna", "Cat_Dasar", "Kelompok_Decal"], master.colors);
makeSheet("TRANSAKSI_PRODUKSI", ["Transaction_ID", ...TX, "Process_ID", "Operator_ID", "Qty_Input", "Qty_OK", "Qty_Repair", "Qty_Rework", "Qty_Reject", "Keterangan", "Status_Data"]);
makeSheet("TRANSAKSI_PERPINDAHAN", ["Movement_ID", ...TX, "From_Process", "To_Process", "Movement_Type", "Qty", "Reference_Transaction_ID", "Operator_ID", "Keterangan", "Status_Data"]);
makeSheet("TRANSAKSI_QC", ["QC_ID", ...TX, "QC_Stage", "Reference_Transaction_ID", "Qty_Check", "Qty_Pass", ...Q]);
makeSheet("FINISHED_GOODS", ["FG_ID", ...TX, "Qty_FG", "Reference_QC_ID", "Produk", "Keterangan", "Status_Data"]);
makeSheet("PENGIRIMAN", ["Shipment_ID", "Status_Data"]);
makeSheet("STOK_BERSAMA", ["Stok_ID", "Timestamp", "Tahap", "Kunci", "Cat_Dasar", "Qty_Input", "Qty_OK", "Qty_Reject", "Operator_ID", "Keterangan", "Status_Data"]);
makeSheet("LOG_REWORK_SCRAP", ["RS_ID", "Timestamp", "Jenis", "Tahap", "PO_ID", "Batch_ID", "Product_ID", "Produk", "Referensi_ID", "Qty", "Alasan", "Cara_Penanganan", "Catatan", "Operator_ID", "Status_Data"]);
makeSheet("RIWAYAT_PENANGANAN", ["Riwayat_ID", "Status_Data"]);
makeSheet("LOG_AUDIT", ["Log_ID", "Timestamp", "User", "Aksi", "Sheet", "Record_ID", "Alasan", "Detail"]);
makeSheet("HITUNG_JADWAL", ["PO_ID", ..."abcdefghijkl".split(""), "Peringkat"], Object.entries(master.rank).map(([id, r]) => ({ PO_ID: id, Peringkat: r })));

/* ---------- Skenario ---------- */

const steps = [];
const rows = (n) => context.readTable_(n).rows;
const step = (kind, input) => {
  const fn = { stage: "submitStage", movement: "submitMovement", qc: "submitQC" }[kind];
  const res = context[fn]({ ...input });
  steps.push({ kind, input, ok: res.ok, message: res.message });
  return res;
};
const reasons = { AlasanRework: "Cat tidak rata", PenangananRework: "Cat ulang", AlasanScrap: "Retak / pecah", PenangananScrap: "Dibuang ke limbah" };
const stage = (Proc, over) => step("stage", { Proc, Operator_ID: `OP-00${["P01", "P02", "P03", "P04", "P05", "P06"].indexOf(Proc) + 1}`, Pilih: "", Ukuran: "", Qty: 0, Rework: 0, Reject: 0, Keterangan: "", ...reasons, ...over });

stage("P01", { Qty: 100 });
stage("P01", { Qty: 60 }); // melebihi sisa kebutuhan
stage("P02", { Pilih: "Black", Qty: 200 }); // melebihi stok Buffing
stage("P02", { Pilih: "Black", Qty: 10, Rework: 1 }); // rework di tahap stok bersama
stage("P02", { Pilih: "Black", Qty: 5, Reject: 9 }); // scrap > jumlah
stage("P02", { Pilih: "Black", Qty: 90, Reject: 2 });
stage("P03", { Pilih: "Decal BOB", Qty: 95 }); // melebihi stok cat dasar
stage("P03", { Pilih: "Decal Xyz", Qty: 1 }); // decal tanpa PO
stage("P03", { Pilih: "Decal BOB", Qty: 80, Reject: 1 });
stage("P03", { Pilih: "Decal Solid", Qty: 8, Operator_ID: "OP-002" }); // operator salah proses
stage("P03", { Pilih: "Decal Solid", Qty: 8 });
stage("P04", { Pilih: "Solid|Pink", Qty: 1 }); // warna tanpa pemetaan
stage("P04", { Pilih: "Motif|BOB", Qty: 90 }); // melebihi stok decal
stage("P04", { Pilih: "Motif|BOB", Qty: 70, Rework: 3, Reject: 2, Keterangan: "topcoat 1" });

// Pindahkan setiap hasil Topcoat ke QC 1 lalu periksa.
for (const r of rows("TRANSAKSI_PRODUKSI").filter((x) => x.Process_ID === "P04")) {
  const base = { PO_ID: r.PO_ID, Batch_ID: r.Batch_ID, Product_ID: r.Product_ID };
  step("movement", { ...base, From_Process: "P04", To_Process: "P05", Movement_Type: "NORMAL", Reference_Transaction_ID: r.Transaction_ID, Qty: r.Qty_OK, Operator_ID: "OP-004", Keterangan: "" });
  step("qc", { ...base, QC_Stage: "QC 1", Reference_Transaction_ID: r.Transaction_ID, Qty_Check: r.Qty_OK, Qty_Pass: r.Qty_OK - 1, Qty_Repair: 0, Qty_Rework: 1, Qty_Reject: 0, Operator_ID: "OP-005", Keterangan: "", ...reasons });
}

stage("P06", { Pilih: "Motif|BOB", Ukuran: "XXL", Qty: 5 }); // ukuran tidak ada
stage("P06", { Pilih: "Motif|BOB", Ukuran: "M", Qty: 500 }); // melebihi yang menunggu
stage("P06", { Pilih: "Motif|BOB", Ukuran: "M", Qty: 52, Rework: 2, Reject: 1 }); // lintas dua PO
stage("P06", { Pilih: "Motif|BOB", Ukuran: "L", Qty: 7, Rework: 1, Keterangan: "ukuran L" });

/* ---------- Keadaan akhir ---------- */

const pick = (list, fields) => list.map((r) => Object.fromEntries(fields.map((f) => [f, r[f]])));
const S = context.snapshot_();
const ledgers = Object.fromEntries(S.po.map((p) => {
  const L = context.ledger_(S, p.PO_ID);
  return [p.PO_ID, { status: p.Status_PO, bal: L.bal, started: L.started, wip: L.wip, fg: L.fg, errors: L.errors }];
}));
const options = Object.fromEntries(["P01", "P02", "P03", "P04", "P06"].map((p) => {
  const o = context.getStageOptions(p);
  return [p, { sisa: o.sisa, choices: o.choices, sizes: o.sizes, tanpaMapping: o.tanpaMapping }];
}));
const final = {
  pool: pick(rows("STOK_BERSAMA"), ["Stok_ID", "Tahap", "Kunci", "Cat_Dasar", "Qty_Input", "Qty_OK", "Qty_Reject", "Operator_ID", "Keterangan"]),
  prod: pick(rows("TRANSAKSI_PRODUKSI"), ["Transaction_ID", "PO_ID", "Product_ID", "Process_ID", "Operator_ID", "Qty_Input", "Qty_OK", "Qty_Rework", "Qty_Reject", "Keterangan"]),
  mov: pick(rows("TRANSAKSI_PERPINDAHAN"), ["Movement_ID", "PO_ID", "Product_ID", "From_Process", "To_Process", "Qty", "Reference_Transaction_ID", "Operator_ID", "Keterangan"]),
  rs: pick(rows("LOG_REWORK_SCRAP"), ["RS_ID", "Jenis", "Tahap", "PO_ID", "Referensi_ID", "Qty", "Alasan", "Cara_Penanganan"]),
  ledgers,
  options,
};

fs.writeFileSync(path.join(__dirname, "golden_stage.json"), JSON.stringify({ start: START, master, steps, final }, null, 1) + "\n");
for (const s of steps) console.log(s.ok ? "OK    " : "TOLAK ", s.input.Proc ?? s.kind, s.message.replace(/\n/g, " | ").slice(0, 150));
console.log(JSON.stringify(ledgers));
