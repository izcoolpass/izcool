export type EnrollStep = "codes" | "scan" | "active" | "start";

/**
 * Which screen the enrollment flow shows. The order is the point: once the first code verifies, the
 * server re-renders the page with the factor already active (and the session aal2) INSIDE the same
 * action response, so `alreadyActive` flips to true before the client has stored the recovery codes.
 * The codes and the scan step therefore win over `alreadyActive`, or the codes would be lost for good.
 */
export function enrollStep({ hasCodes, hasQr, alreadyActive }: { hasCodes: boolean; hasQr: boolean; alreadyActive: boolean }): EnrollStep {
  if (hasCodes) return "codes";
  if (hasQr) return "scan";
  return alreadyActive ? "active" : "start";
}
