/**
 * Impor transaksi, jadwal, kapasitas, dan data harian dari .xlsx Google Sheets.
 *   npm run db:import-all -- [file.xlsx]            dry-run (hanya membaca dan mencetak jumlah baris)
 *   npm run db:import-all -- [file.xlsx] --commit   menulis ke database
 * Data master harus sudah ada (npm run db:import-master). Sheet tidak pernah diubah.
 */
import "dotenv/config";
import { readdirSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { applyPlan, counts } from "./migrasi/apply";
import { buildPlan } from "./migrasi/plan";
import { readWorkbook } from "./migrasi/xlsx";

const args = process.argv.slice(2);
const commit = args.includes("--commit");
const file = args.find((a) => !a.startsWith("--")) ?? `sheet/${readdirSync("sheet").find((f) => f.endsWith(".xlsx"))}`;

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }),
});

async function main() {
  console.log(`Sumber: ${file}`);
  const { data, errors, warnings } = buildPlan(await readWorkbook(file));

  const products = new Set((await db.product.findMany({ select: { id: true } })).map((p) => p.id));
  const missing = [...new Set(data.pos.map((p) => p.productId).filter((id) => !products.has(id)))];
  if (missing.length) errors.push(`Produk belum ada di database: ${missing.join(", ")}. Jalankan db:import-master.`);

  for (const [name, n] of counts(data)) console.log(`  ${name.padEnd(20)} ${n}`);
  warnings.forEach((w) => console.log(`PERINGATAN: ${w}`));
  if (errors.length) {
    errors.forEach((e) => console.error(`GALAT: ${e}`));
    process.exitCode = 1;
    return;
  }
  console.log((await applyPlan(db, data, commit)) ? "Tersimpan ke database." : "Dry-run: tidak ada yang ditulis. Tambahkan --commit untuk menyimpan.");
}

main()
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
