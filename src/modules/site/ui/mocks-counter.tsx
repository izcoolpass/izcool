import { CircleCheck, Delete, LockKeyhole, Store, UserRound } from "lucide-react";
import { cn } from "@/shared/ui/cn";
import { IconChip } from "./parts";

/** The counter verdict as the store sees it (a mirror of the real screen, with fictional data). Decorative. */
export function CounterMock({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("w-full overflow-hidden rounded-3xl bg-white text-night shadow-lg", className)}>
      <div className="flex h-14 items-center justify-between bg-neutral-950 px-5 text-ice">
        <span className="flex items-center gap-2 text-[15px] font-semibold">
          <Store className="size-4.5" />
          Livraria Página Um
        </span>
        <span className="text-sm text-ice/75">Bruno Sá</span>
      </div>
      <div className="flex flex-col gap-2 px-4 pt-4">
        <span className="text-[13px] font-semibold text-neutral-700">CPF ou código da carteirinha</span>
        <span className="flex h-12 items-center rounded-card border border-border-strong bg-subtle px-3.5 font-display text-lg font-bold tracking-wide">AB12-CD34</span>
      </div>
      <div className="p-4">
        <div className="rounded-2xl bg-mint">
          <p className="flex items-center justify-center gap-2.5 px-4 py-3.5 font-display text-lg font-extrabold md:text-xl">
            <CircleCheck className="size-7" />
            Pode conceder o desconto
          </p>
          <div className="m-2.5 mt-0 flex items-center gap-4 rounded-card bg-white p-4">
            <span className="grid h-30 w-24 shrink-0 place-items-end overflow-hidden rounded-card bg-linear-160 from-subtle to-muted text-brand-text/60">
              <UserRound className="-mb-2 size-20 stroke-1" />
            </span>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="font-display text-xl leading-6 font-extrabold">Ana Beatriz Lima</span>
              <span className="text-[13px] text-neutral-700">Aluno · Colégio Aurora</span>
              <span className="font-display text-sm font-semibold">AB12-CD34</span>
              <span className="inline-flex h-6 w-fit items-center gap-1 rounded-full bg-mint-soft px-3 text-xs font-medium">
                <CircleCheck className="size-3" />
                Credencial válida
              </span>
            </span>
          </div>
        </div>
        <span className="mt-3 flex h-14 items-center justify-center rounded-card bg-mint text-lg font-semibold">Confirmar uso</span>
      </div>
    </div>
  );
}

/** The store's PIN pad that opens a shift (decorative, four digits typed so far: two). */
export function PinMock({ className }: { className?: string }) {
  const keys = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"]];
  const key = (k: string) => (
    <span key={k} className="grid size-16 place-items-center rounded-full bg-subtle font-display text-2xl font-bold">
      {k}
    </span>
  );
  return (
    <div aria-hidden className={cn("flex w-full max-w-85 flex-col items-center gap-4.5 rounded-[1.75rem] bg-white p-7 text-night shadow-lg", className)}>
      <IconChip icon={LockKeyhole} size={52} />
      <div className="text-center">
        <p className="font-display text-[22px] leading-7 font-bold">Abrir o turno</p>
        <p className="text-sm text-neutral-700">Digite o PIN de 4 números</p>
      </div>
      <div className="flex gap-3.5">
        {[1, 1, 0, 0].map((filled, i) => (
          <span key={i} className={cn("size-4 rounded-full", filled ? "bg-brand" : "bg-border")} />
        ))}
      </div>
      <div className="flex flex-col gap-2.5">
        {keys.map((row) => (
          <div key={row.join("")} className="flex gap-2.5">{row.map(key)}</div>
        ))}
        <div className="flex gap-2.5">
          <span className="size-16" />
          {key("0")}
          <span className="grid size-16 place-items-center text-neutral-700">
            <Delete className="size-6.5" />
          </span>
        </div>
      </div>
    </div>
  );
}
