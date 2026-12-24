"use client";

import { useActionState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import type { FormState } from "@/app/actions/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Field = { name: string; label: string; type: string; autoComplete: string };

const PLACEHOLDER: Record<string, string> = {
  name: "Nama lengkap",
  email: "nama@perusahaan.com",
  password: "Masukkan kata sandi",
};

export function AuthForm({
  action,
  fields,
  submitLabel,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  fields: Field[];
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);

  return (
    <form action={formAction} className="space-y-4">
      {state?.message && (
        <Alert variant="destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      {fields.map((f) => (
        <div key={f.name} className="space-y-2">
          <Label htmlFor={`auth-${f.name}`}>{f.label}</Label>
          <Input
            id={`auth-${f.name}`}
            type={f.type}
            name={f.name}
            required
            autoComplete={f.autoComplete}
            placeholder={PLACEHOLDER[f.name]}
            aria-invalid={Boolean(state?.errors?.[f.name])}
          />
          {state?.errors?.[f.name]?.map((e) => (
            <p key={e} className="text-sm text-destructive">
              {e}
            </p>
          ))}
        </div>
      ))}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : null}
        {pending ? "Memproses…" : submitLabel}
      </Button>
    </form>
  );
}
