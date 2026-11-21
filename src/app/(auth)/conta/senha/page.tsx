import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { homeOf, requireActor } from "@/modules/identity";
import { AREAS } from "@/shared/domain/access";

export const metadata: Metadata = { title: "Minha conta" };

/** The old address of the password page (and the e-mail change landing): it lives in "Minha conta" of the active area now. */
export default async function ChangePasswordPage({ searchParams }: PageProps<"/conta/senha">) {
  const actor = await requireActor(AREAS);
  // D115: the e-mail change link lands here with its outcome; forward only the known values.
  const { email } = await searchParams;
  const flag = email === "alterado" || email === "recusado" || email === "pendente" ? `?email=${email}` : "";
  redirect(`${homeOf(actor.profile)}/conta${flag}` as Route);
}
