import { csvDocument, decimalComma } from "@/shared/domain/csv";
import { ERASED_MEMBER_LABEL, MEMBER_KIND_LABEL, USE_STATUS_LABEL, type StoreUse } from "./types";

/** The most rows one export carries; the newest come first, so an older period is asked for with a shorter range. */
export const EXPORT_MAX_ROWS = 5000;

const money = (cents: number): string => decimalComma(cents / 100, 2);

/** "15/11/2026 14:30" in the school's time zone, whatever the server's. */
export function stampLabel(at: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("pt-BR", { timeZone, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

const HEADER = [
  "Data e hora", "Escola", "Código da carteirinha", "Tipo", "Benefício", "Atendente",
  "Compra (R$)", "Desconto (R$)", "Economia (R$)", "Situação", "Cortesia", "Motivo do cancelamento",
] as const;

/**
 * The store history as a spreadsheet (US9.2). The member code identifies the person; there is no CPF,
 * no name and no photo here, and an erased member (D58) reads "Cadastro apagado". When more rows
 * matched than the file may carry, a last line says so.
 */
export function storeHistoryCsv(rows: readonly StoreUse[], truncated: boolean): string {
  const lines = rows.map((u) => [
    stampLabel(u.at, u.timeZone), u.schoolName, u.memberCode ?? ERASED_MEMBER_LABEL, u.memberKind ? MEMBER_KIND_LABEL[u.memberKind] : "",
    u.benefitTitle ?? "", u.attendant, u.purchaseCents === null ? "" : money(u.purchaseCents), money(u.discountCents), money(u.savedCents),
    USE_STATUS_LABEL[u.status], u.courtesy ? "Sim" : "Não", u.cancelReason ?? "",
  ]);
  const notice = truncated ? [[`Lista cortada: aparecem só os ${EXPORT_MAX_ROWS} usos mais recentes. Escolha um período menor para ver o restante.`]] : [];
  return csvDocument([HEADER, ...lines, ...notice]);
}

/** "historico-loja-2026-10-17-a-2026-11-15.csv" */
export const storeHistoryFilename = (from: string, to: string): string => `historico-loja-${from}-a-${to}.csv`;
