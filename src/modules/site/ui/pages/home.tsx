import Image from "next/image";
import type { ReactNode } from "react";
import { heroImageOf } from "../../domain/content";
import { getSiteContent } from "../../infrastructure/site-reader";
import { Hero, HeroArch, HeroBody, HeroPhoto, HeroShapes, type HeroImage } from "../hero";
import { Cta } from "../cta";
import { Chip, SCHOOL_COLOURS, SchoolCard } from "../mocks-card";
import { Pill } from "../parts";
import { AtTheCounter, ForWhom, HowItWorks, MeetZeca, OwnNetwork, PrivacyTeaser } from "./home-sections";

const TRUST = ["Validação por CPF ou código", "Sem QR code", "Dados protegidos pela LGPD"];

function HeroVisual({ image }: { image?: HeroImage | undefined }) {
  return (
    <>
      <HeroShapes phone={false} />
      {image ? (
        <HeroPhoto image={image} width="w-100" />
      ) : (
        <HeroArch width="w-100">
          <SchoolCard width={320} accent={SCHOOL_COLOURS[0]} />
          <Chip label="Cor da escola" detail="A carteirinha é da escola" dot={SCHOOL_COLOURS[0]} className="absolute top-32 -left-40" />
          <Chip label="Pode conceder o desconto" detail="Livraria Página Um" className="absolute top-102 -left-36" />
        </HeroArch>
      )}
    </>
  );
}

/** The phone version of the hero visual: the arch with the card (or the uploaded picture), below the text (the desktop one sits on the right). */
function PhoneArch({ image }: { image?: HeroImage | undefined }) {
  return (
    <div aria-hidden={image ? undefined : true} className="relative mt-10 flex justify-center md:hidden">
      <span aria-hidden className="absolute -top-8 right-4 size-50 rounded-full bg-mint" />
      <span aria-hidden className="absolute top-2 right-8 size-5.5 rounded-full bg-white" />
      {image ? (
        <div className="relative h-90 w-75 overflow-hidden rounded-t-full bg-background">
          <Image src={image.src} alt={image.alt} fill unoptimized sizes="300px" className="object-cover" />
        </div>
      ) : (
        <div className="relative flex w-75 justify-center rounded-t-full bg-background px-5 pt-10 pb-12">
          <SchoolCard width={240} accent={SCHOOL_COLOURS[0]} />
        </div>
      )}
    </div>
  );
}

/** `pricing` is a slot between the sections (D130): the plans block, filled by the route when it exists. */
export async function HomePage({ pricing }: { pricing?: ReactNode } = {}) {
  const site = await getSiteContent();
  const c = site.copy;
  const image = heroImageOf(site, "home");
  return (
    <>
      <Hero active="/" visual={<HeroVisual image={image} />} className="md:min-h-195">
        <HeroBody
          size="site-display"
          kicker={c["home.eyebrow"]}
          title={c["home.title"]}
          lead={c["home.subtitle"]}
          className="max-md:pb-8 md:pb-32"
          actions={
            <>
              <Pill to="site:/contato" kind="mint" round>{c["home.ctaLabel"]}</Pill>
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
        <PhoneArch image={image} />
      </Hero>
      <main id="conteudo">
        <HowItWorks />
        <ForWhom />
        <OwnNetwork />
        <AtTheCounter />
        {pricing}
        <PrivacyTeaser />
        <MeetZeca />
        <Cta title={c["home.finalTitle"]} lead={c["home.finalText"]} />
      </main>
    </>
  );
}
