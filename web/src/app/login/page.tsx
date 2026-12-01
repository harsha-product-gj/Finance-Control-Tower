import { AuthShell } from "@/components/auth-shell";
import { LoginForm } from "./login-form";

const ERRORS: Record<string, string> = {
  link: "That invite link has expired or was already used. Ask your admin for a new one.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const notice = typeof error === "string" ? ERRORS[error] : undefined;
  return (
    <AuthShell title="Sign in" footer="No account yet? Ask your admin to add you.">
      {notice && <p role="alert" className="mb-4 rounded-ds-medium bg-ds-background-warning px-3 py-2 text-ds-text-warning">{notice}</p>}
      <LoginForm />
    </AuthShell>
  );
}
