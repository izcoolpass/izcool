"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { detectPlatform, iosNeedsSafari, isInstalled, parseDismissedAt, shouldOfferInstall, type InstallPlatform } from "@/shared/domain/install-platform";
import { toast } from "../toast-store";

/** Chromium's install event; not in lib.dom, so typed here. */
interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "izcool:install-dismissed-at";

function readDismissedAt(): number | null {
  try {
    return parseDismissedAt(window.localStorage.getItem(DISMISS_KEY));
  } catch {
    return null;
  }
}

function readInstalled(): boolean {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone;
  return isInstalled({ standaloneMedia: window.matchMedia("(display-mode: standalone)").matches, navigatorStandalone: standalone === true });
}

const subscribeNothing = () => () => {};

/** Reads the browser once, after mount. `now` is fixed at that moment so a render stays pure. */
function readEnvironment() {
  const userAgent = navigator.userAgent;
  const platform = detectPlatform({ userAgent, maxTouchPoints: navigator.maxTouchPoints });
  return { platform, needsSafari: iosNeedsSafari(platform, userAgent), installed: readInstalled(), dismissedAt: readDismissedAt(), now: Date.now() };
}

/** Browser-side state for the install prompt (D109). Everything is read after mount, never on the server. */
export function useInstallState(appName: string) {
  // false on the server and during hydration, true afterwards: no effect, no hydration mismatch.
  const ready = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const env = useMemo(() => (ready ? readEnvironment() : null), [ready]);
  const [canPrompt, setCanPrompt] = useState(false);
  const [installedNow, setInstalledNow] = useState(false);
  const [dismissedNow, setDismissedNow] = useState<number | null>(null);
  const eventRef = useRef<InstallEvent | null>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      eventRef.current = event as InstallEvent;
      setCanPrompt(true);
    };
    const onInstalled = () => {
      eventRef.current = null;
      setCanPrompt(false);
      setInstalledNow(true);
      toast.success(`${appName} instalado. Procure o ícone na tela inicial.`);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [appName]);

  const install = useCallback(async () => {
    const event = eventRef.current;
    if (!event) return;
    // The event is single-use: after prompt() it cannot be reused, whatever the person chose.
    eventRef.current = null;
    setCanPrompt(false);
    try {
      await event.prompt();
      await event.userChoice;
    } catch {
      /* the browser refused to show the dialog; nothing to recover */
    }
  }, []);

  const dismiss = useCallback(() => {
    const now = Date.now();
    try {
      window.localStorage.setItem(DISMISS_KEY, String(now));
    } catch {
      /* storage blocked: the card only hides for this visit */
    }
    setDismissedNow(now);
  }, []);

  const platform: InstallPlatform = env?.platform ?? "unknown";
  const installed = installedNow || (env?.installed ?? false);
  const dismissedAt = dismissedNow ?? env?.dismissedAt ?? null;
  const offer = env !== null && shouldOfferInstall({ platform, installed, dismissedAt, now: dismissedNow ?? env.now, hasInstallEvent: canPrompt });
  return { ready, platform, needsSafari: env?.needsSafari ?? false, installed, canPrompt, offer, install, dismiss };
}
