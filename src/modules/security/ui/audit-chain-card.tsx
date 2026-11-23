import type { ReactNode } from "react";
import { Alert } from "@/shared/ui/alert";
import { formatDateTimeShort } from "@/shared/ui/format";
import type { AuditChainStatus } from "../application/audit-chain";

const MEANING = "Cada registro de auditoria guarda uma impressão digital do anterior. Se alguém alterasse ou apagasse um registro, a corrente quebraria neste ponto.";

function Item({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="font-semibold">{title}</p>
      {children}
    </div>
  );
}

/** What a broken chain means and what to do, for someone who is not a database person. */
function BrokenDetails({ seq }: { seq: string }) {
  return (
    <>
      <Item title="Como a conferência funciona">
        <p>Cada registro guarda uma impressão digital (hash) calculada com o próprio conteúdo e com a impressão do registro anterior. A conferência refaz essas contas do mais antigo ao mais novo e para no primeiro registro que não bate: o de número {seq}.</p>
      </Item>
      <Item title="O que isso pode significar">
        <ul className="list-disc pl-5">
          <li>Um registro foi alterado ou apagado. É o caso grave, que esta conferência existe para pegar.</li>
          <li>O banco foi zerado ou restaurado, ou registros antigos foram removidos sem marcar um novo ponto de partida. É comum em ambiente de teste e não indica adulteração.</li>
          <li>Uma falha ao gravar o registro {seq}.</li>
        </ul>
      </Item>
      <Item title="O que fazer">
        <ol className="list-decimal pl-5">
          <li>Em produção, não apague nem edite nada. Anote o número do registro e a hora da conferência.</li>
          <li>Abra Segurança e veja se há eventos críticos perto da data do registro {seq}.</li>
          <li>Se o banco foi restaurado ou zerado de propósito, o alerta é esperado: um novo ponto de partida resolve. Fale com quem cuida do banco.</li>
          <li>Se ninguém mexeu no banco, trate como incidente de segurança.</li>
        </ol>
      </Item>
    </>
  );
}

/** The audit chain check as an alert: approved when intact, denied with the first broken record otherwise; null = could not check. */
export function AuditChainCard({ status, action }: { status: AuditChainStatus | null; action?: ReactNode }) {
  if (!status) {
    return (
      <Alert
        tone="warning"
        title="Cadeia não verificada"
        action={action}
        details={<p>A conferência lê todos os registros da auditoria e pode falhar por tempo esgotado ou por falha de conexão com o banco. Isso não indica problema nos registros. Use o botão Conferir agora de novo; se continuar, veja os erros do servidor em Segurança.</p>}
      >
        Não foi possível conferir a corrente de auditoria agora. Tente de novo em instantes.
      </Alert>
    );
  }
  const checked = `Conferida em ${formatDateTimeShort(status.checkedAt)}.`;
  return (
    <Alert
      tone={status.intact ? "success" : "danger"}
      title={status.intact ? "Cadeia íntegra" : `Cadeia quebrada no registro ${status.brokenAtSeq}`}
      details={status.intact ? undefined : <BrokenDetails seq={String(status.brokenAtSeq)} />}
      action={action}
    >
      <p>{MEANING}</p>
      <p className="tabular text-label-sm">{checked}</p>
    </Alert>
  );
}
