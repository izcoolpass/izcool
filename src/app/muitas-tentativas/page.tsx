import { Hourglass } from "lucide-react";
import type { Metadata } from "next";
import { formatWait } from "@/modules/security";
import { ButtonLink } from "@/shared/ui/button-link";
import { SystemPage } from "@/shared/ui/system-page";

export const metadata: Metadata = { title: "Muitas tentativas" };

export default async function TooManyAttemptsPage({ searchParams }: PageProps<"/muitas-tentativas">) {
  const { espera } = await searchParams;
  const seconds = Math.min(Math.max(Number(typeof espera === "string" ? espera : 60) || 60, 1), 86_400);
  return (
    <SystemPage
      icon={<Hourglass />}
      tone="warning"
      title="Muitas tentativas seguidas"
      actions={
        <ButtonLink href="/login" variant="secondary" size="lg" block>
          Voltar para entrar
        </ButtonLink>
      }
    >
      <p>Por segurança, pausamos novas tentativas deste aparelho. Aguarde {formatWait(seconds)} e tente de novo.</p>
    </SystemPage>
  );
}
