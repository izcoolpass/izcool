import type { Metadata } from "next";
import { ZecaAvatar } from "@/shared/ui/brand";

export const metadata: Metadata = { title: "Em manutenção", robots: { index: false } };

export default function MaintenancePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
      <ZecaAvatar size={96} />
      <h1 className="font-display text-2xl font-semibold tracking-tight">Estamos em manutenção</h1>
      <p>Voltamos em alguns minutos. Seus dados estão seguros e nada foi perdido.</p>
    </main>
  );
}
