import { Clock, MapPin } from "lucide-react";
import { timeZoneForUf } from "@/shared/domain/time-zone";
import { Badge } from "@/shared/ui/badge";
import { Card } from "@/shared/ui/card";
import type { FormState } from "@/shared/ui/form-status";
import type { LocationView } from "../application/read-models";
import { groupOpeningHours, hasOpeningHours, openStatusAt } from "../domain/hours";
import { addressLine } from "../domain/location";
import { LocationDialog } from "./location-dialog";
import { RemoveLocationButton } from "./remove-location-button";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

function OpenToday({ location, now }: { location: LocationView; now: Date }) {
  const status = openStatusAt(location.openingHours, timeZoneForUf(location.state), now);
  if (!status) return null;
  return status.state === "open" ? <Badge tone="success">Aberto agora, até {status.until}</Badge> : <Badge tone="neutral">Fechado agora</Badge>;
}

/** One address of the store: name, address, week hours in groups and the actions. */
export function LocationCard({ location: l, save, remove, now }: { location: LocationView; save: Action; remove: Action; now: Date }) {
  const groups = groupOpeningHours(l.openingHours);
  return (
    <Card as="li" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-title-md min-w-0 break-words">{l.label}</h2>
        {l.isPrimary ? <Badge tone="info">Principal</Badge> : null}
        <OpenToday location={l} now={now} />
      </div>
      <p className="flex items-start gap-2 text-body-md text-muted-foreground">
        <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
        {addressLine(l)}
      </p>
      <div className="flex items-start gap-2 text-body-md">
        <Clock aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle-foreground" />
        {hasOpeningHours(l.openingHours) ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {groups.map((g) => (
              <div key={g.days} className="contents">
                <dt className="font-semibold">{g.days}</dt>
                <dd className={g.closed ? "text-muted-foreground" : ""}>{g.hours}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <span className="text-muted-foreground">Horário não informado</span>
        )}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        <LocationDialog location={l} action={save} />
        <RemoveLocationButton locationId={l.id} label={l.label} action={remove} />
      </div>
    </Card>
  );
}
