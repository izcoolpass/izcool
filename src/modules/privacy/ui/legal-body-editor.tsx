"use client";

import { useState } from "react";
import { TextareaField } from "@/shared/ui/textarea-field";
import { BODY_MAX } from "../domain/publish";
import { LegalText } from "./legal-text";

export interface LegalBodyEditorProps {
  /** Form field name, so it posts with the surrounding form. */
  name: string;
  defaultValue?: string;
  errors?: string[] | undefined;
}

const HELP = "Separe os blocos com uma linha em branco. ## título, ### subtítulo, - lista, 1. lista numerada, **negrito**.";

/** The text box of the document editor with a live preview made by the same renderer the readers see. */
export function LegalBodyEditor({ name, defaultValue = "", errors }: LegalBodyEditorProps) {
  const [body, setBody] = useState(defaultValue);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <TextareaField label="Texto" name={name} defaultValue={defaultValue} onChange={setBody} errors={errors} description={HELP} rows={16} maxLength={BODY_MAX} />
      <section aria-label="Pré-visualização" className="flex flex-col gap-2 rounded-lg border border-border p-4">
        <p className="text-label-sm font-normal text-muted-foreground">Pré-visualização</p>
        {body.trim() ? <LegalText body={body} headingOffset={1} /> : <p className="text-body-md text-muted-foreground">O texto aparece aqui enquanto você escreve.</p>}
      </section>
    </div>
  );
}
