"use client";

import { AreaError, type AreaErrorProps } from "../../../_shell/area-error";

export default function SiteSettingsError(props: AreaErrorProps) {
  return <AreaError {...props} where="da página do site" />;
}
