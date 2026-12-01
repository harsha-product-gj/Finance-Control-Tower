import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createAuthClient } from "@/lib/supabase/server";

// Phase 1: every signed-in user sees everything. Roles (admin, finance, ops) come later.
export type CurrentUser = { id: string; email: string; fullName: string };

/** The signed-in user, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createAuthClient();
  const { data } = await supabase.auth.getUser();
  const u = data.user;
  if (!u?.email) return null;
  const name = (u.user_metadata?.full_name as string | undefined)?.trim();
  return { id: u.id, email: u.email, fullName: name || u.email.split("@")[0]! };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
