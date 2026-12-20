"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buatPengguna, ubahPengguna } from "./api";
import {
  penggunaSchema,
  peranPengguna,
  type Pengguna,
  type PenggunaFormValues,
} from "./schema";

const selectClass =
  "select-field flex h-10 w-full cursor-pointer rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-sm transition-colors focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50";

export function PenggunaForm({
  pengguna,
  onClose,
}: {
  /** null = mode tambah; terisi = mode ubah. */
  pengguna: Pengguna | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const modeBaru = pengguna === null;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PenggunaFormValues>({
    resolver: zodResolver(penggunaSchema(modeBaru)),
    defaultValues: {
      name: pengguna?.name ?? "",
      email: pengguna?.email ?? "",
      role: pengguna?.role ?? "USER",
      password: "",
    },
  });

  const mutation = useMutation({
    mutationFn: (values: PenggunaFormValues) =>
      modeBaru ? buatPengguna(values) : ubahPengguna(pengguna.id, values),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["pengguna"] });
      toast.success(modeBaru ? "Pengguna berhasil ditambahkan." : "Pengguna berhasil diperbarui.");
      onClose();
    },
    onError: (error) => {
      setError("root", { message: error.message });
    },
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{modeBaru ? "Tambah Pengguna" : "Ubah Pengguna"}</DialogTitle>
          <DialogDescription>
            {modeBaru
              ? "Akun baru langsung dapat dipakai untuk masuk."
              : "Kosongkan kata sandi bila tidak ingin mengubahnya."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit((values) => mutation.mutate(values))}
          className="space-y-4"
          noValidate
        >
          {errors.root && (
            <Alert variant="destructive">
              <AlertDescription>{errors.root.message}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="pengguna-name">Nama</Label>
            <Input id="pengguna-name" autoComplete="name" {...register("name")} />
            {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="pengguna-email">Email</Label>
            <Input id="pengguna-email" type="email" autoComplete="email" {...register("email")} />
            {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="pengguna-role">Peran</Label>
            <select id="pengguna-role" className={selectClass} {...register("role")}>
              {peranPengguna.map((peran) => (
                <option key={peran} value={peran}>
                  {peran === "ADMIN" ? "Admin" : "Pengguna"}
                </option>
              ))}
            </select>
            {errors.role && <p className="text-sm text-destructive">{errors.role.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="pengguna-password">Kata Sandi</Label>
            <Input
              id="pengguna-password"
              type="password"
              autoComplete={modeBaru ? "new-password" : "off"}
              {...register("password")}
            />
            {errors.password && (
              <p className="text-sm text-destructive">{errors.password.message}</p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={isSubmitting || mutation.isPending}>
              {mutation.isPending ? <Loader2 className="animate-spin" /> : null}
              {mutation.isPending ? "Menyimpan…" : "Simpan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
