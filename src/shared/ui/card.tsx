import type { ElementType, ReactNode } from "react";
import { cn } from "./cn";

/** White card on the grey page: radius 12, shadow-sm + 1px ring (ring only in dark mode). */
export function Card({ as: Tag = "section", className, children, padded = true, ...rest }: { as?: ElementType; className?: string; children: ReactNode; padded?: boolean; "aria-labelledby"?: string }) {
  return (
    <Tag {...rest} className={cn("rounded-card bg-card shadow-sm ring-1 ring-card-ring", padded && "p-5", className)}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, description, action, id }: { title: ReactNode; description?: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 id={id} className="text-title-md">
          {title}
        </h2>
        {description ? <p className="text-body-md text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
