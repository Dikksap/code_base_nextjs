"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorList } from "@/features/mes/form-ui";
import type { MesActionResult } from "@/features/mes/schema";

/** Form dengan server action: tampilkan galat validasi dan toast sukses. */
export function ActionForm({
  action, submit, children, className, variant,
}: {
  action: (prev: MesActionResult | null, data: FormData) => Promise<MesActionResult>;
  submit: string;
  children?: React.ReactNode;
  className?: string;
  variant?: "default" | "outline" | "ghost";
}) {
  const [state, formAction, pending] = useActionState(action, null);
  useEffect(() => {
    if (state?.ok) toast.success(state.message ?? "Tersimpan.");
  }, [state]);
  return (
    <form action={formAction} className={className}>
      {children}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? "Menyimpan…" : submit}
      </Button>
      {state && !state.ok ? <div className="col-span-full w-full"><ErrorList errors={state.errors} /></div> : null}
    </form>
  );
}
