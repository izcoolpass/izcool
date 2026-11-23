import { parseLegalText } from "./light-format";

export const TITLE_MIN = 3;
export const TITLE_MAX = 120;
export const BODY_MAX = 60000;
export const MAX_DAYS_AHEAD = 365;
const TIME_ZONE = "America/Sao_Paulo";

/** Line endings normalised and the ends trimmed: this exact string is stored and hashed. */
export function normalizeBody(raw: string): string {
  return raw.replace(/\r\n?/g, "\n").trim();
}

/** Today's date (`YYYY-MM-DD`) in America/Sao_Paulo. */
export function saoPauloToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface PublishDraft {
  title: string;
  body: string;
  effectiveOn: string;
}

export interface ValidPublish extends PublishDraft {
  /** The effective date is today: the version takes effect right away. */
  immediate: boolean;
}

export type PublishCheck = { ok: true; value: ValidPublish } | { ok: false; fields: Record<string, string[]> };

/** Publish rules: a title, a non-empty body that parses, a date from today up to 365 days ahead (America/Sao_Paulo). */
export function validatePublish(input: PublishDraft, now: Date): PublishCheck {
  const fields: Record<string, string[]> = {};
  const title = input.title.trim();
  const body = normalizeBody(input.body);
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) fields.title = [`O título precisa ter de ${TITLE_MIN} a ${TITLE_MAX} caracteres.`];
  if (body.includes("\u0000")) fields.body = ["O texto tem um caractere inválido."];
  else if (body.length === 0 || parseLegalText(body).length === 0) fields.body = ["Escreva o texto do documento."];
  else if (body.length > BODY_MAX) fields.body = ["O texto passou do tamanho máximo."];
  const today = saoPauloToday(now);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveOn) || Number.isNaN(Date.parse(`${input.effectiveOn}T12:00:00Z`))) {
    fields.effectiveOn = ["Informe uma data válida."];
  } else if (input.effectiveOn < today) fields.effectiveOn = ["A data não pode ser anterior a hoje."];
  else if (input.effectiveOn > addDays(today, MAX_DAYS_AHEAD)) fields.effectiveOn = [`A data pode ser até ${MAX_DAYS_AHEAD} dias à frente.`];
  if (Object.keys(fields).length > 0) return { ok: false, fields };
  return { ok: true, value: { title, body, effectiveOn: input.effectiveOn, immediate: input.effectiveOn === today } };
}
