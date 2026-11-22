import type { Metadata } from "next";
import { ButtonLink } from "@/shared/ui/button-link";
import { SystemPage } from "@/shared/ui/system-page";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NotFound() {
  return (
    <SystemPage
      zeca
      title="Não encontramos esta página"
      actions={
        <ButtonLink href="/escolher-perfil" size="lg" block>
          Ir para o meu início
        </ButtonLink>
      }
    >
      <p>O endereço pode ter mudado ou o conteúdo não está mais disponível.</p>
    </SystemPage>
  );
}
