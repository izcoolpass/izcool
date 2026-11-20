"use client";

import { Wifi, WifiOff } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Badge } from "../badge";

function subscribe(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

/** `navigator.onLine`, live. The server (and the first client render) assume online, then it corrects after mount. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}

/** Connection pill for the counter's dark bar (manual § Balcão): colour, icon and text. */
export function OnlineStatus() {
  const online = useOnline();
  return (
    <span aria-live="off">
      {online ? <Badge tone="success" icon={<Wifi aria-hidden />}>Online</Badge> : <Badge tone="danger" icon={<WifiOff aria-hidden />}>Sem conexão</Badge>}
    </span>
  );
}
