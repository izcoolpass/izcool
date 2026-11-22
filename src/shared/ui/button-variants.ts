import { cva, type VariantProps } from "class-variance-authority";

/**
 * Buttons (manual § Botão). One primary per screen. White labels only on fixed ramp steps.
 * Disabled is flat grey, never a faded brand color. Labels are verb + object.
 */
export const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-control border border-transparent",
    "font-display text-label-md select-none no-underline cursor-pointer",
    "transition-colors duration-[120ms] ease-enter",
    "outline-none data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-focus",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
    "disabled:cursor-not-allowed data-disabled:cursor-not-allowed",
    "disabled:bg-muted disabled:text-muted-foreground disabled:border-border",
    "data-disabled:bg-muted data-disabled:text-muted-foreground data-disabled:border-border",
    "[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-2",
  ],
  {
    variants: {
      variant: {
        primary: "bg-brand text-brand-foreground hover:bg-brand-hover data-hovered:bg-brand-hover data-pressed:bg-brand-pressed",
        secondary: "bg-subtle text-foreground hover:bg-muted data-hovered:bg-muted",
        outline: "border-border bg-transparent text-foreground hover:bg-subtle data-hovered:bg-subtle",
        ghost: "bg-transparent text-brand-text hover:bg-subtle data-hovered:bg-subtle",
        danger: "bg-red-600 text-white hover:bg-red-700 data-hovered:bg-red-700 data-pressed:bg-red-800",
        "danger-outline": "border-denied bg-transparent text-denied hover:bg-denied-bg data-hovered:bg-denied-bg",
        "danger-ghost": "bg-transparent text-denied hover:bg-denied-bg data-hovered:bg-denied-bg",
        approved: "bg-approved-fill text-night hover:brightness-95 data-hovered:brightness-95 data-pressed:brightness-90",
        inverse: "bg-btn-inverse text-btn-inverse-foreground hover:bg-btn-inverse-hover data-hovered:bg-btn-inverse-hover",
      },
      size: {
        sm: "h-9 px-3 pointer-coarse:h-11",
        md: "h-11 px-4",
        lg: "h-12 px-6 text-body-lg font-semibold [&_svg]:size-5",
        counter: "h-16 w-full px-6 text-lg font-semibold [&_svg]:size-6",
        icon: "size-11 p-0 [&_svg]:size-5",
      },
      block: { true: "w-full" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;
