/**
 * Legal texts accepted on first access (D42). Versioned with the code because a consent stores the
 * HASH of the exact text: "the terms on the website" proves nothing six months later.
 * Edited a text? Bump its `version` — the new hash is registered and acceptance is asked again.
 * The cascade-suspension clause (PRD §4.5) is intentionally explicit.
 *
 * DRAFT wording carried over from the v2 pilot — to be reviewed by the operator's legal counsel.
 */
export const LEGAL_DOCUMENTS = {
  termos_uso: {
    title: "Termos de Uso",
    version: "2026-11-22",
    text: [
      "A carteirinha digital é pessoal e intransferível. O uso do benefício exige a apresentação do código de membro ou do CPF no balcão do parceiro, com conferência da foto pelo atendente.",
      "A foto enviada é usada exclusivamente para essa conferência e passa por aprovação da escola. Enquanto não houver foto aprovada, o benefício não é liberado.",
      "Suspensão em cascata: se a matrícula do titular for suspensa ou cancelada, todos os dependentes vinculados a ele são suspensos junto, inclusive os de vagas pagas, sem devolução dos valores já cobrados.",
      "O desconto é concedido pelo parceiro, não pela Izcool pass. Regras, horários e limites de uso são definidos por cada parceiro e podem mudar.",
    ],
  },
  privacidade: {
    title: "Política de Privacidade",
    version: "2026-09-28",
    text: [
      "Coletamos nome, CPF, data de nascimento, contato e foto para emitir a carteirinha e permitir a validação do benefício no balcão.",
      "O parceiro nunca recebe a base de alunos e o sistema jamais devolve um CPF: o atendente digita o identificador e recebe apenas aprovado ou negado, com nome, foto e data de nascimento para conferência. No histórico do parceiro, o CPF aparece mascarado.",
      "Cada validação é registrada — data, hora, parceiro e benefício — e esse registro é compartilhado com a sua escola e com o parceiro em que foi usado, em relatórios de uso.",
      "Quando o vínculo com a escola termina, seus dados pessoais são apagados em até 12 meses. O histórico de validações permanece sem identificar você.",
      "Você pode pedir correção dos seus dados à escola a qualquer momento.",
    ],
  },
} as const;

export type LegalDocumentType = keyof typeof LEGAL_DOCUMENTS;

/** Documents accepted when an account is activated. */
export const ACTIVATION_DOCUMENTS: readonly LegalDocumentType[] = ["termos_uso", "privacidade"];

/** Canonical body that is hashed: paragraphs joined by blank lines. */
export function legalBody(type: LegalDocumentType): string {
  return LEGAL_DOCUMENTS[type].text.join("\n\n");
}
