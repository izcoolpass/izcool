import type { Metadata } from "next";
import { LEGAL_DOCUMENTS, type LegalDocumentType } from "@/modules/privacy";
import { formatDate } from "@/shared/ui/format";
import { BackLink } from "@/shared/ui/navigation";

export const metadata: Metadata = { title: "Termos de Uso e Privacidade" };

const ORDER: readonly LegalDocumentType[] = ["termos_uso", "privacidade"];

/** The exact texts whose hashes are stored with each consent (D42). */
export default function TermsPage() {
  return (
    <main id="conteudo" className="mx-auto flex w-full max-w-(--container-app) flex-col gap-8 px-5 py-10">
      <BackLink href="/login">Entrar</BackLink>
      <h1 className="text-headline-md">Termos de Uso e Privacidade</h1>
      {ORDER.map((type) => {
        const doc = LEGAL_DOCUMENTS[type];
        return (
          <section key={type} id={type === "termos_uso" ? "termos" : "privacidade"} aria-labelledby={`${type}-title`} className="flex flex-col gap-3">
            <h2 id={`${type}-title`} className="text-title-md">
              {doc.title}
            </h2>
            <p className="text-label-sm font-normal text-muted-foreground">Versão de {formatDate(`${doc.version}T12:00:00Z`)}</p>
            {doc.text.map((paragraph) => (
              <p key={paragraph.slice(0, 32)} className="text-body-lg">
                {paragraph}
              </p>
            ))}
          </section>
        );
      })}
    </main>
  );
}
