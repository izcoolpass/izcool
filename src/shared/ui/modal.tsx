"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Dialog, Heading, Modal as AriaModal, ModalOverlay } from "react-aria-components";
import { Button } from "./button";

export interface ModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  /** Colour of the icon disc: "danger" (default) for destructive dialogs, "brand" or "neutral" otherwise. */
  tone?: "danger" | "brand" | "neutral";
  children?: ReactNode;
  footer?: ReactNode;
  /** Destructive confirmations must not close on outside click or Esc (manual § Modal). */
  dismissable?: boolean;
  role?: "dialog" | "alertdialog";
  /** "md" is the 480px default; "lg" (720px) is for long forms that use two columns. */
  size?: "md" | "lg";
}

const TONE = { danger: "bg-denied-bg text-denied", brand: "bg-brand-soft text-brand-soft-foreground", neutral: "bg-subtle text-subtle-foreground" } as const;
const WIDTH = { md: "max-w-[480px]", lg: "max-w-[720px]" } as const;

/**
 * 480px dialog, radius 16. Title is a question; the confirm button repeats the verb. Focus is trapped and restored.
 * The header and the footer stay in view and only the body scrolls, so a long form never hides its buttons.
 */
export function Modal({ isOpen, onOpenChange, title, description, icon, tone = "danger", children, footer, dismissable = true, role = "dialog", size = "md" }: ModalProps) {
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={dismissable}
      isKeyboardDismissDisabled={!dismissable}
      className="fixed inset-0 z-(--z-scrim) grid place-items-center bg-backdrop p-4"
    >
      <AriaModal className={`z-(--z-modal) flex max-h-[calc(100dvh-64px)] w-full ${WIDTH[size]} flex-col overflow-hidden rounded-sheet bg-card text-foreground shadow-lg ring-1 ring-card-ring outline-none`}>
        <Dialog role={role} className="flex min-h-0 flex-1 flex-col outline-none">
          {({ close }) => (
            <>
              <div className="flex shrink-0 items-start gap-3 px-6 pt-6">
                {icon ? <span className={`grid size-10 shrink-0 place-items-center rounded-full ${TONE[tone]} [&_svg]:size-5`}>{icon}</span> : null}
                <div className="min-w-0 flex-1">
                  <Heading slot="title" className="text-title-md">
                    {title}
                  </Heading>
                  {description ? <p className="mt-1 text-body-md text-muted-foreground">{description}</p> : null}
                </div>
                {dismissable ? (
                  <Button variant="ghost" size="icon" aria-label="Fechar" className="-mt-2 -mr-3 text-muted-foreground" onPress={close}>
                    <X />
                  </Button>
                ) : null}
              </div>
              {children ? <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 pt-4 pb-1">{children}</div> : null}
              {footer ? <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 p-6 pt-4">{footer}</div> : <div className="h-6 shrink-0" />}
            </>
          )}
        </Dialog>
      </AriaModal>
    </ModalOverlay>
  );
}
