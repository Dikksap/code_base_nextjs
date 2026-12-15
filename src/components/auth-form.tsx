"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions/auth";

const inputClass =
  "w-full rounded-lg border border-current/20 bg-transparent p-3 outline-none focus:border-current/60";

type Field = { name: string; label: string; type: string; autoComplete: string };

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
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      )}
      {fields.map((f) => (
        <label key={f.name} className="block space-y-1">
          <span className="text-sm">{f.label}</span>
          <input
            type={f.type}
            name={f.name}
            required
            autoComplete={f.autoComplete}
            className={inputClass}
          />
          {state?.errors?.[f.name]?.map((e) => (
            <span key={e} className="block text-sm text-red-600">
              {e}
            </span>
          ))}
        </label>
      ))}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-foreground px-5 py-3 font-medium text-background disabled:opacity-60"
      >
        {pending ? "Memproses…" : submitLabel}
      </button>
    </form>
  );
}
