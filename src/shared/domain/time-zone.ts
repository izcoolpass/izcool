/** IANA zone of a Brazilian state (UF). Only the states off Brasília time are listed. Pure. */
const ZONE_BY_UF: Readonly<Record<string, string>> = {
  AM: "America/Manaus",
  RR: "America/Boa_Vista",
  RO: "America/Porto_Velho",
  AC: "America/Rio_Branco",
  MT: "America/Cuiaba",
  MS: "America/Campo_Grande",
};

export const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

/** The zone for a UF, case-insensitive; Brasília time for every other (or unknown) value. */
export const timeZoneForUf = (uf: string | null | undefined): string => ZONE_BY_UF[(uf ?? "").trim().toUpperCase()] ?? DEFAULT_TIME_ZONE;
