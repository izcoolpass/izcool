import Link, { type LinkProps } from "next/link";
import type { ReactNode } from "react";
import { buttonVariants, type ButtonVariantProps } from "./button-variants";
import { cn } from "./cn";

type Props<R extends string> = LinkProps<R> & ButtonVariantProps & { className?: string; children: ReactNode };

/** A navigation that looks like a button (server-safe). Use <Button> only for actions. */
export function ButtonLink<R extends string>({ variant, size, block, className, children, ...props }: Props<R>) {
  return (
    <Link {...props} className={cn(buttonVariants({ variant, size, block }), className)}>
      {children}
    </Link>
  );
}
