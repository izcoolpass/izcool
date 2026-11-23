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

/** Under a guardian profile (D134) the photo notices name the child instead of "sua foto". */
const WARD_TITLE: Partial<Record<Exclude<CardState, "active">, (ward: string) => string>> = {
  photo_missing: (w) => `Envie a foto de ${w} para usar os descontos`,
  photo_pending: (w) => `A foto de ${w} está com a escola`,
  photo_rejected: (w) => `A escola recusou a foto de ${w}`,
};

/** What the card's state means for the member, and the next step when there is one (D89). `ward`: the child's first name for a guardian. */
export function CardNotice({ state, ward = null }: { state: CardState; ward?: string | null }) {
  if (state === "active") return null;
  const base = NOTICE[state];
  const wardTitle = ward ? WARD_TITLE[state] : undefined;
  const n = wardTitle && ward ? { ...base, title: wardTitle(ward) } : base;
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
