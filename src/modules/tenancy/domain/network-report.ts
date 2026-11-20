import { z } from "zod";
import { decimalStringToCents } from "@/shared/domain/money";
import { activationRatio } from "./network-health";

/**
 * Network panel views (D94): the period applied to validations and savings, the metric units are
 * compared by, and the CSV report. Pure; the read model supplies the counts.
 */

/** "Este mês" starts at midnight on the 1st in this zone (the product's default, as DEFAULT_TIME_ZONE). */
export const REPORT_TIME_ZONE = "America/Sao_Paulo";

export const NETWORK_PERIODS = {
  "7d": { label: "7 dias", days: 7 },
  "30d": { label: "30 dias", days: 30 },
  "90d": { label: "90 dias", days: 90 },
  mes: { label: "Este mês", days: null },
} as const;
export type NetworkPeriod = keyof typeof NETWORK_PERIODS;

export const COMPARE_METRICS = {
  ativacao: "Ativação",
  validacoes: "Validações",
  economia: "Economia",
  uso: "Uso do plano",
} as const;
export type CompareMetric = keyof typeof COMPARE_METRICS;

const periodKeys = Object.keys(NETWORK_PERIODS) as [NetworkPeriod, ...NetworkPeriod[]];
const metricKeys = Object.keys(COMPARE_METRICS) as [CompareMetric, ...CompareMetric[]];

/** URL query of the network panel; anything unknown falls back to the default view. */
export const networkViewQuery = z.object({
  periodo: z.enum(periodKeys).catch("30d"),
  comparar: z.enum(metricKeys).catch("ativacao"),
});
export type NetworkView = z.infer<typeof networkViewQuery>;

/** "nos últimos 30 dias" / "neste mês" — for labels such as "Validações (…)". */
export function periodPhrase(period: NetworkPeriod): string {
  return period === "mes" ? "neste mês" : `nos últimos ${NETWORK_PERIODS[period].days} dias`;
}

/** What the comparison needs of a unit. */
export interface ComparableUnit {
  id: string;
  name: string;
  members: number;
  memberLimit: number;
  activated: number;
  redemptions: number;
  /** Decimal string in reais, as the database sums it. */
  savings: string;
}

/** The metric as a number: a ratio (0–1) for activation and plan use, a count, or cents. */
export function metricValue(unit: ComparableUnit, metric: CompareMetric): number {
  switch (metric) {
    case "ativacao":
      return activationRatio(unit);
    case "uso":
      return unit.memberLimit > 0 ? unit.members / unit.memberLimit : 0;
    case "validacoes":
      return unit.redemptions;
    case "economia":
      return decimalStringToCents(unit.savings);
  }
}

export interface ComparisonRow {
  id: string;
  name: string;
  value: number;
  /** Share of the bar: value against the best unit (ratios against 100%). */
  share: number;
}

/**
 * Units ranked by the metric, best first (ties by name), and the network figure: for ratios the
 * whole network's ratio (not the mean of the units' ratios), for counts and money the mean per unit.
 */
export function compareUnits(units: readonly ComparableUnit[], metric: CompareMetric): { rows: ComparisonRow[]; network: number } {
  const isRatio = metric === "ativacao" || metric === "uso";
  const values = units.map((u) => ({ id: u.id, name: u.name, value: metricValue(u, metric) }));
  const top = isRatio ? 1 : Math.max(0, ...values.map((v) => v.value));
  const rows = values
    .map((v) => ({ ...v, share: top > 0 ? Math.min(1, v.value / top) : 0 }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "pt-BR"));
  const sum = (pick: (u: ComparableUnit) => number) => units.reduce((acc, u) => acc + pick(u), 0);
  let network = 0;
  if (metric === "ativacao") network = activationRatio({ members: sum((u) => u.members), activated: sum((u) => u.activated) });
  else if (metric === "uso") network = sum((u) => u.memberLimit) > 0 ? sum((u) => u.members) / sum((u) => u.memberLimit) : 0;
  else if (units.length > 0) network = values.reduce((acc, v) => acc + v.value, 0) / units.length;
  return { rows, network };
}
