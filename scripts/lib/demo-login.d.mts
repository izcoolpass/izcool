// Types for ./demo-login.mjs (D121 contract shared with the app).
export declare const DEMO_EMAIL_DOMAIN: "demo.izcool.com.br";
export declare const DEMO_PERSONAS: {
  aluno: string;
  coordenacao: string;
  secretaria: string;
  loja: string;
  rede: string;
};
export declare function demoPassword(secret: string, email: string): string;
