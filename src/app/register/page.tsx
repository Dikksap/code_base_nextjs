import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { register } from "@/app/actions/auth";
import { AuthForm } from "@/components/auth-form";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Daftar" };

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center p-16 text-sm text-muted-foreground">
          Memuat…
        </main>
      }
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
    <main className="relative flex flex-1 items-center justify-center overflow-hidden bg-gradient-to-b from-background to-muted/60 px-4 py-12">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 left-1/2 size-96 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Brand />
        </div>
        <Card className="shadow-lg">
          <CardHeader className="space-y-1.5">
            <CardTitle className="text-xl">Buat akun baru</CardTitle>
            <CardDescription>
              Daftarkan akun untuk mulai menggunakan sistem produksi.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <AuthForm
              action={register}
              submitLabel="Daftar"
              fields={[
                { name: "name", label: "Nama", type: "text", autoComplete: "name" },
                { name: "email", label: "Email", type: "email", autoComplete: "email" },
                {
                  name: "password",
                  label: "Kata sandi",
                  type: "password",
                  autoComplete: "new-password",
                },
              ]}
            />
            <p className="text-center text-sm text-muted-foreground">
              Sudah punya akun?{" "}
              <Link href="/login" className="font-medium text-primary hover:underline">
                Masuk
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
