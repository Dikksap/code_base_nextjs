import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { login } from "@/app/actions/auth";
import { AuthForm } from "@/components/auth-form";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Masuk" };

export default function LoginPage() {
  return (
    <Suspense
      fallback={<main className="flex-1 p-16 text-center opacity-70">Memuat…</main>}
    >
      <Login />
    </Suspense>
  );
}

async function Login() {
  // Hanya sesi yang valid di DB yang diarahkan ke /beranda; cookie basi
  // tetap menampilkan form login, bukan loop redirect.
  if (await getCurrentUser()) redirect("/beranda");
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-bold">Masuk</h1>
      <AuthForm
        action={login}
        submitLabel="Masuk"
        fields={[
          { name: "email", label: "Email", type: "email", autoComplete: "email" },
          { name: "password", label: "Kata sandi", type: "password", autoComplete: "current-password" },
        ]}
      />

      <p className="text-sm opacity-70">
        Belum punya akun?{" "}
        <Link href="/register" className="underline">
          Daftar
        </Link>
      </p>
    </main>
  );
}
