"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useActionState } from "react";
import { Form } from "react-aria-components";
import { Button } from "@/shared/ui/button";
import { DropZone } from "@/shared/ui/drop-zone";
import { withSuccessToast } from "@/shared/ui/action-toast";
import { fieldErrors, FormError } from "@/shared/ui/form-status";
import { TextField } from "@/shared/ui/text-field";
import { removeImageAction, uploadImageAction } from "../actions";

export interface ImageCardProps {
  imageKey: string;
  label: string;
  hint: string;
  /** The hero picture needs the text for people who cannot see it; the share image does not. */
  needsAlt: boolean;
  current: { src: string; alt: string } | null;
  maxMb: number;
}

const upload = withSuccessToast(uploadImageAction, "Imagem salva.");
const remove = withSuccessToast(removeImageAction, "Imagem removida. O site volta à ilustração.");

/** Upload, replace and remove of one site image. The server checks the bytes and re-encodes the file. */
export function ImageCard({ imageKey, label, hint, needsAlt, current, maxMb }: ImageCardProps) {
  const [sent, send, sending] = useActionState(upload, null);
  const [removed, drop, dropping] = useActionState(remove, null);
  const problem = fieldErrors(sent, "image");
  const id = `image-${imageKey}`;
  return (
    <div className="flex flex-col gap-3 rounded-control border border-border p-4">
      <p className="text-sm font-medium">{label}</p>
      <p id={`${id}-help`} className="text-[13px] leading-[18px] text-muted-foreground">{hint} PNG, JPG ou WebP, até {maxMb} MB.</p>
      {current ? (
        // eslint-disable-next-line @next/next/no-img-element -- a small admin preview of a file the server already re-encoded
        <img src={current.src} alt={current.alt || label} className="max-h-40 w-fit max-w-full rounded-control ring-1 ring-border" />
      ) : (
        <p className="text-label-sm text-subtle-foreground">Sem imagem. O site mostra a ilustração de sempre.</p>
      )}
      <Form action={send} className="flex flex-col gap-3">
        <input type="hidden" name="key" value={imageKey} />
        {needsAlt ? <TextField name="alt" label="Descrição da imagem" description="Lida por leitores de tela." defaultValue={current?.alt ?? ""} errors={fieldErrors(sent, "alt")} maxLength={160} isRequired /> : null}
        <DropZone name="image" accept={["image/png", "image/jpeg", "image/webp", ".png", ".jpg", ".jpeg", ".webp"]} maxBytes={maxMb * 1024 * 1024}
          title="Escolher imagem" hint={`ou arraste aqui · até ${maxMb} MB`} errors={problem} />
        <div className="flex justify-end">
          <Button type="submit" variant="secondary" loading={sending}>
            <ImageUp aria-hidden />
            {current ? "Trocar imagem" : "Enviar imagem"}
          </Button>
        </div>
      </Form>
      {current ? (
        <Form action={drop}>
          <input type="hidden" name="key" value={imageKey} />
          <Button type="submit" variant="danger-ghost" loading={dropping}>
            <Trash2 aria-hidden />
            Remover imagem
          </Button>
        </Form>
      ) : null}
      <FormError state={sent} title="Não foi possível enviar a imagem" />
      <FormError state={removed} title="Não foi possível remover a imagem" />
    </div>
  );
}
