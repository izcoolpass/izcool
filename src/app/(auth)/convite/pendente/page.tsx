import type { Metadata } from "next";
import { AuthHeading } from "@/modules/identity";
import { ButtonLink } from "@/shared/ui/button-link";

export const metadata: Metadata = { title: "Convite" };

export default function InvitePendingPage() {
  return (
    <>
      <AuthHeading
        title="Seu convite precisa de um link novo"
        description="Links de convite valem por 30 minutos e só podem ser usados uma vez. Peça um novo com o mesmo e-mail que recebeu o convite."
      />
      <ButtonLink href="/esqueci-senha" size="lg" block>
        Receber um novo link
      </ButtonLink>
      <ButtonLink href="/login" variant="secondary" size="lg" block>
        Já tenho senha
      </ButtonLink>
    </>
  );
}
