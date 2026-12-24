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

const hitungAdmin = () =>
  db.user.count({ where: { userRoles: { some: { role: { name: "ADMIN" } } } } });

function gagal(status: number, message: string, errors?: Record<string, string[]>) {
  return Response.json({ message, errors }, { status });
}

function kodePrisma(error: unknown): string | undefined {
  return (error as { code?: string } | null)?.code;
}

export async function GET() {
  if (!(await getCurrentAdmin())) return gagal(403, "Hanya admin yang dapat mengelola pengguna.");

  const users = await db.user.findMany({
    select: pilihUser,
    orderBy: { createdAt: "desc" },
  });
  return Response.json(users.map(kePengguna));
}

export async function POST(request: Request) {
  if (!(await getCurrentAdmin())) return gagal(403, "Hanya admin yang dapat mengelola pengguna.");

  const parsed = penggunaSchema(true).safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return gagal(400, "Data tidak valid.", z.flattenError(parsed.error).fieldErrors);
  }
  const { name, email, role, password } = parsed.data;

  if (await db.user.findUnique({ where: { email } })) {
    return gagal(409, "Email sudah terdaftar.", { email: ["Email sudah terdaftar."] });
  }

  try {
    const user = await db.user.create({
      data: {
        name,
        email,
        passwordHash: await hashPassword(password!),
        userRoles: {
          create: { role: { connectOrCreate: { where: { name: role }, create: { name: role } } } },
        },
      },
      select: pilihUser,
    });
    return Response.json(kePengguna(user), { status: 201 });
  } catch (error) {
    if (kodePrisma(error) === "P2002") return gagal(409, "Email sudah terdaftar.");
    throw error;
  }
}

const HapusBanyakSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "Pilih minimal satu pengguna."),
});

export async function DELETE(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) return gagal(403, "Hanya admin yang dapat mengelola pengguna.");

  const parsed = HapusBanyakSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return gagal(400, "Data tidak valid.");
  const ids = [...new Set(parsed.data.ids)];

  if (ids.includes(admin.id)) {
    return gagal(400, "Tidak dapat menghapus akun yang sedang dipakai.");
  }

  const targets = await db.user.findMany({ where: { id: { in: ids } }, select: pilihUser });
  const totalAdmin = await hitungAdmin();
  const adminDihapus = targets.filter((u) => kePengguna(u).role === "ADMIN").length;
  if (totalAdmin - adminDihapus < 1) {
    return gagal(400, "Minimal harus ada satu admin; penghapusan ditolak.");
  }

  const { count } = await db.user.deleteMany({ where: { id: { in: ids } } });
  return Response.json({ ok: true, deleted: count });
}
