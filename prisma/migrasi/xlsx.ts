/** Membaca file .xlsx hasil unduhan Google Sheets menjadi larik sel (nilai hasil rumus). */
import ExcelJS from "exceljs";
import type { Cell, Workbook } from "./plan";

function plain(v: ExcelJS.CellValue): Cell {
  if (v == null) return null;
  if (typeof v !== "object" || v instanceof Date) return v;
  if ("result" in v) return plain(v.result as ExcelJS.CellValue);
  if ("richText" in v) return v.richText.map((t) => t.text).join("");
  if ("text" in v) return String(v.text);
  return null; // rumus tanpa hasil atau sel galat
}

export async function readWorkbook(path: string): Promise<Workbook> {
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile(path);
  const out: Workbook = {};
  for (const ws of book.worksheets) {
    const rows: Cell[][] = [];
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      const cells: Cell[] = [];
      row.eachCell({ includeEmpty: false }, (cell, c) => { cells[c - 1] = plain(cell.value); });
      rows[n - 1] = cells;
    });
    out[ws.name] = Array.from(rows, (r) => r ?? []);
  }
  return out;
}
