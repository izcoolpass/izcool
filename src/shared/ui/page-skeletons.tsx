import { Loader } from "./brand";
import { Skeleton } from "./feedback";

/** A list screen while it loads: page title, a filter row and a table of rows. Shapes only, no copy. */
export function ListPageSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <span className="sr-only">Carregando…</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <Skeleton className="h-11 w-full max-w-md" />
      <div className="overflow-hidden rounded-card bg-card shadow-sm ring-1 ring-card-ring">
        <Skeleton className="h-10 w-full rounded-none" />
        <div className="flex flex-col divide-y divide-border">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The student card while it loads: a photo, name lines and the code, in the card's own proportions. */
export function CardPageSkeleton() {
  return (
    <div aria-busy className="mx-auto flex w-full max-w-sm flex-col gap-4">
      <span className="sr-only">Carregando a carteirinha…</span>
      <div className="flex justify-center pt-2">
        <Loader size={48} />
      </div>
      <Skeleton className="h-9 w-48" />
      <div className="flex flex-col items-center gap-4 rounded-card bg-card p-5 shadow-sm ring-1 ring-card-ring">
        <Skeleton className="aspect-[4/5] w-2/3 rounded-card" />
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  );
}
