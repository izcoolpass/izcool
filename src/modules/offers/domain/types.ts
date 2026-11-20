/** Offers (E7, D103). Values mirror the Postgres enums; only four offer types can be created for now. */

export const OFFER_TYPES = ["permanente", "relampago", "aniversario", "primeira_visita"] as const;
export type OfferType = (typeof OFFER_TYPES)[number];

export const OFFER_TYPE_LABEL: Record<OfferType, string> = {
  permanente: "Permanente",
  relampago: "Relâmpago",
  aniversario: "Aniversariante",
  primeira_visita: "Primeira visita",
};

export const OFFER_TYPE_HELP: Record<OfferType, string> = {
  permanente: "Vale sempre, dentro dos dias e horários que a loja definir.",
  relampago: "Vale só numa janela curta de datas, de até 14 dias.",
  aniversario: "Vale no mês de aniversário de quem tem a carteirinha, uma vez por ano.",
  primeira_visita: "Vale só para quem nunca usou nenhum benefício desta loja, uma vez.",
};

export const DISCOUNT_TYPES = ["percent", "fixed", "gift", "combo"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];
export const DISCOUNT_TYPE_LABEL: Record<DiscountType, string> = {
  percent: "Percentual (%)",
  fixed: "Valor em reais (R$)",
  gift: "Brinde",
  combo: "Combo",
};

export const AUDIENCES = ["todos", "alunos", "funcionarios"] as const;
export type Audience = (typeof AUDIENCES)[number];
export const AUDIENCE_LABEL: Record<Audience, string> = {
  todos: "Alunos, dependentes e funcionários",
  alunos: "Alunos e dependentes",
  funcionarios: "Funcionários",
};

export const LIMIT_RULES = ["unlimited", "per_day", "per_week", "per_month", "per_semester", "per_year", "once_ever", "cooldown", "total_pool"] as const;
export type LimitRule = (typeof LIMIT_RULES)[number];
export const LIMIT_RULE_LABEL: Record<LimitRule, string> = {
  unlimited: "Sem limite",
  per_day: "Por dia",
  per_week: "Por semana",
  per_month: "Por mês",
  per_semester: "Por semestre",
  per_year: "Por ano",
  once_ever: "Uma única vez",
  cooldown: "Intervalo entre usos",
  total_pool: "Estoque total",
};

export const LIMIT_SCOPES = ["member", "family"] as const;
export type LimitScope = (typeof LIMIT_SCOPES)[number];
export const LIMIT_SCOPE_LABEL: Record<LimitScope, string> = { member: "Por pessoa", family: "Por família" };

export const BENEFIT_STATUSES = ["draft", "active", "paused", "archived"] as const;
export type BenefitStatus = (typeof BENEFIT_STATUSES)[number];
export const REVIEW_STATUSES = ["pending", "approved", "rejected"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

/** 0 = Sunday … 6 = Saturday: the order of `Date#getDay` and of the DB check. */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
export const WEEKDAY_LONG = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;

/** The longest flash window (DB trigger `flash_too_long`). */
export const FLASH_MAX_DAYS = 14;
