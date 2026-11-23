/** First 8 characters of an id on one line; the full value stays in the tooltip and for screen readers. */
export function ShortId({ id }: { id: string }) {
  return (
    <span title={id} className="tabular text-label-sm whitespace-nowrap text-muted-foreground">
      <span aria-hidden>{id.slice(0, 8)}…</span>
      <span className="sr-only">{id}</span>
    </span>
  );
}
