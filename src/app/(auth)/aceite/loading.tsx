import { Skeleton } from "@/shared/ui/feedback";

export default function Loading() {
  return (
    <div aria-busy className="flex flex-col gap-4">
      <span className="sr-only">Carregando…</span>
      <Skeleton className="h-8 w-64 max-w-full" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-72 w-full rounded-card" />
    </div>
  );
}
