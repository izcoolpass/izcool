import type { Actor } from "@/modules/identity";

/** The active profile is the platform's super admin (D118 screens are for that profile only). */
export function isSuperAdmin(actor: Actor): boolean {
  return actor.profile.kind === "role" && actor.profile.role === "super_admin";
}
