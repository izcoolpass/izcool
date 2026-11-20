import { csvDocument, decimalComma as decimal } from "@/shared/domain/csv";
import { decimalStringToCents } from "@/shared/domain/money";
import { activationRatio } from "./network-health";
import { NETWORK_PERIODS, type NetworkPeriod } from "./network-report";
import { SCHOOL_STATUS_LABEL, type SchoolStatus } from "./school";

/** What one line of the network report needs (a NetworkSchool, without the read model's import). */
export interface ReportUnit {
  name: string;
  city: string | null;
  state: string | null;
  status: SchoolStatus;
  members: number;
  memberLimit: number;
  activated: number;
  redemptions: number;
  savings: string;
  photosPending: number;
  stalePhotos: number;
  activePartners: number;
}

const percent = (ratio: number) => decimal(ratio * 100, 1);

/**
 * The network report (D94): one line per unit, numbers with a decimal comma, UTF-8 with BOM so
 * Excel opens accents correctly. Counts only — no member data.
 */
export function networkReportCsv(units: readonly ReportUnit[], period: NetworkPeriod): string {
  const span = NETWORK_PERIODS[period].label.toLowerCase();
  const header = [
    "Unidade", "Cidade", "UF", "Situação", "Carteirinhas ativas", "Limite do plano", "Uso do plano (%)",
    "Contas ativadas", "Ativação (%)", `Validações (${span})`, `Economia em R$ (${span})`, "Fotos na fila", "Fotos há mais de 48 h", "Lojas parceiras ativas",
  ];
  const lines = units.map((u) => [
    u.name, u.city ?? "", u.state ?? "", SCHOOL_STATUS_LABEL[u.status], u.members, u.memberLimit,
    percent(u.memberLimit > 0 ? u.members / u.memberLimit : 0), u.activated, percent(activationRatio(u)),
    u.redemptions, decimal(decimalStringToCents(u.savings) / 100, 2), u.photosPending, u.stalePhotos, u.activePartners,
  ]);
  return csvDocument([header, ...lines]);
}
