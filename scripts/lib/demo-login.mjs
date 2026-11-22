// Shared contract between the demo seed and the app's demo login buttons (D121).
// The app derives the same password from DEMO_LOGIN_SECRET at login time, so nothing fixed lives in
// the code (V06). Any change here must be mirrored byte for byte in the app.
import { createHmac } from "node:crypto";

export const DEMO_EMAIL_DOMAIN = "demo.izcool.com.br";

export const DEMO_PERSONAS = {
  aluno: `aluno@${DEMO_EMAIL_DOMAIN}`,
  coordenacao: `coordenacao@${DEMO_EMAIL_DOMAIN}`,
  secretaria: `secretaria@${DEMO_EMAIL_DOMAIN}`,
  loja: `loja@${DEMO_EMAIL_DOMAIN}`,
  rede: `rede@${DEMO_EMAIL_DOMAIN}`,
};

/** "Dz" + first 32 chars of base64url(HMAC-SHA256(secret, "izcool-demo-login\0" + email)) + "9". */
export function demoPassword(secret, email) {
  const mac = createHmac("sha256", Buffer.from(secret, "utf8")).update(`izcool-demo-login\u0000${email}`, "utf8").digest("base64url");
  return `Dz${mac.slice(0, 32)}9`;
}
