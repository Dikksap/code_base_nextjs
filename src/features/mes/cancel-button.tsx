"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, Loader2 } from "lucide-react";
import { toast } from "sonner";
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
import { cancelAction } from "./actions";
import { ErrorList } from "./form-ui";
import type { CancelKind } from "./transactions";

export function CancelButton({
  kind,
  recordId,
}: {
  kind: CancelKind;
  recordId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  function submit() {
    setErrors([]);
    startTransition(async () => {
      const res = await cancelAction({ kind, recordId, reason: reason.trim() });
      if (res.ok) {
        toast.success(res.message ?? `${recordId} dibatalkan.`);
        setOpen(false);
        setReason("");
        router.refresh();
      } else {
        setErrors(res.errors);
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={() => {
          setErrors([]);
          setOpen(true);
        }}
      >
        <Ban />
        Batalkan
      </Button>
      <Dialog open={open} onOpenChange={(o) => !o && setOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batalkan {recordId}</DialogTitle>
            <DialogDescription>
              Transaksi ditandai VOID (tidak dihapus) beserta turunannya bila
              masih konsisten. Alasan wajib diisi dan tercatat di audit.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <ErrorList errors={errors} />
            <div className="space-y-2">
              <Label htmlFor={`cancel-reason-${recordId}`}>Alasan pembatalan</Label>
              <Input
                id={`cancel-reason-${recordId}`}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="mis. salah input, transaksi pengganti menyusul"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              Tutup
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={submit}
              disabled={pending || !reason.trim()}
            >
              {pending ? <Loader2 className="animate-spin" /> : null}
              {pending ? "Membatalkan…" : "Ya, batalkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
