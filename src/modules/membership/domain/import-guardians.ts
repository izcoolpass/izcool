import { z } from "zod";
import { canonicalEmail } from "@/shared/domain/email";
import { normalizeHeader, type ImportField } from "./csv";
import { repairEmail } from "./email-repair";

/**
 * D135 — reading the guardian columns of one student line. Pure. A guardian never fails the row: an
 * invalid, missing or unusable one is skipped and says why in `notes` (shown as "Ajustes automáticos").
 * Which of them really become links (age, the limit of two, existing accounts) is decided later by
 * `planGuardians`, with what the database holds.
 */

export const MAX_GUARDIAN_EMAILS = 1000;

export type ImportRelationship = "mother" | "father" | "legal_guardian" | "other";

/** A guardian as read from the sheet; the same shape `planGuardians` takes. */
export interface GuardianCell {
  slot: 1 | 2;
  name: string;
  email: string;
  relationship: ImportRelationship;
}

const RELATIONSHIP_ALIASES: Record<string, ImportRelationship> = {
  mae: "mother", mamae: "mother", mother: "mother",
  pai: "father", papai: "father", father: "father",
  "responsavel legal": "legal_guardian", responsavel: "legal_guardian", legal: "legal_guardian", "legal guardian": "legal_guardian", tutor: "legal_guardian", tutora: "legal_guardian",
  outro: "other", outra: "other", other: "other",
};

/** "Mãe", "mae", "Responsável legal"… → the relationship; null when the word is not one we know. Blank is "other". */
export function parseRelationship(cell: string): ImportRelationship | null {
  const key = normalizeHeader(cell);
  return key === "" ? "other" : (RELATIONSHIP_ALIASES[key] ?? null);
}

const guardianName = z.string().min(2).max(120);

const SLOTS = [
  { slot: 1, name: "guardianName", email: "guardianEmail", relationship: "guardianRelationship" },
  { slot: 2, name: "guardian2Name", email: "guardian2Email", relationship: "guardian2Relationship" },
] as const satisfies ReadonlyArray<{ slot: 1 | 2; name: ImportField; email: ImportField; relationship: ImportField }>;

/** The guardians written on one line. Warnings are appended to `notes`. */
export function readGuardianCells(values: Partial<Record<ImportField, string>>, notes: string[]): GuardianCell[] {
  const cells: GuardianCell[] = [];
  const seen = new Set<string>();
  for (const s of SLOTS) {
    const label = `Responsável ${s.slot}`;
    const name = (values[s.name] ?? "").replace(/\s+/g, " ").trim();
    const typed = (values[s.email] ?? "").trim();
    if (name === "" && typed === "") continue;
    if (typed === "") {
      notes.push(`${label}: falta o e-mail. Ignorado.`);
      continue;
    }
    const fixed = repairEmail(typed);
    if (!fixed) {
      notes.push(`${label}: e-mail inválido ignorado (${typed}).`);
      continue;
    }
    if (fixed.repaired) notes.push(`${label}: e-mail corrigido de ${typed} para ${fixed.email}.`);
    if (!guardianName.safeParse(name).success) {
      notes.push(`${label}: informe o nome, de 2 a 120 letras. Ignorado.`);
      continue;
    }
    const key = canonicalEmail(fixed.email);
    if (seen.has(key)) continue; // the same address in both slots keeps one
    seen.add(key);
    const relationship = parseRelationship(values[s.relationship] ?? "");
    if (!relationship) notes.push(`${label}: parentesco “${values[s.relationship]}” não reconhecido. Usamos “Outro”.`);
    cells.push({ slot: s.slot, name, email: fixed.email, relationship: relationship ?? "other" });
  }
  return cells;
}
