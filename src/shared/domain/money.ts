/**
 * Money is carried as integer centavos in the domain to avoid float drift, and converted to
 * `numeric(10,2)` strings at the DB boundary.
 */
export type Cents = number & { readonly __brand: "Cents" };

export function cents(value: number): Cents {
  if (!Number.isSafeInteger(value)) throw new RangeError("cents must be a safe integer");
  return value as Cents;
}

/**
 * Parses what a person types in pt-BR: "R$ 1.234,56", "1234,5", "12", "1.234". A dot followed by
 * exactly three digits is a thousands separator; the comma is the decimal separator.
 * Returns null for anything ambiguous or negative.
 */
export function parseBrl(input: string): Cents | null {
  const raw = input.replace(/R\$|\s/g, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(raw)) return null;
  const [integer = "0", fraction = ""] = raw.replace(/\./g, "").split(",");
  const value = Number(integer) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(value) ? cents(value) : null;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** R$ 1.234,56 (non-breaking space as Intl emits it). */
export function formatBrl(value: Cents | number): string {
  return brl.format(value / 100);
}

export function centsToDecimalString(value: Cents | number): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function decimalStringToCents(value: string): Cents {
  const [integer = "0", fraction = ""] = value.split(".");
  const negative = integer.startsWith("-");
  const total = Math.abs(Number(integer)) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
  return cents(negative ? -total : total);
}
