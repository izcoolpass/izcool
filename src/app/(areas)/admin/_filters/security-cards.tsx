import { Bug, ShieldAlert } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { SecuritySummary } from "@/modules/security";
import { formatInteger } from "@/shared/ui/format";
import { StatCard, StatGrid } from "@/shared/ui/stats";

const linkClass = "rounded-card outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** D118 — two compact counters on the admin home, each linking to the filtered list. */
export function SecurityCards({ summary }: { summary: SecuritySummary }) {
  return (
    <StatGrid columns={2}>
      <Link href={"/admin/seguranca?kind=app.error&period=24h" as Route} className={linkClass}>
        <StatCard label="Erros nas últimas 24 h" value={formatInteger(summary.errors24h)} icon={<Bug />} hint="Ver erros do servidor" />
      </Link>
      <Link href={"/admin/seguranca?severity=critical&period=7d" as Route} className={linkClass}>
        <StatCard label="Eventos críticos (7 dias)" value={formatInteger(summary.critical7d)} icon={<ShieldAlert />} hint="Ver eventos críticos" />
      </Link>
    </StatGrid>
  );
}
