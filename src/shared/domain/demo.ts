/**
 * D121: the sales demo. Pure data and copy shared by the login screen, the use cases and the guards.
 * The password derivation lives in `shared/infrastructure/crypto/demo-login.ts` (it needs node:crypto).
 */
import { z } from "zod";

export const DEMO_PERSONAS = [
  { key: "aluno", email: "aluno@demo.izcool.com.br", label: "Aluno" },
  { key: "coordenacao", email: "coordenacao@demo.izcool.com.br", label: "Coordenação" },
  { key: "secretaria", email: "secretaria@demo.izcool.com.br", label: "Secretaria" },
  { key: "loja", email: "loja@demo.izcool.com.br", label: "Loja parceira" },
  { key: "rede", email: "rede@demo.izcool.com.br", label: "Rede de escolas" },
] as const;

export type DemoPersona = (typeof DEMO_PERSONAS)[number]["key"];

/** Derived from DEMO_PERSONAS so the accepted keys can never drift from the list. */
export const demoPersonaSchema = z.enum(DEMO_PERSONAS.map((persona) => persona.key) as [DemoPersona, ...DemoPersona[]]);

/** The e-mail of a persona, or null for an unknown key. The client only ever sends the key. */
export function demoPersonaEmail(key: string): string | null {
  return DEMO_PERSONAS.find((persona) => persona.key === key)?.email ?? null;
}

export const DEMO_EMAIL_DOMAIN = "demo.izcool.com.br";
export const DEMO_EMAIL_ONLY = "Na demonstração, use um e-mail @demo.izcool.com.br.";

/**
 * D121: in demo mode every account must be fictitious, or the nightly reset (which refuses a database
 * with a real account) would stop forever. Call it with the already normalized (trimmed) address.
 */
export function isDemoEmail(email: string): boolean {
  const value = email.trim().toLowerCase();
  const at = value.indexOf("@");
  return at > 0 && at === value.lastIndexOf("@") && value.slice(at + 1) === DEMO_EMAIL_DOMAIN;
}

export const DEMO_BANNER_TEXT = "Demonstração: dados fictícios, recriados toda noite.";
export const DEMO_LOGIN_HINT = "Escolha um perfil para conhecer o Izcool pass.";
export const DEMO_LOGIN_FAILED = "Não foi possível entrar na demonstração agora. Tente de novo em alguns minutos.";
export const DEMO_NO_EMAIL = "Na demonstração, e-mails não são enviados.";
export const DEMO_NO_PASSWORD_CHANGE = "Na demonstração, a senha não pode ser trocada.";
export const DEMO_NO_UPLOAD = "Na demonstração, o envio de fotos e logos está desligado.";

/** D122: the attendant PIN of the demo store and the fixed cards that show every counter verdict. */
export const DEMO_COUNTER_PIN = "4826";
export const DEMO_PIN_NOTE = `PIN da demonstração: ${DEMO_COUNTER_PIN}`;

export interface DemoCounterCase {
  key: string;
  label: string;
  cpf: string;
  expected: string;
}

export const DEMO_COUNTER_CASES: readonly DemoCounterCase[] = [
  { key: "aceitar", label: "Pode aceitar", cpf: "123.456.789-09", expected: "Pode aceitar" },
  { key: "cancelada", label: "Não aceitar (matrícula cancelada)", cpf: "987.654.321-00", expected: "Não aceitar" },
  { key: "vencida", label: "Cortesia (carteirinha vencida)", cpf: "111.444.777-35", expected: "Cortesia" },
  { key: "suspenso", label: "Cortesia (aluno suspenso)", cpf: "222.333.444-05", expected: "Cortesia" },
  { key: "limite", label: "Limite atingido hoje", cpf: "333.444.555-08", expected: "Limite atingido" },
  { key: "foto", label: "Foto pendente", cpf: "444.555.666-19", expected: "Foto pendente" },
  { key: "aniversario", label: "Aniversário", cpf: "555.666.777-20", expected: "Aniversário" },
  { key: "primeira", label: "Primeira visita", cpf: "666.777.888-30", expected: "Primeira visita" },
];
