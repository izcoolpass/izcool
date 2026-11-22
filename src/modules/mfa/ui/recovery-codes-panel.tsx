"use client";

import { Copy, Printer } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { toast } from "@/shared/ui/toast-store";

/**
 * The ten recovery codes, shown once. They live only in this component's props: closing the page
 * loses them for good (the server keeps digests), which the copy says before the admin continues.
 */
export function RecoveryCodesPanel({ codes, doneHref, doneLabel = "Continuar", onDone }: { codes: readonly string[]; doneHref: string; doneLabel?: string; onDone?: () => void }) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      toast.success("Códigos copiados.");
    } catch {
      toast.error("Não foi possível copiar. Selecione os códigos e copie à mão.");
    }
  }

  return (
    <section aria-labelledby="codigos" className="flex flex-col gap-4">
      <h2 id="codigos" className="text-title-md">Seus códigos de recuperação</h2>
      <Alert tone="warning" title="Eles aparecem só agora">
        Cada código vale uma vez e abre o acesso se você perder o celular. Guarde em um lugar seguro, fora deste computador.
      </Alert>
      <ol className="grid grid-cols-2 gap-2 rounded-card border border-border bg-muted p-4 font-mono text-body-md" aria-label="Códigos de recuperação">
        {codes.map((code) => (
          <li key={code} className="min-h-6 select-all">{code}</li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button variant="secondary" onPress={copy}>
          <Copy aria-hidden />
          Copiar códigos
        </Button>
        <Button variant="secondary" onPress={() => window.print()}>
          <Printer aria-hidden />
          Imprimir
        </Button>
      </div>
      <div className="flex flex-col gap-3 print:hidden">
        <Checkbox isSelected={saved} onChange={setSaved}>
          Já guardei os códigos
        </Checkbox>
        <Button size="lg" block isDisabled={!saved} onPress={() => (onDone ? onDone() : router.push(doneHref as Route))}>
          {doneLabel}
        </Button>
      </div>
    </section>
  );
}
