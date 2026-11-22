import type { Metadata } from "next";
import { requireActor } from "@/modules/identity";
import { memberSelf, OwnPhotoStatus, ownPhotos, PhotoGuide, PhotoUploader } from "@/modules/membership";
import { DEMO_NO_UPLOAD } from "@/shared/domain/demo";
import { isDemoMode } from "@/shared/infrastructure/env";
import { Alert } from "@/shared/ui/alert";
import { Card, CardHeader } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/navigation";
import { submitPhotoAction, uploadPhotoAction } from "../actions";

export const metadata: Metadata = { title: "Minha foto" };

/** US4.2 — send, preview and follow the photo of the active card (D89). The school decides. */
export default async function MyPhotoPage() {
  const actor = await requireActor("membro");
  const { memberId } = memberSelf(actor);
  const photos = memberId ? await ownPhotos({ accountId: actor.accountId }, memberId) : null;
  const hasPhoto = Boolean(photos?.approved || photos?.pending);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Minha foto" description="A foto é o que o atendente confere no balcão. Sem foto aprovada pela escola, os descontos ficam bloqueados." />
      {photos ? <OwnPhotoStatus photos={photos} /> : null}
      {isDemoMode() ? (
        <Alert tone="info" title="Envio de foto desligado">{DEMO_NO_UPLOAD}</Alert>
      ) : photos?.cardActive ? (
        <Card aria-labelledby="enviar">
          <CardHeader id="enviar" title={hasPhoto ? "Trocar a foto" : "Enviar sua foto"} />
          <div className="mt-4 flex flex-col gap-6">
            {photos.draft ? null : <PhotoGuide />}
            <PhotoUploader upload={uploadPhotoAction} submit={submitPhotoAction} draft={photos.draft} hasPhoto={hasPhoto} />
          </div>
        </Card>
      ) : (
        <Alert tone="warning" title="Sua carteirinha não está ativa">
          Só uma carteirinha ativa recebe foto nova. Fale com a escola.
        </Alert>
      )}
    </div>
  );
}
