/**
 * Starts a formula once leading blanks are skipped (JS `\s` includes NBSP and the BOM, which
 * spreadsheets trim), or has a line that does (INPUT-4).
 */
const FORMULA_START = /^[\t\r]|^\s*[=+\-@]|[\r\n]\s*[=+\-@]/;

/**
 * A cell as Excel/Sheets in pt-BR read it: `;`-separated, quoted when needed, and never a formula —
 * a school name such as "=HYPERLINK(...)" is prefixed with an apostrophe (CSV injection).
 */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Byte order mark: Excel reads the file as UTF-8 only with it. */
const BOM = String.fromCharCode(0xfeff);

/** A whole file: BOM, `;`-separated cells, CRLF lines, a final newline. */
export function csvDocument(rows: readonly (readonly (string | number)[])[]): string {
  return `${BOM}${rows.map((row) => row.map(csvCell).join(";")).join("\r\n")}\r\n`;
}

/** "12,50": a decimal comma, for Excel in Portuguese. */
export const decimalComma = (value: number, digits: number): string => value.toFixed(digits).replace(".", ",");
