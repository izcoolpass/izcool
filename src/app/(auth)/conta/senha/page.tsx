import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { homeOf, requireActor } from "@/modules/identity";
import { AREAS } from "@/shared/domain/access";

export const metadata: Metadata = { title: "Minha conta" };

/** The old address of the password page: it lives in "Minha conta" of the active area now. */
export default async function ChangePasswordPage() {
  const actor = await requireActor(AREAS);
  redirect(`${homeOf(actor.profile)}/conta` as Route);
}
