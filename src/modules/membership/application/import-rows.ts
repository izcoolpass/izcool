import { buildRawRows, binaryKindOf, decodeCsv, guessMapping, IMPORT_FIELDS, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, missingRequired, parseCsv, type ImportField } from "../domain/csv";
import type { LineError, ValidRow } from "../domain/import-plan";
import { memberInput, type RegistrableKind } from "../domain/member";

export type ReadOutcome =
  | { ok: true; total: number; rows: ValidRow[]; errors: LineError[] }
  | { ok: false; message: string };

const BINARY_MESSAGE: Record<string, string> = {
  xlsx: "Este arquivo é uma planilha do Excel (.xlsx). No Excel, use “Salvar como” → “CSV (separado por vírgulas)” e envie de novo.",
  xls: "Este arquivo é uma planilha antiga do Excel (.xls). Salve como CSV e envie de novo.",
  pdf: "Este arquivo é um PDF. Envie a planilha salva como CSV.",
  binary: "O arquivo não parece ser um CSV. Salve a planilha como CSV e envie de novo.",
};

/**
 * File → validated rows. Each row goes through the same `memberInput` as a single registration; a
 * CPF or e-mail repeated inside the file is an error on the later line. Fatal problems (not a CSV,
 * too big, a required column missing) stop here with one message.
 */
export function readImport(kind: RegistrableKind, bytes: Uint8Array, today: string, digestCpf: (cpf: string) => string): ReadOutcome {
  if (bytes.byteLength === 0) return { ok: false, message: "O arquivo está vazio." };
  if (bytes.byteLength > MAX_IMPORT_BYTES) return { ok: false, message: "O arquivo passa de 2 MB. Divida a planilha em partes." };
  const binary = binaryKindOf(bytes);
  if (binary) return { ok: false, message: BINARY_MESSAGE[binary]! };

  const table = parseCsv(decodeCsv(bytes));
  const mapping = guessMapping(table[0] ?? [], kind);
  const missing = missingRequired(mapping, kind);
  if (missing.length > 0) {
    return { ok: false, message: `Não encontramos a coluna ${missing.map((f) => `“${f.label}”`).join(", ")} no cabeçalho. Use o modelo para ver os nomes aceitos.` };
  }
  const raw = buildRawRows(table, mapping);
  if (raw.length === 0) return { ok: false, message: "A planilha não tem nenhuma linha preenchida abaixo do cabeçalho." };
  if (raw.length > MAX_IMPORT_ROWS[kind]) {
    return { ok: false, message: `A planilha tem ${raw.length} linhas; o máximo por arquivo é ${MAX_IMPORT_ROWS[kind]}. Divida em partes.` };
  }

  const schema = memberInput(today);
  const blank = Object.fromEntries(IMPORT_FIELDS[kind].map((f) => [f.key, ""])) as Record<ImportField, string>;
  const rows: ValidRow[] = [];
  const errors: LineError[] = [];
  const seenCpf = new Map<string, number>();
  const seenEmail = new Map<string, number>();

  for (const { line, values } of raw) {
    const parsed = schema.safeParse({ ...blank, ...values, kind });
    if (!parsed.success) {
      const byField = new Map<string, string>();
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "");
        if (!byField.has(field)) byField.set(field, issue.message);
      }
      for (const [field, message] of byField) errors.push({ line, field: field || null, message });
      continue;
    }
    const input = parsed.data;
    const digest = digestCpf(input.cpf);
    const firstCpf = seenCpf.get(digest);
    if (firstCpf !== undefined) {
      errors.push({ line, field: "cpf", message: `CPF repetido na planilha (já aparece na linha ${firstCpf}).` });
      continue;
    }
    const firstEmail = input.email ? seenEmail.get(input.email) : undefined;
    if (firstEmail !== undefined) {
      errors.push({ line, field: "email", message: `E-mail repetido na planilha (já aparece na linha ${firstEmail}).` });
      continue;
    }
    seenCpf.set(digest, line);
    if (input.email) seenEmail.set(input.email, line);
    rows.push({ line, digest, input });
  }
  return { ok: true, total: raw.length, rows, errors };
}
