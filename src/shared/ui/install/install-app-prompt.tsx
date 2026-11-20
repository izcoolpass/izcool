"use client";

import { Download, ListOrdered, Smartphone } from "lucide-react";
import { useState } from "react";
import { brand } from "@/shared/config/brand";
import { Button } from "../button";
import { Card } from "../card";
import { Modal } from "../modal";
import { IosSteps } from "./ios-steps";
import { useInstallState } from "./use-install-state";

export type InstallContext = "default" | "counter";

const BENEFIT: Record<InstallContext, string> = {
  default: "Abra a carteirinha direto da tela inicial, mesmo sem internet.",
  counter: "Deixe o balcão na tela inicial do celular ou tablet da loja.",
};

interface Props {
  /** "card" is the dismissible offer; "inline" is the on-demand help in "Minha conta". */
  variant?: "card" | "inline";
  context?: InstallContext;
}

/**
 * D109: invites the person to save the app on the phone. Renders nothing on the server, before mount,
 * when already installed, on unknown platforms and (card) on computers and for 30 days after "Agora não".
 * Only inside the signed-in app (D109): never on the login page.
 */
export function InstallAppPrompt({ variant = "card", context = "default" }: Props) {
  const { ready, platform, needsSafari, installed, canPrompt, offer, install, dismiss } = useInstallState(brand.name);
  const [stepsOpen, setStepsOpen] = useState(false);
  const ios = platform === "ios-safari" || platform === "ios-other";

  if (!ready || installed || platform === "unknown") return null;

  if (variant === "inline") {
    if (!ios && platform === "desktop" && !canPrompt) return null;
    return (
      <Card as="section" aria-labelledby="instalar" className="flex max-w-4xl flex-col gap-3">
        <h2 id="instalar" className="text-title-md">Instalar no celular</h2>
        <p className="text-body-md text-muted-foreground">{BENEFIT[context]}</p>
        {ios ? <IosSteps needsSafari={needsSafari} /> : null}
        {!ios && canPrompt ? (
          <Button className="self-start" onPress={install}>
            <Download aria-hidden />
            Instalar
          </Button>
        ) : null}
        {!ios && !canPrompt ? <p className="text-body-md">No menu do navegador, toque em <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</p> : null}
      </Card>
    );
  }

  // The dismissible card is for phones and tablets; on a computer the help lives only in "Minha conta".
  if (!offer || platform === "desktop") return null;
  return (
    <>
      <Card as="section" aria-labelledby="instalar-card" className="@container">
        {/* Side by side only when the card itself is wide enough, never by the window width. */}
        <div className="flex flex-col gap-4 @lg:flex-row @lg:items-center">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-soft-foreground [&_svg]:size-5">
            <Smartphone />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="instalar-card" className="text-title-md">Instalar o {brand.name}</h2>
            <p className="text-body-md text-muted-foreground">{BENEFIT[context]}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {ios ? (
              <Button onPress={() => setStepsOpen(true)}>
                <ListOrdered aria-hidden />
                Como instalar
              </Button>
            ) : (
              <Button onPress={install}>
                <Download aria-hidden />
                Instalar
              </Button>
            )}
            <Button variant="ghost" onPress={dismiss}>
              Agora não
            </Button>
          </div>
        </div>
      </Card>
      {ios ? (
        <Modal isOpen={stepsOpen} onOpenChange={setStepsOpen} tone="brand" icon={<Smartphone aria-hidden />} title={`Como instalar o ${brand.name}`}>
          <IosSteps needsSafari={needsSafari} />
        </Modal>
      ) : null}
    </>
  );
}
