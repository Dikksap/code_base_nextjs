import Link from "next/link";

export const metadata = { title: "Daftar" };

const inputClass =
  "w-full rounded-lg border border-current/20 bg-transparent p-3 outline-none focus:border-current/60";

export default function RegisterPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-bold">Daftar</h1>

      {/* TODO: hubungkan ke logika pendaftaran (Server Action / API) */}
      <form className="space-y-4">
        <label className="block space-y-1">
          <span className="text-sm">Nama</span>
          <input type="text" name="name" required autoComplete="name" className={inputClass} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm">Email</span>
          <input type="email" name="email" required autoComplete="email" className={inputClass} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm">Kata sandi</span>
          <input
            type="password"
            name="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClass}
          />
        </label>
        <button
          type="submit"
          className="w-full rounded-lg bg-foreground px-5 py-3 font-medium text-background"
        >
          Daftar
        </button>
      </form>

      <p className="text-sm opacity-70">
        Sudah punya akun?{" "}
        <Link href="/login" className="underline">
          Masuk
        </Link>
      </p>
    </main>
  );
}
