import { isDemoEmail } from "@/shared/domain/demo";
import { canonicalEmail } from "@/shared/domain/email";
import { firstName, GUARDIAN_LIMIT, isUnder18, maskEmail, type GuardianRelationship } from "./guardianship";

/**
 * D135 — guardians named in the student CSV. Pure planning: given what the file says and what the
 * database already holds (`GuardianFacts`), which links are made, which accounts are linked at once,
 * which get an invite, and what is skipped (each skip is a warning, never a failed row). The same
 * function runs for the preview and again inside the apply transaction.
 */

/** A guardian as read from one line of the sheet (e-mail already repaired and validated). */
export interface GuardianDraft {
  slot: 1 | 2;
  name: string;
  email: string;
  relationship: GuardianRelationship;
}

/** A student of the file that can take guardians. `memberId` is null while the student is still to be created. */
export interface GuardianTarget {
  /** The CPF digest of the line: how a student created by the same import is found afterwards. */
  key: string;
  line: number;
  studentName: string;
  memberId: string | null;
  birthDate: string;
  /** The student's own e-mail after the merge: a guardian cannot use it. */
  ownEmail: string | null;
  drafts: readonly GuardianDraft[];
}

export type AccountStatus = "invited" | "active" | "suspended";

export interface GuardianFacts {
  /** The school's calendar day (`YYYY-MM-DD`): the 18th-birthday cut-off. */
  today: string;
  /** Student id → guardian account ids of its live links (invited or active). */
  liveLinks: ReadonlyMap<string, readonly string[]>;
  /** Student id → the account the student logs in with, when there is one. */
  memberAccounts: ReadonlyMap<string, string>;
  /** Canonical e-mail (D114) → the account behind it. */
  accounts: ReadonlyMap<string, { accountId: string; status: AccountStatus }>;
}

export interface PlannedLink {
  targetKey: string;
  line: number;
  memberId: string | null;
  studentFirstName: string;
  /** Canonical e-mail: the key of `GuardianPlan.accounts`. */
  accountKey: string;
  email: string;
  name: string;
  relationship: GuardianRelationship;
}

export interface PlannedAccount {
  key: string;
  email: string;
  /** The name written for the first link of this address. */
  name: string;
  /** Null when the account has to be created (invited). */
  accountId: string | null;
  /** `activate`: a live account, linked at once and told by e-mail. `invite`: it has to accept an invite first. */
  mode: "activate" | "invite";
}

export interface GuardianWarning {
  line: number;
  name: string;
  message: string;
}

export interface GuardianPlan {
  links: PlannedLink[];
  /** Distinct guardian accounts, in order of first appearance. */
  accounts: PlannedAccount[];
  warnings: GuardianWarning[];
}

export const EMPTY_GUARDIAN_PLAN: GuardianPlan = { links: [], accounts: [], warnings: [] };

export function planGuardians(targets: readonly GuardianTarget[], facts: GuardianFacts, options: { demo: boolean }): GuardianPlan {
  const links: PlannedLink[] = [];
  const accounts = new Map<string, PlannedAccount>();
  const warnings: GuardianWarning[] = [];

  for (const target of targets) {
    const warn = (message: string) => warnings.push({ line: target.line, name: target.studentName, message });
    if (!isUnder18(target.birthDate, facts.today)) {
      warn("O aluno já tem 18 anos: os responsáveis da linha foram ignorados.");
      continue;
    }
    const existing = target.memberId ? (facts.liveLinks.get(target.memberId) ?? []) : [];
    const taken = new Set(existing);
    const seen = new Set<string>();
    let live = existing.length;
    const ownKey = target.ownEmail ? canonicalEmail(target.ownEmail) : null;
    const ownAccount = target.memberId ? facts.memberAccounts.get(target.memberId) : undefined;

    for (const draft of target.drafts) {
      const label = `Responsável ${draft.slot}`;
      const key = canonicalEmail(draft.email);
      if (seen.has(key)) continue; // the same address twice on one line keeps one link
      seen.add(key);
      if (options.demo && !isDemoEmail(draft.email)) {
        warn(`${label}: na demonstração só valem e-mails fictícios. Ignorado.`);
        continue;
      }
      if (key === ownKey) {
        warn(`${label}: o e-mail é o do próprio aluno. Ignorado.`);
        continue;
      }
      const known = facts.accounts.get(key);
      if (known?.status === "suspended") {
        warn(`${label}: a conta deste e-mail está suspensa e não pode ser vinculada. Ignorado.`);
        continue;
      }
      if (known && known.accountId === ownAccount) {
        warn(`${label}: o e-mail pertence à conta do próprio aluno. Ignorado.`);
        continue;
      }
      if (known && taken.has(known.accountId)) continue; // already linked: nothing to do, nothing to say
      if (live >= GUARDIAN_LIMIT) {
        warn(`${label}: este aluno já tem ${GUARDIAN_LIMIT} responsáveis. Ignorado.`);
        continue;
      }
      if (known) taken.add(known.accountId);
      live += 1;
      if (!accounts.has(key)) {
        accounts.set(key, { key, email: draft.email, name: draft.name, accountId: known?.accountId ?? null, mode: known?.status === "active" ? "activate" : "invite" });
      }
      links.push({
        targetKey: target.key, line: target.line, memberId: target.memberId, studentFirstName: firstName(target.studentName),
        accountKey: key, email: draft.email, name: draft.name, relationship: draft.relationship,
      });
    }
  }
  return { links, accounts: [...accounts.values()], warnings };
}

/** What the preview says: how many links, and how many distinct guardians are linked at once or invited. */
export function guardianCounts(plan: GuardianPlan): { links: number; toExisting: number; toInvite: number } {
  return {
    links: plan.links.length,
    toExisting: plan.accounts.filter((a) => a.mode === "activate").length,
    toInvite: plan.accounts.filter((a) => a.mode === "invite").length,
  };
}

/** Masked guardian addresses per sheet line, for the "Responsáveis" column (never the full address). */
export function maskedGuardiansByLine(plan: GuardianPlan): Map<number, string[]> {
  const byLine = new Map<number, string[]>();
  for (const link of plan.links) byLine.set(link.line, [...(byLine.get(link.line) ?? []), maskEmail(link.email)]);
  return byLine;
}

/** "Ana", "Ana e Bia", "Ana, Bia e Caio", "Ana, Bia, Caio e mais 2": the children of one guardian in a notice. */
export function joinFirstNames(names: readonly string[], shown = 4): string {
  const unique = [...new Set(names.filter(Boolean))];
  if (unique.length <= 1) return unique[0] ?? "";
  if (unique.length <= shown) return `${unique.slice(0, -1).join(", ")} e ${unique[unique.length - 1]}`;
  return `${unique.slice(0, shown).join(", ")} e mais ${unique.length - shown}`;
}
