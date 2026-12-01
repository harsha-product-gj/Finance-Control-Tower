// Roles, kept in each user's app_metadata.role (only the service key can change it).
// Set with: npm run user:role -- person@company.com finance
export const ROLES = ["admin", "leadership", "finance", "ops", "ca"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = { admin: "Admin", leadership: "Leadership", finance: "Finance", ops: "Ops", ca: "CA" };
/** Anyone without a role set gets the narrowest one. */
export const DEFAULT_ROLE: Role = "ops";
export const toRole = (v: unknown): Role => (ROLES as readonly string[]).includes(v as string) ? (v as Role) : DEFAULT_ROLE;
