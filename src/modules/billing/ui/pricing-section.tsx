import { Check } from "lucide-react";
import { formatBrl } from "@/shared/domain/money";
import { formatInteger } from "@/shared/ui/format";
import { dependentsPhrase } from "../domain/pricing";
import type { PublicPricing } from "../application/ports";

export interface PricingSectionProps {
  pricing: PublicPricing;
  /** Where the call to action goes. The marketing address serves `/contato`; under `/site` use `/site/contato`. */
  href?: string;
  id?: string;
}

const CONTAINER = "mx-auto w-full max-w-(--container-site) px-6 md:px-12";

function PlanCard({ plan, href }: { plan: PublicPricing["plans"][number]; href: string }) {
  return (
    <li className="flex flex-col gap-4 rounded-3xl bg-card p-6 shadow-sm ring-1 ring-card-ring md:p-8">
      <h3 className="font-display text-2xl leading-7 font-bold">{plan.name}</h3>
      {plan.description ? <p className="site-body text-muted-foreground">{plan.description}</p> : null}
      <p className="font-display text-foreground">
        <span className="text-4xl leading-10 font-bold">{formatBrl(plan.monthlyPriceCents)}</span>
        <span className="text-base text-muted-foreground">/mês</span>
      </p>
      <p className="text-[15px] font-semibold text-brand-text">Até {formatInteger(plan.maxMembers)} membros ativos</p>
      {plan.bullets.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {plan.bullets.map((bullet) => (
            <li key={bullet} className="flex items-start gap-3">
              <span aria-hidden className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-mint text-night">
                <Check className="size-3.5 stroke-[3]" />
              </span>
              <span className="site-body text-foreground">{bullet}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-auto pt-2">
        <a
          href={href}
          className="inline-flex h-12 w-full items-center justify-center rounded-control bg-brand px-6 font-display text-base font-bold whitespace-nowrap text-brand-foreground no-underline transition-colors hover:bg-brand-hover md:w-auto"
        >
          Falar com a equipe
        </a>
      </div>
    </li>
  );
}

/** The plans as cards for the marketing site. Renders nothing while prices are switched off (D124/D132). */
export function PricingSection({ pricing, href = "/contato", id = "planos" }: PricingSectionProps) {
  if (!pricing.show || pricing.plans.length === 0) return null;
  const pack = pricing.dependentPack;
  return (
    <section aria-labelledby={`${id}-titulo`} id={id} className="bg-background py-14 md:py-20">
      <div className={`${CONTAINER} flex flex-col gap-8 md:gap-10`}>
        <div className="flex max-w-190 flex-col gap-3.5">
          <h2 id={`${id}-titulo`} className="site-h2 text-foreground">
            Planos para cada escola
          </h2>
          <p className="site-lead max-w-160 text-muted-foreground">O valor mensal depende do tamanho da escola. Cada plano tem um limite de membros ativos.</p>
        </div>
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
          {pricing.plans.map((plan) => (
            <PlanCard key={plan.id} plan={plan} href={href} />
          ))}
        </ul>
        {pack ? (
          <p className="site-body max-w-190 text-muted-foreground">
            {pack.freeDependents > 0 ? `Cada titular inclui ${dependentsPhrase(pack.freeDependents)} sem custo.` : ""}
            {pack.priceCents !== null ? ` Para mais, há um pacote de ${dependentsPhrase(pack.packSize)} por ${formatBrl(pack.priceCents)}/mês.` : ""}
          </p>
        ) : null}
      </div>
    </section>
  );
}
