import Link from "next/link";

export const metadata = { title: "Masuk" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-bold">Masuk</h1>

      {/* TODO: hubungkan ke logika autentikasi (Server Action / API) */}
      <form className="space-y-4">
        <label className="block space-y-1">
          <span className="text-sm">Email</span>
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            className="w-full rounded-lg border border-current/20 bg-transparent p-3 outline-none focus:border-current/60"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm">Kata sandi</span>
          <input
            type="password"
            name="password"
            required
            autoComplete="current-password"
            className="w-full rounded-lg border border-current/20 bg-transparent p-3 outline-none focus:border-current/60"
          />
        </label>
        <button
          type="submit"
          className="w-full rounded-lg bg-foreground px-5 py-3 font-medium text-background"
        >
          Masuk
        </button>
      </form>

      <p className="text-sm opacity-70">
        Belum punya akun?{" "}
        <Link href="/register" className="underline">
          Daftar
        </Link>
      </p>
    </main>
  );
}
