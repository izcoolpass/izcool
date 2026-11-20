import type { ReactNode } from "react";
import { profileLabel, type Actor } from "@/modules/identity";
import { Card, CardHeader } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/navigation";

/** Landing of an area: greeting + the active profile. Each area's dashboard phase replaces the body. */
export function AreaHome({ actor, description, top }: { actor: Actor; description: string; top?: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={`Olá, ${actor.fullName.split(" ")[0]}`} description={description} />
      {top}
      <Card aria-labelledby="perfil-ativo">
        <CardHeader id="perfil-ativo" title="Perfil ativo" />
        <dl className="grid gap-3 text-body-md sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Acesso</dt>
            <dd className="font-semibold">{profileLabel(actor.profile)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Onde</dt>
            <dd className="font-semibold">{actor.profile.scopeName}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">E-mail da conta</dt>
            <dd className="font-semibold break-all">{actor.email}</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
