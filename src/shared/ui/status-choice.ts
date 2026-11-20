/** How one status option of a StatusReasonDialog behaves when it is the selected one. */
export interface StatusChoice {
  /** The verb on the confirm button: "Encerrar vínculo". */
  confirmLabel: string;
  /** Danger button and a dialog that Esc / outside click cannot dismiss. */
  destructive?: boolean;
  /** Shows the "não tem volta" warning; implies a destructive confirmation. */
  irreversible?: boolean;
}

export interface ResolvedChoice {
  confirmLabel: string;
  destructive: boolean;
  irreversible: boolean;
}

/** Pure mapping from the selected status to the confirmation behaviour; unknown choices stay reversible. */
export function resolveChoice(choices: Readonly<Record<string, StatusChoice>> | undefined, selected: string): ResolvedChoice {
  const choice = choices?.[selected];
  const irreversible = choice?.irreversible === true;
  return { confirmLabel: choice?.confirmLabel ?? "Confirmar", destructive: irreversible || choice?.destructive === true, irreversible };
}
