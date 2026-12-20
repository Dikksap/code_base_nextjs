/**
 * Impor data master dari Google Sheets (MASTER_PRODUK, MASTER_WARNA, MASTER_PROSES, MASTER_OPERATOR)
 * ke PostgreSQL. Sumber: prisma/data/master.json. Aman dijalankan berulang (upsert); tidak menghapus apa pun.
 * Alasan/penanganan rework-scrap sudah diisi oleh `npm run db:seed` (RS_DEFAULT = isi MASTER_ALASAN).
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

type Master = {
  products: { id: string; name: string; variant: string; color: string; size: string; active: boolean }[];
  colors: { productName: string; variant: string; color: string; baseCoat: string; decalGroup: string }[];
  processes: { id: string; name: string; kind: string; active: boolean }[];
  operators: { id: string; name: string; processId: string; active: boolean }[];
};

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }),
});

async function main() {
  const m = JSON.parse(readFileSync(new URL("./data/master.json", import.meta.url), "utf8")) as Master;

  // Urutan penting: proses dulu (operator bergantung padanya).
  for (const p of m.processes) {
    await prisma.process.upsert({ where: { id: p.id }, update: p, create: p });
  }
  for (const p of m.products) {
    await prisma.product.upsert({ where: { id: p.id }, update: p, create: p });
  }
  for (const c of m.colors) {
    await prisma.color.upsert({
      where: { productName_variant_color: { productName: c.productName, variant: c.variant, color: c.color } },
      update: { baseCoat: c.baseCoat, decalGroup: c.decalGroup },
      create: c,
    });
  }
  for (const o of m.operators) {
    await prisma.operator.upsert({ where: { id: o.id }, update: o, create: o });
  }

  const [np, nc, nr, no] = await Promise.all([
    prisma.product.count(), prisma.color.count(), prisma.process.count(), prisma.operator.count(),
  ]);
  console.log(`Impor master selesai. Di database: produk ${np}, warna ${nc}, proses ${nr}, operator ${no}.`);
  console.log(`Dari file: produk ${m.products.length}, warna ${m.colors.length}, proses ${m.processes.length}, operator ${m.operators.length}.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
