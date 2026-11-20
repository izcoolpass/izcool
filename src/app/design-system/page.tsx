import { Gift, Image as ImageIcon, Receipt, Users } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { serverEnv } from "@/shared/infrastructure/env";
import { formatBrl } from "@/shared/domain/money";
import { Alert } from "@/shared/ui/alert";
import { Badge, CountBubble, STATUS_LABEL, SoonTag, StatusBadge, type KnownStatus } from "@/shared/ui/badge";
import { ButtonLink } from "@/shared/ui/button-link";
import { Card, CardHeader } from "@/shared/ui/card";
import { DataTable } from "@/shared/ui/data-table";
import { EmptyState, ProgressBar, Skeleton, Steps } from "@/shared/ui/feedback";
import { MemberCard } from "@/shared/ui/member-card";
import { PageHeader } from "@/shared/ui/navigation";
import { HighlightCard, Meter, StatCard, StatGrid } from "@/shared/ui/stats";
import { ButtonsDemo, ChoicesDemo, FieldsDemo, OverlaysDemo } from "./demos";

export const metadata: Metadata = { title: "Design system", robots: { index: false } };

const TYPE = ["headline-lg", "headline-md", "headline-sm", "title-md", "body-lg", "body-md", "label-md", "label-sm", "code-lg"] as const;
const SWATCHES = ["bg-brand", "bg-approved-fill", "bg-denied-fill", "bg-warning-dot", "bg-institution", "bg-foreground", "bg-muted", "bg-subtle"] as const;

type Row = { name: string; code: string; status: KnownStatus; saved: number };
const ROWS: Row[] = [
  { name: "Ana Beatriz Souza", code: "KNN-7F4K2", status: "active", saved: 12890 },
  { name: "Bruno Lima", code: "KNN-3H8QP", status: "suspended", saved: 0 },
  { name: "Carla Nogueira", code: "KNN-9MZ2X", status: "graduated", saved: 4550 },
];

/** Living showcase of src/shared/ui — local dev only (APP_ENV=local); 404 on every deployed environment. */
export default function DesignSystemPage() {
  if (serverEnv().APP_ENV !== "local") notFound();
  return (
    <main className="mx-auto flex max-w-(--container-content) flex-col gap-10 px-4 py-10 sm:px-8">
      <PageHeader eyebrow="Interno" title="Design system" description="Os componentes de src/shared/ui com os tokens do manual. Confira em 360, 390, 768 e 1440 px, no claro e no escuro." />

      <Card>
        <CardHeader title="Tipografia" />
        <div className="flex flex-col gap-3">
          {TYPE.map((t) => (
            <p key={t} className={`text-${t}`}>
              {t} — Carteirinha de estudante KNN-7F4K2
            </p>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="Cores semânticas" description="Status sempre com cor, ícone e texto." />
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {SWATCHES.map((s) => (
            <div key={s} className="flex flex-col gap-1 text-xs text-muted-foreground">
              <span className={`h-14 rounded-control ring-1 ring-border ${s}`} />
              {s.replace("bg-", "")}
            </div>
          ))}
        </div>
      </Card>

      <ButtonsDemo />
      <FieldsDemo />
      <ChoicesDemo />

      <Card>
        <CardHeader title="Selos e alertas" />
        <div className="flex flex-wrap gap-2">
          {(Object.keys(STATUS_LABEL) as KnownStatus[]).map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
          <Badge tone="info">Informativo</Badge>
          <CountBubble count={12} label="fotos na fila" />
          <SoonTag />
        </div>
        <div className="mt-4 flex flex-col gap-3">
          <Alert tone="warning" title="Sua foto ainda não foi aprovada.">
            Os descontos liberam assim que a escola aprovar. Isso costuma levar um dia útil.
          </Alert>
          <Alert tone="danger" title="Não foi possível salvar.">
            Confira sua conexão e tente de novo.
          </Alert>
        </div>
      </Card>

      <OverlaysDemo />

      <StatGrid>
        <StatCard label="Membros ativos" value="1.204" icon={<Users />} trend={{ direction: "up", text: "+8%" }} hint="vs. mês anterior" />
        <StatCard label="Validações" value="3.918" icon={<Receipt />} />
        <StatCard label="Fotos na fila" value="12" icon={<ImageIcon />} />
        <StatCard label="Benefícios ativos" value="37" icon={<Gift />} />
      </StatGrid>
      <HighlightCard label="Economia dos alunos em 2026" value={formatBrl(3840000)} description="Esse é o número que a escola mostra para as famílias." />
      <Meter label="Cartões usados do plano" value={148} max={200} />

      <DataTable
        caption="Alunos"
        columns={[
          { key: "code", header: "Código", cell: (r: Row) => <span className="font-mono text-[13px]">{r.code}</span> },
          { key: "status", header: "Status", cell: (r: Row) => <StatusBadge status={r.status} /> },
          { key: "saved", header: "Economia", align: "right", cell: (r: Row) => formatBrl(r.saved) },
        ]}
        rows={ROWS}
        rowKey={(r) => r.code}
        cardTitle={(r) => r.name}
      />

      <div className="grid gap-6 sm:grid-cols-2">
        <EmptyState icon={<Users />} title="Nenhum aluno ainda" reason="Cadastre um por um ou importe a planilha da secretaria." action={<ButtonLink href="/design-system">Importar planilha</ButtonLink>} />
        <Card className="flex flex-col gap-3">
          <Steps steps={[{ label: "Arquivo" }, { label: "Colunas" }, { label: "Revisão" }, { label: "Confirmar" }]} current={2} />
          <Skeleton className="w-3/4" />
          <Skeleton className="w-1/2" />
          <ProgressBar label="Importando" value={62} />
        </Card>
      </div>

      <div className="flex flex-wrap gap-6">
        {(["active", "photo_pending", "suspended"] as const).map((status) => (
          <MemberCard
            key={status}
            status={status}
            school={{ name: "KNN Idiomas", accentColor: "#c8102e" }}
            member={{ fullName: "Ana Beatriz Souza", roleLabel: "Aluna", memberCode: "KNN-7F4K2", maskedCpf: "***.982.247-**", validUntil: "31/12/2026" }}
          />
        ))}
      </div>
    </main>
  );
}
