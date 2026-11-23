"use client";

import { useTransition } from "react";
import { Button } from "@/shared/ui/button";
import type { FormState } from "@/shared/ui/form-status";
import { toast } from "@/shared/ui/toast-store";

/** The requester withdraws a request still waiting. The server checks that it is theirs. */
export function CancelGuardianRequestButton({ requestId, action }: { requestId: string; action: (state: FormState, data: FormData) => Promise<FormState> }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      loading={pending}
      onPress={() =>
        start(async () => {
          const data = new FormData();
          data.set("requestId", requestId);
          const result = await action(null, data);
          if (result?.success) toast.success("Pedido cancelado.");
          else toast.error(result && !result.success ? result.error.message : "Não foi possível cancelar.");
        })
      }
    >
      Cancelar pedido
    </Button>
  );
}
