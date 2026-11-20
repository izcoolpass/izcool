import "server-only";
import { maskCpf } from "@/shared/domain/cpf";
import { decrypt, digest, encrypt } from "@/shared/infrastructure/crypto/pii";
import { serverEnv } from "@/shared/infrastructure/env";
import { log } from "@/shared/infrastructure/logger";
import type { CpfProtector, RequestedValueSealer } from "../application/ports";

/** AAD binds the ciphertext to its column: a sealed CPF moved elsewhere will not decrypt (D72). */
export const MEMBER_CPF_AAD = "members.cpf";

export const cpfProtector: CpfProtector = {
  digest: (cpf) => digest(cpf, serverEnv().PII_HMAC_KEY, "cpf"),
  seal: (cpf) => encrypt(cpf, serverEnv().PII_KEYS, serverEnv().PII_ACTIVE_KID, MEMBER_CPF_AAD),
  open: (sealed) => decrypt(sealed, serverEnv().PII_KEYS, MEMBER_CPF_AAD),
};

/**
 * Opens a sealed member CPF only to mask it on the server: screens receive ***.456.789-** and never
 * the full number. A value that fails to open (unknown key, tampered) is logged without content.
 */
export function maskedCpfOf(sealed: string): string {
  try {
    return maskCpf(decrypt(sealed, serverEnv().PII_KEYS, MEMBER_CPF_AAD));
  } catch (error) {
    log.warn("member cpf did not decrypt", { reason: error instanceof Error ? error.message : "unknown" });
    return maskCpf("");
  }
}

/** AAD for the value a member asked for in a correction request (a name or a CPF, D72). */
export const REQUESTED_VALUE_AAD = "change_requests.requested_value";

export const requestedValueSealer: RequestedValueSealer = {
  seal: (value) => encrypt(value, serverEnv().PII_KEYS, serverEnv().PII_ACTIVE_KID, REQUESTED_VALUE_AAD),
  open: (sealed) => decrypt(sealed, serverEnv().PII_KEYS, REQUESTED_VALUE_AAD),
};
