"use client";

import { Mail } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { Form } from "react-aria-components";
import { brand } from "@/shared/config/brand";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { PasswordField } from "@/shared/ui/password-field";
import { TextField } from "@/shared/ui/text-field";
import { FormError, fieldErrors, type FormState } from "@/shared/ui/form-status";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** US2.1 — email or CPF, password, "Lembrar acesso" (manual § Login: 48px fields, eye toggle). */
export function LoginForm({ action, next }: { action: Action; next: string | null }) {
  const [state, submit, pending] = useActionState(action, null);
  return (
    <Form action={submit} className="flex flex-col gap-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <FormError state={state} title="Não foi possível entrar" />
      <TextField
        name="identifier"
        label="E-mail ou CPF"
        size="lg"
        autoComplete="username"
        autoFocus
        spellCheck="false"
        leadingIcon={<Mail />}
        errors={fieldErrors(state, "identifier")}
      />
      <PasswordField name="password" label="Senha" errors={fieldErrors(state, "password")} />
      <div className="flex items-center justify-between gap-3">
        <Checkbox name="remember" value="on" defaultSelected>
          Lembrar acesso
        </Checkbox>
        <Link href="/esqueci-senha" className="text-sm font-medium text-brand-text">
          Esqueci minha senha
        </Link>
      </div>
      <Button type="submit" size="lg" block loading={pending}>
        Entrar no {brand.name}
      </Button>
    </Form>
  );
}
