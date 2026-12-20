import type { Pengguna, PenggunaFormValues } from "./schema";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message ?? `Permintaan gagal (${res.status}).`);
  }
  return (await res.json()) as T;
}

const json = (data: unknown): RequestInit => ({
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

export function ambilPengguna() {
  return request<Pengguna[]>("/api/pengguna");
}

export function buatPengguna(values: PenggunaFormValues) {
  return request<Pengguna>("/api/pengguna", {
    method: "POST",
    ...json(values),
  });
}

export function ubahPengguna(id: string, values: PenggunaFormValues) {
  const { password, ...rest } = values;
  return request<Pengguna>(`/api/pengguna/${id}`, {
    method: "PATCH",
    ...json(password ? { ...rest, password } : rest),
  });
}

export function hapusPengguna(id: string) {
  return request<{ ok: true }>(`/api/pengguna/${id}`, { method: "DELETE" });
}

export function hapusBanyakPengguna(ids: string[]) {
  return request<{ ok: true; deleted: number }>("/api/pengguna", {
    method: "DELETE",
    ...json({ ids }),
  });
}
