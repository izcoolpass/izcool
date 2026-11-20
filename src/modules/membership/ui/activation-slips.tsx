import type { IssuedCode } from "../application/activation-codes";

/**
 * Stitch 13 — cut-out slips, 2 per row on A4. Only this sheet reaches the paper (`.print-sheet`,
 * globals.css). No QR code: activation always asks for the code AND the CPF and birth date (US2.3).
 */
export function ActivationSlips({ codes, schoolName, brandName, activateUrl, validDays }: {
  codes: readonly IssuedCode[];
  schoolName: string;
  brandName: string;
  activateUrl: string;
  validDays: number;
}) {
  return (
    <section aria-label="Filipetas para impressão" className="print-sheet grid gap-0 rounded-card border border-border bg-card sm:grid-cols-2 print:grid-cols-2 print:rounded-none print:border-0">
      {codes.map((c) => (
        <article key={c.memberId} className="flex break-inside-avoid flex-col gap-3 border border-dashed border-border-strong p-5">
          <header className="flex items-baseline justify-between gap-2 text-label-sm">
            <span className="font-bold text-brand-text">{brandName}</span>
            <span className="truncate text-muted-foreground">{schoolName}</span>
          </header>
          <div>
            <p className="text-label-sm uppercase text-muted-foreground">Primeiro acesso à carteirinha</p>
            <p className="font-semibold">{c.fullName}</p>
            <p className="tabular text-body-md text-muted-foreground">
              {c.memberCode}
              {c.detail ? ` · ${c.detail}` : ""}
            </p>
          </div>
          <p className="rounded-control bg-muted px-4 py-3">
            <span className="block text-label-sm uppercase text-muted-foreground">Código de ativação</span>
            <span className="text-code-lg text-brand-text">{c.code}</span>
          </p>
          <ol className="list-decimal pl-5 text-body-md text-muted-foreground">
            <li>Acesse {activateUrl}</li>
            <li>Informe este código, seu CPF e sua data de nascimento</li>
            <li>Confirme pelo link que chega no seu e-mail</li>
          </ol>
          <p className="text-label-sm text-muted-foreground">Válido por {validDays} dias e uma única vez. Não compartilhe.</p>
        </article>
      ))}
    </section>
  );
}
