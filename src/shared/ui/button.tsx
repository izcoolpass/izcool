"use client";

import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from "react-aria-components";
import { buttonVariants, type ButtonVariantProps } from "./button-variants";
import { cn } from "./cn";

export interface ButtonProps extends Omit<AriaButtonProps, "className" | "children">, ButtonVariantProps {
  className?: string;
  children?: ReactNode;
  /** Shows a spinner, sets aria-busy and blocks presses without changing the label width. */
  loading?: boolean;
}

export function Button({ variant, size, block, className, loading = false, isDisabled, children, type = "button", ...props }: ButtonProps) {
  return (
    <AriaButton
      {...props}
      type={type}
      isDisabled={isDisabled}
      isPending={loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, block }), loading && "cursor-wait", className)}
    >
      {loading ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
      {children}
    </AriaButton>
  );
}
