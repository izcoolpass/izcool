import { headers } from "next/headers";
import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";
import { cache } from "react";
import { serverEnv } from "@/shared/infrastructure/env";
import { baseOfPath, resolveTarget, type LinkContext, type LinkTarget } from "../domain/links";

/** Where this request is (marketing address or the /site prefix) and where the app lives. Read once per request. */
export const linkContext = cache(async (): Promise<LinkContext> => {
  const env = serverEnv();
  return { base: baseOfPath((await headers()).get("x-pathname")), appOrigin: new URL(env.NEXT_PUBLIC_SITE_URL).origin };
});

export async function hrefOf(target: LinkTarget): Promise<string> {
  return resolveTarget(target, await linkContext()).href;
}

interface AProps {
  to: LinkTarget;
  className?: string;
  children: ReactNode;
  "aria-current"?: "page";
}

/** A link inside the site: another page, the app (sign in, activate) or the demo. External ones are plain anchors. */
export async function A({ to, className, children, ...rest }: AProps) {
  const { href, external } = resolveTarget(to, await linkContext());
  if (external) {
    return (
      <a href={href} className={className} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href as Route} className={className} {...rest}>
      {children}
    </Link>
  );
}
