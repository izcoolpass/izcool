import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CounterScreen, counterActor, counterDeps, currentAttendant, PinPad } from "@/modules/counter";
import { requireActor } from "@/modules/identity";
import { isDemoMode } from "@/shared/infrastructure/env";
import { InstallAppPrompt } from "@/shared/ui/install/install-app-prompt";
import { confirmAction, lookupAction, startShiftAction } from "./actions";

export const metadata: Metadata = { title: "Balcão" };

/** US8.1–US8.3 — the counter: PIN first, then one field and the server's verdict. */
export default async function CounterPage() {
  const actor = counterActor(await requireActor("parceiro"));
  if (!actor.partnerId) notFound();
  const attendant = await currentAttendant(counterDeps(), actor);
  if (attendant) return <CounterScreen lookupAction={lookupAction} confirmAction={confirmAction} demo={isDemoMode()} />;
  return (
    <>
      <PinPad action={startShiftAction} demo={isDemoMode()} />
      <InstallAppPrompt context="counter" />
    </>
  );
}
