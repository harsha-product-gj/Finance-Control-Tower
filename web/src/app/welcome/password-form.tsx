"use client";

import { useActionState } from "react";
import { setPassword, type PasswordState } from "./actions";
import { Button, Label } from "@/components/ui";

export function PasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(setPassword, {});
  return (
    <form action={action} className="space-y-4">
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <div>
        <Label htmlFor="password">New password</Label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} autoFocus required className="ds-input" />
        <p className="mt-1 text-xs text-ds-text-subtlest">At least 8 characters.</p>
      </div>
      <div>
        <Label htmlFor="confirm">Repeat password</Label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required className="ds-input" />
      </div>
      {state.error && (
        <p role="alert" className="rounded-ds-medium bg-ds-background-danger px-3 py-2 text-ds-text-danger">{state.error}</p>
      )}
      <Button type="submit" appearance="primary" disabled={pending} className="h-10 w-full">
        {pending ? "Saving…" : "Save password and continue"}
      </Button>
    </form>
  );
}
