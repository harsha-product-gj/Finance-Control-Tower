import { requireUser } from "@/lib/auth";
import { AuthShell } from "@/components/auth-shell";
import { PasswordForm } from "./password-form";

// Where an invite link lands: the person is signed in and picks their password.
export default async function WelcomePage() {
  const user = await requireUser();
  return (
    <AuthShell title="Set your password" footer="You'll sign in with this email and password from now on.">
      <p className="mb-4 text-center text-ds-text-subtle">
        Hi {user.fullName}, you&apos;re signing in as <b className="text-ds-text">{user.email}</b>.
      </p>
      <PasswordForm email={user.email} />
    </AuthShell>
  );
}
