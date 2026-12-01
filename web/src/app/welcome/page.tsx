import { requireUser } from "@/lib/auth";
import { AuthShell } from "@/components/auth-shell";
import { PasswordForm } from "./password-form";

// First sign-in with a temporary password (or an invite link) lands here to pick a password.
export default async function WelcomePage() {
  const user = await requireUser({ allowReset: true });
  return (
    <AuthShell title="Set your password" footer="You'll sign in with this email and password from now on.">
      <p className="mb-4 text-center text-ds-text-subtle">
        Hi {user.fullName}, you&apos;re signed in as <b className="text-ds-text">{user.email}</b>.
        {user.mustReset && <> Replace the temporary password with one of your own.</>}
      </p>
      <PasswordForm email={user.email} />
    </AuthShell>
  );
}
