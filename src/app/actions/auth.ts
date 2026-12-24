"use server";

import { redirect } from "next/navigation";
import * as z from "zod";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSession, destroySession } from "@/lib/session";

export type FormState =
  | { errors?: Record<string, string[] | undefined>; message?: string }
  | undefined;

const RegisterSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter."),
  email: z.email("Email tidak valid.").trim().toLowerCase(),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .regex(/[a-zA-Z]/, "Harus mengandung huruf.")
    .regex(/[0-9]/, "Harus mengandung angka."),
});

const LoginSchema = z.object({
  email: z.email("Email tidak valid.").trim().toLowerCase(),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export async function register(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = RegisterSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };

  const { name, email, password } = parsed.data;
  if (await db.user.findUnique({ where: { email } })) {
    return { errors: { email: ["Email sudah terdaftar."] } };
  }

  const user = await db.user.create({
    data: {
      name,
      email,
      passwordHash: await hashPassword(password),
      userRoles: {
        create: { role: { connectOrCreate: { where: { name: "USER" }, create: { name: "USER" } } } },
      },
    },
  });
  await createSession(user.id);
  redirect("/beranda");
}

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = LoginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };

  const { email, password } = parsed.data;
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.isActive || !(await verifyPassword(password, user.passwordHash))) {
    return { message: "Email atau kata sandi salah." };
  }

  await createSession(user.id);
  redirect("/beranda");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
