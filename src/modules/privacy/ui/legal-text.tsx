import type { ReactNode } from "react";
import { parseLegalText, type Block, type Inline } from "../domain/light-format";

/** `headingOffset` 1 pushes `##` to an h3 (the page already has the document title as an h2). */
export interface LegalTextProps {
  /** The stored text (light format). Rendered as React elements: never HTML. */
  body: string;
  headingOffset?: 0 | 1;
  className?: string;
}

function inline(content: Inline[]): ReactNode[] {
  return content.map((part, i) => (part.kind === "strong" ? <strong key={i}>{part.text}</strong> : part.text));
}

function heading(block: Extract<Block, { kind: "heading" }>, offset: 0 | 1): ReactNode {
  const level = block.level + offset;
  const className = block.level === 2 ? "mt-2 text-title-md" : "text-body-lg font-bold";
  if (level === 2) return <h2 className={className}>{inline(block.content)}</h2>;
  if (level === 3) return <h3 className={className}>{inline(block.content)}</h3>;
  return <h4 className={className}>{inline(block.content)}</h4>;
}

function blockView(block: Block, offset: 0 | 1): ReactNode {
  switch (block.kind) {
    case "heading":
      return heading(block, offset);
    case "paragraph":
      return <p className="text-body-lg">{inline(block.content)}</p>;
    case "list": {
      const items = block.items.map((item, i) => <li key={i}>{inline(item)}</li>);
      const className = block.ordered ? "list-decimal" : "list-disc";
      return block.ordered ? (
        <ol start={block.start} className={`${className} flex flex-col gap-1 pl-6 text-body-lg`}>{items}</ol>
      ) : (
        <ul className={`${className} flex flex-col gap-1 pl-6 text-body-lg`}>{items}</ul>
      );
    }
  }
}

/** The shared renderer of the legal texts (/termos, /aceite, the admin preview and history). */
export function LegalText({ body, headingOffset = 0, className }: LegalTextProps) {
  return (
    <div className={className ? `flex flex-col gap-3 ${className}` : "flex flex-col gap-3"}>
      {parseLegalText(body).map((block, i) => (
        <div key={i} className="contents">
          {blockView(block, headingOffset)}
        </div>
      ))}
    </div>
  );
}
