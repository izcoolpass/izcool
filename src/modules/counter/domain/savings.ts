/**
 * What a use saved (D15, D104). Money is integer centavos. The base is what was typed at the
 * counter, otherwise the store's average ticket (the estimate). A percentage applies to the base; a
 * fixed amount never exceeds it; a gift or combo has no price, so it saves nothing: the use is
 * counted, not valued.
 */

export type ValueMode = "estimated" | "real";
export type DiscountKind = "percent" | "fixed" | "gift" | "combo";

/** In "real" mode the school wants the typed purchase: nothing typed, or a zero, does not count as one. */
export function purchaseMissing(mode: ValueMode, purchaseCents: number | null): boolean {
  return mode === "real" && (purchaseCents === null || purchaseCents <= 0);
}

/** The most a typed purchase may be: ten times the average ticket, at least R$ 5.000 (blueprint US8.3). */
export function maxPurchaseCents(avgTicketCents: number | null): number {
  return Math.max((avgTicketCents ?? 0) * 10, 500_000);
}

export interface SavingInput {
  discountType: DiscountKind;
  /** Percent (1-100) or reais, as the database holds them ("20.00"); null for a gift or combo. */
  discountValue: string | null;
  purchaseCents: number | null;
  avgTicketCents: number | null;
}

export interface Saving {
  /** What the discount is worth, in centavos. */
  savedCents: number;
  /** The amount the discount was computed on. */
  baseCents: number | null;
  /** "real" when the attendant typed the purchase, "estimated" when the average ticket stood in. */
  mode: ValueMode;
}

const toCents = (value: string): number => Math.round(Number(value) * 100);

export function computeSaving({ discountType, discountValue, purchaseCents, avgTicketCents }: SavingInput): Saving {
  const typed = purchaseCents !== null && purchaseCents > 0;
  const baseCents = typed ? purchaseCents : avgTicketCents && avgTicketCents > 0 ? avgTicketCents : null;
  const mode: ValueMode = typed ? "real" : "estimated";
  if (discountValue === null || baseCents === null || discountType === "gift" || discountType === "combo") return { savedCents: 0, baseCents, mode };
  if (discountType === "percent") return { savedCents: Math.round((baseCents * Number(discountValue)) / 100), baseCents, mode };
  return { savedCents: Math.min(toCents(discountValue), baseCents), baseCents, mode };
}

/** The purchase typed at the counter, in centavos: "R$ 1.234,56", "45,9", "12". Null for empty; "invalid" otherwise. */
export function parsePurchase(input: string): number | null | "invalid" {
  const raw = input.trim().replace(/R\$|\s/g, "");
  if (raw === "") return null;
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(raw)) return "invalid";
  const [integer = "0", fraction = ""] = raw.replace(/\./g, "").split(",");
  const cents = Number(integer) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : "invalid";
}
