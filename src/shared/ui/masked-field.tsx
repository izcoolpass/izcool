"use client";

import { useState } from "react";
import { masks, type MaskName } from "./masks";
import { TextField, type TextFieldProps } from "./text-field";

const INPUT_MODE: Record<MaskName, "numeric" | "decimal" | "tel" | "text"> = {
  cpf: "numeric",
  cnpj: "numeric",
  phone: "tel",
  cep: "numeric",
  brl: "decimal",
  memberCode: "text",
  pin: "numeric",
  date: "numeric",
  activationCode: "text",
};

export interface MaskedFieldProps extends Omit<TextFieldProps, "value" | "onChange" | "inputMode"> {
  mask: MaskName;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}

/** A TextField that formats as you type. The submitted value is the masked text; the server normalizes. */
export function MaskedField({ mask, defaultValue = "", onValueChange, ...props }: MaskedFieldProps) {
  const format = masks[mask];
  const [value, setValue] = useState(() => format(defaultValue));
  return (
    <TextField
      {...props}
      value={value}
      inputMode={INPUT_MODE[mask]}
      spellCheck="false"
      inputClassName={mask === "memberCode" || mask === "pin" || mask === "activationCode" ? "tabular uppercase tracking-wider" : "tabular"}
      onChange={(next) => {
        const formatted = format(next);
        setValue(formatted);
        onValueChange?.(formatted);
      }}
    />
  );
}
