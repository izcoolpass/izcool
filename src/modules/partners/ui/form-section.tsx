import type { ReactNode } from "react";

/** A titled group of fields inside a long form: a short heading, an optional line of help, then the fields. */
export function FormSection({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="text-title-md">{title}</h3>
        {help ? <p className="text-body-md text-muted-foreground">{help}</p> : null}
      </div>
      {children}
    </section>
  );
}
