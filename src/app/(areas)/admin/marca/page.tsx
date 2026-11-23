import type { Metadata } from "next";
import { requireActor } from "@/modules/identity";
import { BRAND_SLOTS, SLOT_META, brandActor, brandDeps, brandIconUrl, listBrandIcons, versionOfPrefix } from "@/modules/brand";
import { Alert } from "@/shared/ui/alert";
import { PageHeader } from "@/shared/ui/navigation";
import { SlotCard } from "./_components/slot-card";

export const metadata: Metadata = { title: "Ícones do site e do app" };

/** D131 — the icon of each address (app, admin, test, site). The test slot wins on every address of the test environment. Super admin only. */
export default async function BrandIconsPage() {
  const result = await listBrandIcons(brandDeps(), brandActor(await requireActor("admin")));
  const header = (
    <PageHeader
      title="Ícones do site e do app"
      description="O ícone que aparece na aba do navegador e na tela inicial do celular, um por endereço. No ambiente de teste, o ícone de Teste vale para todos os endereços, e assim dá para saber onde você está."
    />
  );
  if (!result.success) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Alert tone="danger" title="Só o super admin vê esta tela">{result.error.message}</Alert>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {header}
      <div className="grid gap-4 lg:grid-cols-2">
        {BRAND_SLOTS.map((slot) => {
          const row = result.data.find((r) => r.slot === slot);
          const version = row ? versionOfPrefix(row.filePrefix) : null;
          return <SlotCard key={slot} slot={slot} {...SLOT_META[slot]} small={brandIconUrl(slot, "32", version)} large={brandIconUrl(slot, "192", version)} custom={Boolean(row)} />;
        })}
      </div>
    </div>
  );
}
