"use client";

import { Eye, EyeOff, Lock } from "lucide-react";
import { useState } from "react";
import { Button as AriaButton } from "react-aria-components";
import { TextField, type TextFieldProps } from "./text-field";

/** Password input with a show/hide toggle (manual § Login: "senha com olho"). */
export function PasswordField({ autoComplete = "current-password", size = "lg", ...props }: Omit<TextFieldProps, "type" | "leadingIcon" | "trailing">) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      size={size}
      type={visible ? "text" : "password"}
      autoComplete={autoComplete}
      spellCheck="false"
      leadingIcon={<Lock />}
      trailing={
        <AriaButton
          aria-label={visible ? "Esconder senha" : "Mostrar senha"}
          onPress={() => setVisible((v) => !v)}
          className="grid size-11 place-items-center rounded-control text-muted-foreground outline-none data-focus-visible:ring-2 data-focus-visible:ring-focus data-hovered:text-foreground [&_svg]:size-5"
        >
          {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </AriaButton>
      }
    />
  );
}
