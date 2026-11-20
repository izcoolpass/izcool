"use client";

import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";

/** Keeps the admin shell when the retention list fails; shows only the support digest. */
export default function RetentionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Alert
      tone="danger"
      title="Não foi possível carregar a retenção de dados"
      action={
        <Button variant="secondary" onPress={reset}>
          Tentar de novo
        </Button>
      }
    >
      <p>Nada foi apagado. Tente de novo em instantes.</p>
      {error.digest ? <p className="tabular text-label-sm">Código: {error.digest}</p> : null}
    </Alert>
  );
}
