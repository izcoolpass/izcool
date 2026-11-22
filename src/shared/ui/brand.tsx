/* eslint-disable @next/next/no-img-element -- static SVG brand artwork from public/brand/; next/image adds nothing for vectors */
import { cn } from "./cn";

/**
 * Official brand artwork (brand kit v1.3, files in public/brand/). The logo is always lowercase as drawn:
 * never stretch, recolour or set text against it. Minimum width 96 px for the logo.
 * `on`: "light" = colour logo that swaps to the negative one in the dark theme; "cobalt" = white logo
 * (cobalt or night hero); "colour" = always the colour logo (fixed white surfaces).
 */
const LOGO_RATIO = 1078 / 504;
const MONO_RATIO = 340 / 382;

export function Logo({
  width = 112,
  on = "light",
  className,
}: {
  width?: number;
  on?: "light" | "cobalt" | "colour";
  className?: string;
}) {
  const height = Math.round(width / LOGO_RATIO);
  const img = (file: string, extra?: string) => (
    <img
      src={`/brand/${file}`}
      alt=""
      width={width}
      height={height}
      className={cn("shrink-0", extra, className)}
      style={{ width, height }}
    />
  );
  return (
    <span role="img" aria-label="Izcool pass" className="inline-flex">
      {on === "cobalt" ? (
        img("izcool-pass-logo-branco.svg")
      ) : on === "colour" ? (
        img("izcool-pass-logo.svg")
      ) : (
        <>
          {img("izcool-pass-logo.svg", "theme-light-only")}
          {img("izcool-pass-logo-negativo.svg", "theme-dark-only")}
        </>
      )}
    </span>
  );
}

/** The "iz" monogram for icon sizes (mobile top bar). `height` in px. */
export function Monogram({
  height = 28,
  className,
}: {
  height?: number;
  className?: string;
}) {
  const width = Math.round(height * MONO_RATIO);
  const img = (file: string, extra?: string) => (
    <img
      src={`/brand/${file}`}
      alt=""
      width={width}
      height={height}
      className={cn("shrink-0", extra, className)}
      style={{ width, height }}
    />
  );
  return (
    <span aria-hidden className="inline-flex">
      {img("izcool-monograma.svg", "theme-light-only")}
      {img("izcool-monograma-branco.svg", "theme-dark-only")}
    </span>
  );
}

/** Zeca (the pigeon) in a night circle. Brand rule: at most one Zeca per screen; only in the student and partner areas and on system pages. */
export function ZecaAvatar({
  size = 96,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const inner = Math.round(size * 0.8);
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-night",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <img
        src="/brand/zeca.svg"
        alt=""
        width={inner}
        height={inner}
        style={{ width: inner, height: inner }}
      />
    </span>
  );
}

/** Branded loader (animated SVG, brand kit): cobalt dot with a menta arc on light screens, white dot on dark ones. */
export function Loader({
  size = 48,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const img = (file: string, extra?: string) => (
    <img
      src={`/brand/${file}`}
      alt=""
      width={size}
      height={size}
      className={cn(extra, className)}
      style={{ width: size, height: size }}
    />
  );
  return (
    <span aria-hidden className="inline-flex">
      {img("loader.svg", "theme-light-only")}
      {img("loader-branco.svg", "theme-dark-only")}
    </span>
  );
}
