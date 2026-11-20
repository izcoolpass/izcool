"use client";

import * as Sentry from "@sentry/nextjs";
import { TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/shared/ui/button";
import { SystemPage } from "@/shared/ui/system-page";

/**
 * Route-level error boundary. Shows only the support digest — never the message or stack. The
 * server side of the error is recorded by instrumentation.ts (onRequestError, scrubbed).
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // A digest means the server already reported it (onRequestError); only browser-side errors are sent from here.
  useEffect(() => {
    if (!error.digest) Sentry.captureException(error);
  }, [error]);
  return (
    <SystemPage
      icon={<TriangleAlert />}
      tone="danger"
      title="Algo deu errado do nosso lado"
      actions={
        <Button size="lg" block onPress={reset}>
          Tentar de novo
        </Button>
      }
    >
      <p>Tente de novo em instantes. Se continuar, fale com o suporte e informe o código abaixo.</p>
      {error.digest ? <p className="tabular text-label-sm font-normal">Código: {error.digest}</p> : null}
    </SystemPage>
  );
}
