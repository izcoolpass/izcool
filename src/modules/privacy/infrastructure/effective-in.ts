import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import type { LegalDocType } from "../domain/documents";
import type { DocumentVersion } from "../application/ports";
import { effectiveSql } from "./legal-sql";

/**
 * The versions in force NOW, inside the caller's transaction (activation records consent to exactly these).
 * Throws when a document has no version in force: nobody can consent to a text that does not exist.
 */
export async function effectiveVersionsIn(tx: SqlExecutor, types: readonly LegalDocType[]): Promise<DocumentVersion[]> {
  const rows = await effectiveSql(tx, types, null);
  const missing = types.filter((t) => !rows.some((r) => r.docType === t));
  if (missing.length > 0) throw new Error(`no legal document in force: ${missing.join(", ")}`);
  return rows;
}
