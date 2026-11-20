import "server-only";
import { digest } from "@/shared/infrastructure/crypto/pii";
import { serverEnv } from "@/shared/infrastructure/env";
import type { CounterTarget } from "../domain/identifier";

/**
 * The counter's HMACs, in one place. Two of them look at the same CPF and MUST differ:
 * - `cpf` is the members' own digest (domain "cpf", as membership writes `members.cpf_digest`): used only to search members.
 * - `input` (domain "counter_input") is what the attempts log keeps, so that log cannot be joined to members.
 */
export const counterDigests = {
  // The same HMAC the attendant's PIN was stored with (partners wiring): store id, then PIN.
  pin: (partnerId: string, pin: string): string => digest(`${partnerId}:${pin}`, serverEnv().PII_HMAC_KEY, "pin"),
  input: (target: CounterTarget): string => digest(target.kind === "cpf" ? target.cpf : target.code, serverEnv().PII_HMAC_KEY, "counter_input"),
  cpf: (cpf: string): string => digest(cpf, serverEnv().PII_HMAC_KEY, "cpf"),
} as const;
