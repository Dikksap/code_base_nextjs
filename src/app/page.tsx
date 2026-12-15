import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <h1 className="text-4xl font-bold">Selamat Datang</h1>
      <p className="opacity-70">
        Codebase dasar Next.js dengan halaman welcome, login, dan register.
      </p>
      <div className="flex gap-3">
        <Link
          href="/login"
          className="rounded-lg bg-foreground px-5 py-2 font-medium text-background"
        >
          Masuk
        </Link>
        <Link
          href="/register"
          className="rounded-lg border border-current/30 px-5 py-2 font-medium"
        >
          Daftar
        </Link>
      </div>
    </main>
  );
}
