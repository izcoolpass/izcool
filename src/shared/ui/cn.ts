import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge must know our custom text sizes; otherwise it treats `text-body-md` as a color and
 * silently drops it when combined with `text-foreground`.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "headline-lg",
            "headline-md",
            "headline-sm",
            "title-md",
            "body-lg",
            "body-md",
            "label-md",
            "label-sm",
            "code-lg",
            "stat",
            "highlight",
          ],
        },
      ],
      shadow: [{ shadow: ["credential"] }],
      rounded: [{ rounded: ["control", "card", "sheet"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
