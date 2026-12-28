import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/lib/db";

export const SESSION_COOKIE = "session";
const SESSION_DAYS = 7;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  await db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          createdAt: true,
          userRoles: { select: { role: { select: { name: true } } } },
        },
      },
    },
  });
  // cookies() bisa selesai saat runtime prerendering (partialPrefetching);
  // io() memastikan pengecekan waktu kedaluwarsa berjalan saat request.
  await io();
  if (!session || session.expiresAt < new Date() || !session.user.isActive) return null;

  const { userRoles, ...user } = session.user;
  const roles = userRoles.map(({ role }) => role.name);
  // `role` turunan untuk kompatibilitas halaman/API lama: ADMIN bila punya
  // role ADMIN di tabel user_roles, selain itu USER.
  return { ...user, roles, role: roles.includes("ADMIN") ? ("ADMIN" as const) : ("USER" as const) };
});

/** User yang sedang login bila rolenya ADMIN, selain itu null. Untuk guard halaman/API admin. */
export async function getCurrentAdmin() {
  const user = await getCurrentUser();
  return user?.role === "ADMIN" ? user : null;
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  store.delete(SESSION_COOKIE);
}
