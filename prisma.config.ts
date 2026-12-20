import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: {
    // DIRECT_URL dipakai untuk migrate; runtime memakai DATABASE_URL.
    // Lokal via Docker keduanya sama (tidak ada pooler).
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
    // Dipakai `prisma migrate diff/dev` dari folder migrations; isi hanya
    // saat dibutuhkan, misalnya SHADOW_DATABASE_URL=...app_db_shadow.
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
