import type { RegistrableKind } from "./member";

/**
 * CSV reading for the member import (US3.3), ported from v2 (`lib/csv-import.ts`) with its tests.
 * Pure: bytes → text → table → rows keyed by the same field names as the registration form, so
 * every row goes through the very same `memberInput` validation as a single registration.
 */

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_ROWS: Record<RegistrableKind, number> = { student: 5000, employee: 1000 };
export const MAX_CELL_LENGTH = 200;

export type ImportField = "fullName" | "cpf" | "birthDate" | "email" | "phone" | "enrollmentCode" | "course" | "classGroup" | "validUntil" | "jobTitle" | "department";

export interface FieldSpec {
  key: ImportField;
  label: string;
  required: boolean;
  /** Already normalized (no accents, lower case, single spaces). */
  aliases: readonly string[];
}

const BIRTH_ALIASES = ["data nascimento", "data de nascimento", "nascimento", "dt nascimento", "data nasc", "birth date"];
const PHONE_ALIASES = ["telefone", "celular", "whatsapp", "fone", "telefone celular"];

export const IMPORT_FIELDS: Record<RegistrableKind, readonly FieldSpec[]> = {
  student: [
    { key: "fullName", label: "Nome completo", required: true, aliases: ["nome", "nome completo", "aluno", "nome do aluno", "estudante"] },
    { key: "cpf", label: "CPF", required: true, aliases: ["cpf", "cpf do aluno", "documento"] },
    { key: "birthDate", label: "Data de nascimento", required: true, aliases: BIRTH_ALIASES },
    { key: "email", label: "E-mail", required: false, aliases: ["email", "e mail", "email do aluno"] },
    { key: "phone", label: "Celular", required: false, aliases: PHONE_ALIASES },
    { key: "enrollmentCode", label: "Matrícula", required: false, aliases: ["matricula", "ra", "numero matricula", "n matricula"] },
    { key: "course", label: "Curso", required: false, aliases: ["curso", "idioma", "programa"] },
    { key: "classGroup", label: "Turma", required: false, aliases: ["turma", "classe", "sala", "grupo"] },
    { key: "validUntil", label: "Validade", required: false, aliases: ["validade", "valido ate", "vencimento", "valid until"] },
  ],
  employee: [
    { key: "fullName", label: "Nome completo", required: true, aliases: ["nome", "nome completo", "funcionario", "nome do funcionario", "colaborador", "servidor"] },
    { key: "cpf", label: "CPF", required: true, aliases: ["cpf", "cpf do funcionario", "documento"] },
    { key: "birthDate", label: "Data de nascimento", required: true, aliases: BIRTH_ALIASES },
    { key: "email", label: "E-mail", required: false, aliases: ["email", "e mail", "email do funcionario", "email corporativo"] },
    { key: "phone", label: "Celular", required: false, aliases: PHONE_ALIASES },
    { key: "jobTitle", label: "Cargo", required: false, aliases: ["cargo", "funcao", "funcao exercida", "ocupacao", "posto"] },
    { key: "department", label: "Setor", required: false, aliases: ["setor", "departamento", "area", "equipe", "unidade"] },
  ],
};

/** The template the school downloads. `;` because that is what Excel pt-BR opens. */
export const IMPORT_TEMPLATE: Record<RegistrableKind, string> = {
  student: [
    "nome;cpf;data_nascimento;email;telefone;matricula;curso;turma;validade",
    "Maria Souza Silva;529.982.247-25;14/03/2004;maria@exemplo.com;(15) 99999-0000;2026001;Inglês;ING-4B;31/12/2027",
  ].join("\r\n"),
  employee: [
    "nome;cpf;data_nascimento;email;telefone;cargo;setor",
    "Ana Paula Ribeiro;529.982.247-25;22/08/1985;ana@exemplo.com;(15) 99999-0000;Professora;Pedagógico",
  ].join("\r\n"),
};

/** What the file looks like when it is not a CSV at all (xlsx/zip, xls/OLE, pdf). */
export function binaryKindOf(bytes: Uint8Array): "xlsx" | "xls" | "pdf" | "binary" | null {
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts([0x50, 0x4b, 0x03, 0x04])) return "xlsx";
  if (starts([0xd0, 0xcf, 0x11, 0xe0])) return "xls";
  if (starts([0x25, 0x50, 0x44, 0x46])) return "pdf";
  if (bytes.subarray(0, 8192).includes(0)) return "binary";
  return null;
}

/** UTF-8 when valid; else Windows-1252, how Excel pt-BR saves "CSV". Without it "José" → "Jos�". */
export function decodeCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** The most frequent separator on the first line, outside quotes. Ties (even 0–0) go to `;`. */
export function detectDelimiter(text: string): string {
  const counts = new Map<string, number>([[";", 0], [",", 0], ["\t", 0]]);
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === "\n" || ch === "\r")) break;
    else if (!quoted && counts.has(ch)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let best = ";";
  for (const [sep, count] of counts) if (count > (counts.get(best) ?? 0)) best = sep;
  return best;
}

/** RFC 4180: quotes, escaped quotes, line breaks inside quotes, CRLF and BOM. */
export function parseCsv(text: string, delimiter?: string): string[][] {
  const input = text.replace(/^﻿/, "");
  const sep = delimiter ?? detectDelimiter(input);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charAt(i);
    if (quoted) {
      if (ch === '"' && input.charAt(i + 1) === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === sep) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input.charAt(i + 1) === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function normalizeHeader(header: string): string {
  return header.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export type ImportMapping = Partial<Record<ImportField, number>>;

/** Each field takes the first free column whose title matches one of its aliases. */
export function guessMapping(headers: readonly string[], kind: RegistrableKind): ImportMapping {
  const normalized = headers.map(normalizeHeader);
  const taken = new Set<number>();
  const mapping: ImportMapping = {};
  for (const field of IMPORT_FIELDS[kind]) {
    const index = normalized.findIndex((h, i) => !taken.has(i) && field.aliases.some((a) => h === a || h.startsWith(`${a} `)));
    if (index >= 0) {
      mapping[field.key] = index;
      taken.add(index);
    }
  }
  return mapping;
}

export function missingRequired(mapping: ImportMapping, kind: RegistrableKind): FieldSpec[] {
  return IMPORT_FIELDS[kind].filter((f) => f.required && mapping[f.key] === undefined);
}

/**
 * "14/03/2004", "4-3-2004", "2004-03-14 00:00:00" → "2004-03-14". A two-digit year stays as typed:
 * validation refuses it and the school fixes it, instead of the system guessing someone's age.
 */
export function normalizeDate(value: string): string {
  const v = value.trim();
  const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);
  if (br) return `${br[3]}-${br[2]!.padStart(2, "0")}-${br[1]!.padStart(2, "0")}`;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/.exec(v);
  if (iso) return `${iso[1]}-${iso[2]!.padStart(2, "0")}-${iso[3]!.padStart(2, "0")}`;
  return v;
}

export type RawRow = { line: number; values: Partial<Record<ImportField, string>> };

/**
 * Data rows keyed by field. `line` is the spreadsheet line with the header on line 1 — what the
 * office looks for to fix. Blank rows are skipped; every cell is trimmed and capped at 200 chars.
 */
export function buildRawRows(table: readonly (readonly string[])[], mapping: ImportMapping): RawRow[] {
  const rows: RawRow[] = [];
  table.slice(1).forEach((cells, index) => {
    if (cells.every((c) => c.trim() === "")) return;
    const values: RawRow["values"] = {};
    for (const [key, column] of Object.entries(mapping) as Array<[ImportField, number]>) {
      const raw = (cells[column] ?? "").trim().slice(0, MAX_CELL_LENGTH);
      values[key] = key === "birthDate" || key === "validUntil" ? normalizeDate(raw) : raw;
    }
    rows.push({ line: index + 2, values });
  });
  return rows;
}
