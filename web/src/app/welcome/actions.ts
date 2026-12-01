"use server";

import { redirect } from "next/navigation";
import { createAuthClient, db } from "@/lib/supabase/server";

export type PasswordState = { error?: string };

export async function setPassword(_: PasswordState, form: FormData): Promise<PasswordState> {
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords don't match." };

  const supabase = await createAuthClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: /same|different/i.test(error.message) ? "Pick a new password, not the temporary one." : "Couldn't save the password. Try again." };
  // Clear the first-sign-in flag (app_metadata can only be changed with the service key).
  if (data.user.app_metadata?.must_reset) {
    const { error: flagError } = await db().auth.admin.updateUserById(data.user.id, { app_metadata: { must_reset: false } });
    if (flagError) return { error: "Password saved, but we couldn't finish setup. Try again." };
  }
  redirect("/recon");
}
