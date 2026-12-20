import * as z from "zod";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { getCurrentAdmin } from "@/lib/session";
import { penggunaSchema } from "@/features/pengguna/schema";

const pilihUser = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  userRoles: { select: { role: { select: { name: true } } } },
} as const;

type BarisPengguna = {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  userRoles: { role: { name: string } }[];
};

/** Petakan relasi user_roles ke bentuk lama (`role: "ADMIN" | "USER"`) untuk UI. */
function kePengguna(user: BarisPengguna) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    role: user.userRoles.some(({ role }) => role.name === "ADMIN") ? "ADMIN" : "USER",
  } as const;
}

function gagal(status: number, message: string, errors?: Record<string, string[]>) {
  return Response.json({ message, errors }, { status });
}

/** Cegah tidak adanya admin: menolak penurunan/hapus admin terakhir yang berlaku. */
async function adminTerakhir(target: { role: string }) {
  if (target.role !== "ADMIN") return false;
  return (
    (await db.user.count({ where: { userRoles: { some: { role: { name: "ADMIN" } } } } })) <= 1
  );
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/pengguna/[id]">) {
  const admin = await getCurrentAdmin();
  if (!admin) return gagal(403, "Hanya admin yang dapat mengelola pengguna.");

  const { id } = await ctx.params;
  const parsed = penggunaSchema(false).safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return gagal(400, "Data tidak valid.", z.flattenError(parsed.error).fieldErrors);
  }
  const { name, email, role, password } = parsed.data;

  const targetBaris = await db.user.findUnique({ where: { id }, select: pilihUser });
  if (!targetBaris) return gagal(404, "Pengguna tidak ditemukan.");
  const target = kePengguna(targetBaris);

  if (id === admin.id && role !== "ADMIN") {
    return gagal(400, "Tidak dapat menurunkan role akun yang sedang dipakai.");
  }
  if (role !== "ADMIN" && (await adminTerakhir(target))) {
    return gagal(400, "Minimal harus ada satu admin; perubahan ditolak.");
  }

  const pemilikEmail = await db.user.findUnique({ where: { email } });
  if (pemilikEmail && pemilikEmail.id !== id) {
    return gagal(409, "Email sudah dipakai pengguna lain.", {
      email: ["Email sudah dipakai pengguna lain."],
    });
  }

  const user = await db.user.update({
    where: { id },
    data: {
      name,
      email,
      userRoles: {
        deleteMany: {},
        create: { role: { connectOrCreate: { where: { name: role }, create: { name: role } } } },
      },
      ...(password ? { passwordHash: await hashPassword(password) } : {}),
    },
    select: pilihUser,
  });
  return Response.json(kePengguna(user));
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/pengguna/[id]">) {
  const admin = await getCurrentAdmin();
  if (!admin) return gagal(403, "Hanya admin yang dapat mengelola pengguna.");

  const { id } = await ctx.params;
  if (id === admin.id) return gagal(400, "Tidak dapat menghapus akun yang sedang dipakai.");

  const targetBaris = await db.user.findUnique({ where: { id }, select: pilihUser });
  if (!targetBaris) return gagal(404, "Pengguna tidak ditemukan.");
  if (await adminTerakhir(kePengguna(targetBaris))) {
    return gagal(400, "Minimal harus ada satu admin; penghapusan ditolak.");
  }

  await db.user.delete({ where: { id } });
  return Response.json({ ok: true });
}
