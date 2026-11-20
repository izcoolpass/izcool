import { AREA_HOME, type Area } from "@/shared/domain/access";

/**
 * Profiles (D64): one account may hold several role assignments and several member cards (D49 — a
 * student at school A who works at school B). The user picks ONE active profile per session; every
 * page is guarded by the area of that profile.
 */

export const STAFF_ROLES = ["super_admin", "network_admin", "school_admin", "school_staff", "partner_owner"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type MemberKind = "student" | "employee" | "dependent";
export type MemberStatus = "active" | "suspended" | "cancelled" | "graduated" | "dismissed";

export interface RoleProfile {
  kind: "role";
  id: string;
  role: StaffRole;
  schoolId: string | null;
  partnerId: string | null;
  networkId: string | null;
  scopeName: string;
}

export interface CardProfile {
  kind: "card";
  id: string;
  memberKind: MemberKind;
  status: MemberStatus;
  schoolId: string;
  scopeName: string;
}

export type Profile = RoleProfile | CardProfile;

const ROLE_AREA: Record<StaffRole, Area> = {
  super_admin: "admin",
  network_admin: "rede",
  school_admin: "escola",
  school_staff: "escola",
  partner_owner: "parceiro",
};

export function areaOf(profile: Profile): Area {
  return profile.kind === "card" ? "membro" : ROLE_AREA[profile.role];
}

export function homeOf(profile: Profile): (typeof AREA_HOME)[Area] {
  return AREA_HOME[areaOf(profile)];
}

/** Stable key stored (signed) in the profile cookie: "r:<assignment id>" or "c:<member id>". */
export function profileKey(profile: Profile): string {
  return `${profile.kind === "role" ? "r" : "c"}:${profile.id}`;
}

const ROLE_LABEL: Record<StaffRole, string> = {
  super_admin: "Administração",
  network_admin: "Rede de escolas",
  school_admin: "Coordenação",
  school_staff: "Secretaria",
  partner_owner: "Loja parceira",
};

const CARD_LABEL: Record<MemberKind, string> = {
  student: "Carteirinha de aluno",
  employee: "Carteirinha de funcionário",
  dependent: "Carteirinha de dependente",
};

export function profileLabel(profile: Profile): string {
  return profile.kind === "role" ? ROLE_LABEL[profile.role] : CARD_LABEL[profile.memberKind];
}

export type ProfileResolution =
  | { kind: "selected"; profile: Profile }
  | { kind: "choose"; profiles: readonly Profile[] }
  | { kind: "none" };

/**
 * The session's active profile: the signed choice when it is still one of the account's live
 * profiles (a revoked assignment silently drops out), else the only profile, else ask.
 */
export function resolveActiveProfile(profiles: readonly Profile[], selectedKey: string | null): ProfileResolution {
  if (selectedKey) {
    const match = profiles.find((p) => profileKey(p) === selectedKey);
    if (match) return { kind: "selected", profile: match };
  }
  if (profiles.length === 1) return { kind: "selected", profile: profiles[0]! };
  if (profiles.length === 0) return { kind: "none" };
  return { kind: "choose", profiles };
}
