"use client";

import { useActionState, type ReactNode } from "react";

export type FormResult = { ok: boolean; message: string };
export type ReleaseAction = (previous: FormResult, data: FormData) => Promise<FormResult>;

export function ReleaseForm({ action, children, label }: { action: ReleaseAction; children: ReactNode; label: string }) {
  const [result, submit, pending] = useActionState(action, { ok: false, message: "" });
  return <form action={submit} className="space-y-3">
    <fieldset disabled={pending} className="min-w-0 space-y-3">
      {children}
      <button className="gas-button gas-primary" type="submit">{pending ? "Guardando…" : label}</button>
    </fieldset>
    {result.message && <p role="status" className={`text-sm ${result.ok ? "text-teal-900" : "text-rose-800"}`}>{result.message}</p>}
  </form>;
}
