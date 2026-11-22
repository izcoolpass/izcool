import type { SitePage } from "./links";

/** Title and description of each page, taken from the page's own copy. Pure, so the SEO text is tested. */
export const PAGE_META: Record<SitePage, { title: string; description: string }> = {
  "/": {
    title: "izcool pass: a sua escola abre portas no bairro",
    description: "Os alunos mostram a carteirinha digital da escola nas lojas perto dela. A escola escolhe as lojas, e a loja confere o aluno no balcão.",
  },
  "/escolas": {
    title: "Para escolas | izcool pass",
    description: "O Izcool pass entrega a carteirinha digital dos alunos e uma rede própria de lojas parceiras, com um painel para a escola cuidar de tudo.",
  },
  "/lojas": {
    title: "Para lojas | izcool pass",
    description: "A loja entra por convite da escola, cria os benefícios e confere o aluno com o CPF ou o código, sem leitor de QR code.",
  },
  "/alunos": {
    title: "Para alunos e famílias | izcool pass",
    description: "Ative com o código que a escola entregou, envie a sua foto e use os benefícios das lojas perto da escola.",
  },
  "/seguranca": {
    title: "Segurança e privacidade | izcool pass",
    description: "Muitos alunos são menores de idade. O Izcool pass guarda só o que precisa e mostra cada dado só a quem precisa dele.",
  },
  "/contato": {
    title: "Fale com a gente | izcool pass",
    description: "Conte um pouco sobre a escola. A gente responde pelo e-mail ou pelo WhatsApp que você deixar.",
  },
};

export const OG_IMAGE = { url: "/brand/og-image.png", width: 1200, height: 630, alt: "izcool pass: a sua escola abre portas no bairro" } as const;
