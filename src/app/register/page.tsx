import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { register } from "@/app/actions/auth";
import { AuthForm } from "@/components/auth-form";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Daftar" };

export default function RegisterPage() {
  return (
    <Suspense
      fallback={<main className="flex-1 p-16 text-center opacity-70">Memuat…</main>}
    >
      <Register />
    </Suspense>
  );
}

async function Register() {
  // Hanya sesi yang valid di DB yang diarahkan ke /beranda; cookie basi
  // tetap menampilkan form daftar, bukan loop redirect.
  if (await getCurrentUser()) redirect("/beranda");
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-bold">Daftar</h1>
      <AuthForm
        action={register}
        submitLabel="Daftar"
        fields={[
          { name: "name", label: "Nama", type: "text", autoComplete: "name" },
          { name: "email", label: "Email", type: "email", autoComplete: "email" },
          { name: "password", label: "Kata sandi", type: "password", autoComplete: "new-password" },
        ]}
      />

      <p className="text-sm opacity-70">
        Sudah punya akun?{" "}
        <Link href="/login" className="underline">
          Masuk
        </Link>
      </p>
    </main>
  );
}
