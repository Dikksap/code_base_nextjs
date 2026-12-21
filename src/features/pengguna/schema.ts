import * as z from "zod";

export const peranPengguna = ["ADMIN", "USER"] as const;
export type PeranPengguna = (typeof peranPengguna)[number];

/** Data pengguna untuk ditampilkan di tabel (tidak pernah memuat passwordHash). */
export type Pengguna = {
  id: string;
  name: string;
  email: string;
  role: PeranPengguna;
  createdAt: string;
};

const kataSandi = z
  .string()
  .min(8, "Kata sandi minimal 8 karakter.")
  .regex(/[a-zA-Z]/, "Harus mengandung huruf.")
  .regex(/[0-9]/, "Harus mengandung angka.");

/**
 * Schema bersama form (React Hook Form) dan API route handler.
 * `passwordWajib` true untuk pengguna baru; untuk ubah, kata sandi kosong
 * berarti tidak diubah, sedangkan kata sandi terisi harus memenuhi aturan.
 */
export function penggunaSchema(passwordWajib: boolean) {
  return z
    .object({
      name: z.string().trim().min(2, "Nama minimal 2 karakter."),
      email: z.email("Email tidak valid.").trim().toLowerCase(),
      role: z.enum(peranPengguna),
      password: z.string().optional(),
    })
    .superRefine((values, ctx) => {
      if (passwordWajib && !values.password) {
        ctx.addIssue({
          code: "custom",
          path: ["password"],
          message: "Kata sandi wajib diisi.",
        });
        return;
      }
      if (values.password) {
        const parsed = kataSandi.safeParse(values.password);
        if (!parsed.success) {
          for (const issue of parsed.error.issues) {
            ctx.addIssue({ ...issue, path: ["password"] });
          }
        }
      }
    });
}

export type PenggunaFormValues = z.infer<ReturnType<typeof penggunaSchema>>;
