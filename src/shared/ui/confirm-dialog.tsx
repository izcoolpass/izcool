"use client";

import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button";
import { Modal } from "./modal";

export interface ConfirmDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** A question: "Cancelar esta validação?" */
  title: string;
  description?: ReactNode;
  /** Repeats the verb: "Cancelar validação". */
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  pending?: boolean;
  destructive?: boolean;
  children?: ReactNode;
}

/** Initial focus lands on the safe button; the destructive one sits on the right (manual § Modal). */
export function ConfirmDialog({ isOpen, onOpenChange, title, description, confirmLabel, cancelLabel = "Voltar", onConfirm, pending = false, destructive = true, children }: ConfirmDialogProps) {
  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      role="alertdialog"
      dismissable={!destructive}
      title={title}
      description={description}
      icon={destructive ? <TriangleAlert /> : undefined}
      footer={
        <>
          <Button variant="outline" autoFocus onPress={() => onOpenChange(false)} isDisabled={pending}>
            {cancelLabel}
          </Button>
          <Button variant={destructive ? "danger" : "primary"} loading={pending} onPress={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
