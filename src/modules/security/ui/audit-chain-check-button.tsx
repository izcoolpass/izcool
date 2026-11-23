"use client";

import { RefreshCw } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/shared/ui/button";

/** "Conferir agora": runs the (costly) chain check on demand. The action refreshes the page with the new result. */
export function AuditChainCheckButton({ action }: { action: () => Promise<void> }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button variant="secondary" loading={pending} onPress={() => startTransition(() => action())}>
      <RefreshCw aria-hidden />
      {pending ? "Conferindo…" : "Conferir agora"}
    </Button>
  );
}
