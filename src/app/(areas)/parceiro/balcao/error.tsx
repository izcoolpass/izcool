"use client";

import { AreaError, type AreaErrorProps } from "../../../_shell/area-error";

export default function BalcaoError(props: AreaErrorProps) {
  return <AreaError {...props} where="do balcão" />;
}
