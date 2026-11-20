"use client";

import { Printer } from "lucide-react";
import { Button } from "@/shared/ui/button";

/** Opens the browser's print dialog ("Salvar como PDF" lives there). Only the report prints. */
export function PrintButton() {
  return (
    <Button variant="secondary" onPress={() => window.print()} className="print:hidden">
      <Printer aria-hidden />
      Imprimir ou salvar PDF
    </Button>
  );
}
