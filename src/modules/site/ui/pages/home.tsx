import { Hero, HeroArch, HeroBody, HeroShapes } from "../hero";
import { Cta } from "../cta";
import { Chip, SCHOOL_COLOURS, SchoolCard } from "../mocks-card";
import { Pill } from "../parts";
import { AtTheCounter, ForWhom, HowItWorks, MeetZeca, OwnNetwork, PrivacyTeaser } from "./home-sections";

const TRUST = ["Validação por CPF ou código", "Sem QR code", "Dados protegidos pela LGPD"];

function HeroVisual() {
  return (
    <>
      <HeroShapes phone={false} />
      <HeroArch width="w-100">
        <SchoolCard width={320} accent={SCHOOL_COLOURS[0]} />
        <Chip label="Cor da escola" detail="A carteirinha é da escola" dot={SCHOOL_COLOURS[0]} className="absolute top-32 -left-40" />
        <Chip label="Pode conceder o desconto" detail="Livraria Página Um" className="absolute top-102 -left-36" />
      </HeroArch>
    </>
  );
}

/** The phone version of the hero visual: the arch with the card, below the text (the desktop one sits on the right). */
function PhoneArch() {
  return (
    <div aria-hidden className="relative mt-10 flex justify-center md:hidden">
      <span className="absolute -top-8 right-4 size-50 rounded-full bg-mint" />
      <span className="absolute top-2 right-8 size-5.5 rounded-full bg-white" />
      <div className="relative flex w-75 justify-center rounded-t-full bg-background px-5 pt-10 pb-12">
        <SchoolCard width={240} accent={SCHOOL_COLOURS[0]} />
      </div>
    </div>
  );
}

export async function HomePage() {
  return (
    <>
      <Hero active="/" visual={<HeroVisual />} className="md:min-h-195">
        <HeroBody
          size="site-display"
          kicker="clube de benefícios do bairro"
          title={"A sua escola\nabre {portas}\nno bairro."}
          lead="Os alunos mostram a carteirinha digital da escola nas lojas perto dela. A escola escolhe as lojas, e a loja confere o aluno no balcão."
          className="max-md:pb-8 md:pb-32"
          actions={
            <>
              <Pill to="site:/contato" kind="mint" round>Quero levar para minha escola</Pill>
              <Pill to="site:/alunos" kind="ghost" round>Sou aluno</Pill>
            </>
          }
          extra={
            <ul className="flex flex-wrap gap-x-6 gap-y-2.5 pt-1 md:pt-3.5">
              {TRUST.map((t) => (
                <li key={t} className="flex items-center gap-2 text-sm font-semibold">
                  <span aria-hidden className="size-2 rounded-full bg-mint" />
                  {t}
                </li>
              ))}
            </ul>
          }
        />
        <PhoneArch />
      </Hero>
      <main id="conteudo">
        <HowItWorks />
        <ForWhom />
        <OwnNetwork />
        <AtTheCounter />
        <PrivacyTeaser />
        <MeetZeca />
        <Cta />
      </main>
    </>
  );
}
