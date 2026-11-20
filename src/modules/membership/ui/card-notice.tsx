import { Alert, type AlertTone } from "@/shared/ui/alert";
import { ButtonLink } from "@/shared/ui/button-link";
import type { CardState } from "../domain/card";

const NOTICE: Record<Exclude<CardState, "active">, { tone: AlertTone; title: string; body: string; photoAction?: string }> = {
  photo_missing: {
    tone: "info",
    title: "Envie sua foto para usar os descontos",
    body: "O atendente confere a foto no balcão. Depois que a escola aprovar, a carteirinha fica liberada.",
    photoAction: "Enviar foto",
  },
  photo_pending: {
    tone: "warning",
    title: "Sua foto está com a escola",
    body: "Os descontos ficam liberados assim que a escola aprovar a foto. A resposta aparece aqui.",
  },
  photo_rejected: {
    tone: "danger",
    title: "A escola recusou sua foto",
    body: "Veja o motivo e como tirar a foto certa, e envie outra.",
    photoAction: "Ver motivo e enviar outra",
  },
  suspended: { tone: "warning", title: "Carteirinha suspensa", body: "Os descontos estão pausados. Fale com a escola para saber o motivo." },
  expired: { tone: "danger", title: "Carteirinha vencida", body: "A validade terminou. Fale com a escola para renovar." },
  cancelled: { tone: "neutral", title: "Carteirinha cancelada", body: "Esta carteirinha não dá mais acesso aos descontos." },
  graduated: { tone: "neutral", title: "Carteirinha encerrada", body: "O curso terminou, então a carteirinha não dá mais acesso aos descontos." },
  dismissed: { tone: "neutral", title: "Carteirinha encerrada", body: "O vínculo com a escola terminou, então a carteirinha não dá mais acesso aos descontos." },
};

/** What the card's state means for the member, and the next step when there is one (D89). */
export function CardNotice({ state }: { state: CardState }) {
  if (state === "active") return null;
  const n = NOTICE[state];
  return (
    <Alert
      tone={n.tone}
      title={n.title}
      action={n.photoAction ? <ButtonLink href="/carteirinha/foto" size="sm">{n.photoAction}</ButtonLink> : undefined}
    >
      {n.body}
    </Alert>
  );
}
