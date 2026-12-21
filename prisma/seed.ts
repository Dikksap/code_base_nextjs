// Seeder awal: akun admin aplikasi + data dasar MES (proses & daftar alasan).
// Jalankan: npm run db:seed   (atau: npx prisma db seed)
// Kredensial admin dibaca dari .env: ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD.
// Aman dijalankan berulang: upsert berdasarkan email — run berikutnya
// memperbarui nama, password, dan role admin sesuai .env. Data MES di-upsert
// berdasarkan ID proses / (kind, label) alasan, jadi tidak membuat duplikat.
import "dotenv/config";

import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { RS_DEFAULT } from "../src/domain/config";
import { PrismaClient } from "../src/generated/prisma/client";

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

// Format hash harus sama dengan src/lib/password.ts (`salt:key` hex, scrypt, keylen 64).
// File itu tidak diimpor di sini karena mengimpor "server-only".
async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  }),
});

async function main() {
  const name = process.env.ADMIN_NAME?.trim() || "Administrator";
  const email = (process.env.ADMIN_EMAIL?.trim() || "admin@example.com").toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim();

  if (!password || password === "GANTI_DENGAN_PASSWORD_YANG_KUAT") {
    throw new Error(
      "ADMIN_PASSWORD belum diisi di .env. Salin .env.example ke .env lalu ganti nilainya.",
    );
  }
  if (password.length < 8) {
    throw new Error("ADMIN_PASSWORD minimal 8 karakter.");
  }

  const passwordHash = await hashPassword(password);

  // RBAC MES: peran adalah baris di tabel `roles`, dihubungkan lewat `user_roles`.
  const peranAdmin = await prisma.role.upsert({
    where: { name: "ADMIN" },
    update: {},
    create: { name: "ADMIN", description: "Administrator aplikasi" },
  });
  await prisma.role.upsert({
    where: { name: "USER" },
    update: {},
    create: { name: "USER", description: "Pengguna biasa" },
  });

  const admin = await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash, isActive: true },
    create: { name, email, passwordHash, isActive: true },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: peranAdmin.id } },
    update: {},
    create: { userId: admin.id, roleId: peranAdmin.id },
  });

  console.log(`Admin siap: ${admin.email} (id: ${admin.id}, role: ADMIN)`);

  await seedMes();
}

// Data dasar MES dari contoh (Tahap 1): urutan proses P01..P10 dan pilihan
// bawaan alasan/penanganan rework/scrap (RS_DEFAULT di src/domain/config.ts).
async function seedMes() {
  const proses: [string, string, string][] = [
    ["P01", "Buffing", "Produksi"],
    ["P02", "Basecoat", "Produksi"],
    ["P03", "Decal", "Produksi"],
    ["P04", "Topcoat", "Produksi"],
    ["P05", "QC 1", "QC"],
    ["P06", "Assembly", "Produksi"],
    ["P07", "QC 2", "QC"],
    ["P08", "Finished Goods", "Gudang"],
    ["P10", "Rework", "Produksi"],
  ];
  for (const [id, name, kind] of proses) {
    await prisma.process.upsert({
      where: { id },
      update: { name, kind },
      create: { id, name, kind },
    });
  }
  for (const [kind, labels] of Object.entries(RS_DEFAULT)) {
    for (const label of labels) {
      await prisma.reasonOption.upsert({
        where: { kind_label: { kind: kind as never, label } },
        update: {},
        create: { kind: kind as never, label },
      });
    }
  }
  console.log("Seed MES selesai: proses dan daftar alasan/penanganan.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
