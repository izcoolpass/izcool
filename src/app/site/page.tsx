import { billingDeps, PricingSection, publicPricing } from "@/modules/billing";
import { HomePage, hrefOf, pageMetadata } from "@/modules/site";

export const generateMetadata = () => pageMetadata("/");

/** The plans block shows only when the admin switched prices on (D132); otherwise it renders nothing. */
export default async function Page() {
  const [pricing, contact] = await Promise.all([publicPricing(billingDeps()), hrefOf("site:/contato")]);
  return <HomePage pricing={<PricingSection pricing={pricing} href={contact} />} />;
}
