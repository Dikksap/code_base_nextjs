import { connection } from "next/server";
import { db } from "@/lib/db";

// Dipakai healthcheck container. Sengaja tanpa login dan tanpa detail error.
export async function GET() {
  // Cache Components: tanpa ini route bisa diprerender saat build.
  await connection();
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ ok: true });
  } catch (error) {
    console.error("healthcheck:", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
