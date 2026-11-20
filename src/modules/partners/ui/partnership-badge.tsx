import { Badge, type BadgeTone } from "@/shared/ui/badge";
import type { PartnershipStatusName } from "../application/ports";
import type { StoreStatusName } from "../application/read-models";

type State = "active" | "waiting_store" | "paused" | "ended" | "blocked";

/** The parceria's status combined with the store's (as on the network panel, D96). */
export function stateOf(partnership: PartnershipStatusName, store: StoreStatusName): State {
  if (partnership === "ended") return "ended";
  if (store === "blocked") return "blocked";
  if (partnership === "pending" || store === "pending") return "waiting_store";
  if (partnership === "paused" || store === "paused") return "paused";
  return "active";
}

const STATE: Record<State, { text: string; tone: BadgeTone }> = {
  active: { text: "Ativa", tone: "success" },
  waiting_store: { text: "Aguardando a loja", tone: "warning" },
  paused: { text: "Pausada", tone: "warning" },
  ended: { text: "Encerrada", tone: "neutral" },
  blocked: { text: "Loja bloqueada", tone: "danger" },
};

export function PartnershipBadge({ partnership, store = "active", school = false }: { partnership: PartnershipStatusName; store?: StoreStatusName; school?: boolean }) {
  const state = stateOf(partnership, store);
  // The store sees its own pending parceria as an invitation waiting for ITS answer.
  const text = !school && state === "waiting_store" ? "Convite para aceitar" : STATE[state].text;
  return <Badge tone={STATE[state].tone}>{text}</Badge>;
}
