import { Hero, HeroBody, HeroShapes } from "../hero";
import { Balloon, ZecaAvatar } from "../mocks-card";
import { Pill, Section } from "../parts";

/** The site's own 404: the same look, a way home and a way to talk to us. Zeca appears once. */
export async function SiteNotFound() {
  return (
    <>
      <Hero visual={<HeroShapes />} className="md:min-h-160">
        <HeroBody
          kicker="erro 404"
          size="site-display"
          title={"Essa porta\nnão {existe}"}
          lead="A página que você procura não está aqui. Volte para o início ou fale com a gente."
          actions={
            <>
              <Pill to="site:/" kind="mint">Voltar ao início</Pill>
              <Pill to="site:/contato" kind="ghost">Falar com a gente</Pill>
            </>
          }
        />
      </Hero>
      <main id="conteudo">
        <Section tone="background" to="night" className="py-10 md:py-16">
          <div className="flex items-center gap-5 md:gap-10">
            <ZecaAvatar size={96} className="md:size-35" />
            <Balloon className="flex-1 md:max-w-150">Confira o endereço. Se veio por um link, avise a gente pelo contato.</Balloon>
          </div>
        </Section>
      </main>
    </>
  );
}
