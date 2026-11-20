import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireActor } from "@/modules/identity";
import { offerModerator, ReviewList, schoolBenefits } from "@/modules/offers";
import { PageHeader } from "@/shared/ui/navigation";
import { reviewBenefitAction } from "../actions";

export const metadata: Metadata = { title: "Ofertas das lojas" };

const logoUrl = (path: string) => `/api/lojas/${path}`;

/** D103 — the offers of the stores partnered with this school: approve, or refuse with a reason. */
export default async function SchoolOffersPage() {
  const actor = offerModerator(await requireActor("escola"));
  if (!actor.schoolId) notFound();
  const offers = await schoolBenefits({ accountId: actor.accountId }, actor.schoolId, logoUrl);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Ofertas das lojas" description="Ofertas que as lojas parceiras criaram para os alunos e funcionários da escola." />
      <ReviewList offers={offers} action={reviewBenefitAction} canReview={actor.isCoordinator} />
    </div>
  );
}
