import { OctagonAlert, TriangleAlert } from "lucide-react";
import { SEVERITY_LABEL, type Severity } from "@/modules/security";
import { Badge } from "@/shared/ui/badge";

/** Color + icon + text, never color alone. */
export function SeverityBadge({ severity }: { severity: Severity }) {
  const { label, tone } = SEVERITY_LABEL[severity];
  const icon = severity === "critical" ? <OctagonAlert aria-hidden /> : severity === "warning" ? <TriangleAlert aria-hidden /> : undefined;
  return (
    <Badge tone={tone} icon={icon}>
      {label}
    </Badge>
  );
}
