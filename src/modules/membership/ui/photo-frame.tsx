import { ImageOff, UserRound } from "lucide-react";
import { cn } from "@/shared/ui/cn";

/**
 * A member photo at the card's 4:5 ratio. `url` is the app's `/api/fotos/<id>` (D90); `null` with
 * `missing` means "no photo yet", `null` without it means the photo is unavailable.
 */
export function PhotoFrame({ url, alt, missing = false, className }: { url: string | null; alt: string; missing?: boolean; className?: string }) {
  return (
    <div className={cn("grid aspect-[4/5] w-full place-items-center overflow-hidden rounded-card bg-subtle text-subtle-foreground ring-1 ring-border", className)}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- private photo checked per request (D90); the optimizer would cache it for everyone
        <img src={url} alt={alt} className="size-full object-cover" />
      ) : missing ? (
        <UserRound aria-hidden className="size-1/2 stroke-1" />
      ) : (
        <span className="flex flex-col items-center gap-1 p-3 text-center text-label-sm">
          <ImageOff aria-hidden className="size-6" />
          Foto indisponível agora. Atualize a página.
        </span>
      )}
    </div>
  );
}
