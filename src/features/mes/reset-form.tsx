"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resetDataAction } from "./actions";
import { ErrorList, Field, formCardClass } from "./form-ui";

export function ResetForm({ total }: { total: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const [confirm, setConfirm] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    startTransition(async () => {
      const res = await resetDataAction({ confirm });
      if (res.ok) {
        toast.success(res.message ?? "Data direset.");
        setConfirm("");
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  }

  return (
    <form onSubmit={submit} className={formCardClass}>
      <ErrorList errors={errors} />
      <Field label="Ketik RESET untuk menghapus permanen" hint="Tidak bisa dibatalkan.">
        <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
      </Field>
      <Button type="submit" variant="destructive" disabled={pending || confirm !== "RESET" || total === 0}>
        {pending ? <Loader2 className="animate-spin" /> : <Trash2 />}
        {pending ? "Menghapus…" : `Hapus ${total} baris transaksi`}
      </Button>
    </form>
  );
}
