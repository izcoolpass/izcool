import { z } from "zod";
import { parseCalendarDate } from "@/shared/domain/date";
import { parseMemberCode } from "@/shared/domain/member-code";
import { GUARDIAN_LIMIT, isUnder18, RELATIONSHIPS, type CardStatus } from "./guardianship";

/**
 * D136 — "Sou responsável por um aluno": a signed-in account asks, with the student's card code and
 * birth date, and the school decides. Pure rules: the input, the eligibility of a student for a
 * request, and the wording of each status. The database repeats the structural parts.
 */

export const REQUEST_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  pending: "Em análise",
  approved: "Aprovado",
  rejected: "Recusado",
  cancelled: "Cancelado",
};

/** The only answer the requester ever gets at submit time, matched or not (no oracle on codes or birth dates). */
export const CLAIM_SENT_MESSAGE = "Pedido enviado. Se os dados conferirem, a escola vai analisar e você recebe a resposta por e-mail.";

/** Requests of the last 90 days are listed on the account page. */
export const REQUEST_HISTORY_DAYS = 90;

export const REFUSAL_REASON_MIN = 10;
export const REFUSAL_REASON_MAX = 300;

export const claimGuardianInput = z.object({
  code: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const code = parseMemberCode(v);
      if (!code) ctx.addIssue({ code: "custom", message: "Informe o código da carteirinha do aluno, como ABC-9BGYH." });
      return code ?? z.NEVER;
    }),
  birthDate: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const date = parseCalendarDate(v);
      if (!date) ctx.addIssue({ code: "custom", message: "Informe a data de nascimento do aluno (dd/mm/aaaa)." });
      return date ?? z.NEVER;
    }),
  relationship: z.enum(RELATIONSHIPS, "Escolha o parentesco."),
});
export type ClaimGuardianInput = z.infer<typeof claimGuardianInput>;

export const decideGuardianRequestInput = z
  .object({
    requestId: z.uuid(),
    decision: z.enum(["approve", "reject"], "Escolha aprovar ou recusar."),
    reason: z.string().trim().max(REFUSAL_REASON_MAX, `Use até ${REFUSAL_REASON_MAX} caracteres.`),
  })
  .superRefine((value, ctx) => {
    if (value.decision === "reject" && value.reason.length < REFUSAL_REASON_MIN) {
      ctx.addIssue({ code: "custom", path: ["reason"], message: `Explique o motivo (mínimo ${REFUSAL_REASON_MIN} caracteres).` });
    }
  });
export type DecideGuardianRequestInput = z.infer<typeof decideGuardianRequestInput>;

export const cancelGuardianRequestInput = z.object({ requestId: z.uuid() });

/** What the database says about a student and a requester when a request is made or approved. */
export interface RequestFacts {
  kind: "student" | "employee" | "dependent";
  cardStatus: CardStatus;
  birthDate: string;
  /** The school calendar day, `YYYY-MM-DD`. */
  today: string;
  /** The student's own login is the requester. */
  isOwnCard: boolean;
  /** The requester already holds a live (invited or active) link to this student. */
  alreadyGuardian: boolean;
  /** Invited + active links of the student. Pending requests reserve nothing. */
  liveLinks: number;
}

export type RequestVerdict = "ok" | "not_a_student" | "inactive_card" | "adult" | "own_card" | "already_guardian" | "full";

/** The first rule a student or a requester fails; "ok" when the request may stand (and, later, be approved). */
export function checkRequest(facts: RequestFacts): RequestVerdict {
  if (facts.kind !== "student") return "not_a_student";
  if (facts.cardStatus !== "active" && facts.cardStatus !== "suspended") return "inactive_card";
  if (!isUnder18(facts.birthDate, facts.today)) return "adult";
  if (facts.isOwnCard) return "own_card";
  if (facts.alreadyGuardian) return "already_guardian";
  if (facts.liveLinks >= GUARDIAN_LIMIT) return "full";
  return "ok";
}

/** What the school reads when an approval is refused by a rule (the request stays pending so it can be refused with a reason). */
export const VERDICT_MESSAGE: Record<Exclude<RequestVerdict, "ok">, string> = {
  not_a_student: "Só carteirinha de aluno aceita responsável.",
  inactive_card: "A carteirinha do aluno não está ativa nem suspensa. Recuse o pedido explicando o motivo.",
  adult: "O aluno já tem 18 anos. Responsável só vale para menores de idade. Recuse o pedido explicando o motivo.",
  own_card: "Este pedido é da própria carteirinha do aluno. Recuse o pedido.",
  already_guardian: "Esta pessoa já é responsável por este aluno. Recuse o pedido explicando o motivo.",
  full: "Este aluno já tem 2 responsáveis. Remova um na ficha do aluno ou recuse o pedido.",
};
