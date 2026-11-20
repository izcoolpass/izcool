"use client";

import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { ActionMenu } from "@/shared/ui/action-menu";
import { Button } from "@/shared/ui/button";
import { Card, CardHeader } from "@/shared/ui/card";
import { Checkbox } from "@/shared/ui/checkbox";
import { ChipGroup, Segmented } from "@/shared/ui/chips";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { DropZone } from "@/shared/ui/drop-zone";
import { MaskedField } from "@/shared/ui/masked-field";
import { Radio, RadioCard, RadioGroup } from "@/shared/ui/radio";
import { SelectField } from "@/shared/ui/select-field";
import { Switch } from "@/shared/ui/switch";
import { Tabs } from "@/shared/ui/tabs";
import { TextField } from "@/shared/ui/text-field";
import { TextareaField } from "@/shared/ui/textarea-field";
import { toast } from "@/shared/ui/toast-store";
import { Tooltip } from "@/shared/ui/tooltip";

export function ButtonsDemo() {
  return (
    <Card>
      <CardHeader title="Botões" description="Um primário por tela. Rótulo é verbo + objeto." />
      <div className="flex flex-wrap items-center gap-3">
        <Button>
          <Plus /> Cadastrar aluno
        </Button>
        <Button variant="secondary">Exportar CSV</Button>
        <Button variant="outline">Ver detalhes</Button>
        <Button variant="ghost">Reenviar convite</Button>
        <Button variant="danger">Excluir registro</Button>
        <Button variant="approved">Confirmar uso</Button>
        <Button variant="inverse">Encerrar turno</Button>
        <Button loading>Salvando</Button>
        <Button isDisabled>Indisponível</Button>
        <Tooltip content="Editar aluno">
          <Button variant="outline" size="icon" aria-label="Editar aluno">
            <Pencil />
          </Button>
        </Tooltip>
      </div>
      <div className="mt-4 max-w-sm">
        <Button size="counter" variant="approved">
          Confirmar uso
        </Button>
      </div>
    </Card>
  );
}

export function FieldsDemo() {
  return (
    <Card>
      <CardHeader title="Campos" description="Rótulo acima; marque o que é opcional." />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nome completo" name="fullName" placeholder="Como está na matrícula" />
        <MaskedField label="CPF" name="cpf" mask="cpf" description="Só números ou com pontuação." />
        <MaskedField label="Celular" name="phone" mask="phone" optional />
        <MaskedField label="Valor da compra" name="amount" mask="brl" leadingIcon={<span className="text-sm">R$</span>} />
        <TextField label="E-mail" name="email" type="email" errors={["Informe um e-mail válido, como nome@escola.com."]} />
        <TextField label="Buscar" name="q" leadingIcon={<Search />} placeholder="Nome, código ou CPF" />
        <SelectField
          name="category"
          label="Categoria"
          options={[
            { value: "food", label: "Alimentação" },
            { value: "books", label: "Livraria" },
            { value: "gym", label: "Academia", description: "Em breve", disabled: true },
          ]}
        />
        <TextareaField label="Motivo" name="note" maxLength={280} optional />
      </div>
      <div className="mt-4">
        <DropZone name="photo" accept={["image/jpeg", "image/png", "image/webp"]} maxBytes={5 * 1024 * 1024} title="Escolher foto" hint="ou arraste aqui · JPG, PNG ou WebP até 5 MB" />
      </div>
    </Card>
  );
}

export function ChoicesDemo() {
  const [chip, setChip] = useState("all");
  const [view, setView] = useState("list");
  return (
    <Card>
      <CardHeader title="Escolhas" />
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Checkbox name="terms" description="Versão 2026-09">
            Li e aceito os termos de uso
          </Checkbox>
          <Switch defaultSelected>Receber promoções</Switch>
          <RadioGroup label="Modo do valor" name="mode" defaultValue="estimated">
            <Radio value="estimated">Estimado (ticket médio)</Radio>
            <Radio value="real">Real (atendente digita)</Radio>
          </RadioGroup>
        </div>
        <RadioGroup label="Benefício" name="benefit" defaultValue="b1">
          <RadioCard value="b1" tone="approved" title="Almoço executivo" description="Seg a sex, 11h–15h" emphasis="20% OFF" />
          <RadioCard value="b2" tone="approved" title="Sobremesa grátis" description="Uma por visita" emphasis="Brinde" />
        </RadioGroup>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <ChipGroup aria-label="Filtrar por categoria" value={chip} onChange={setChip} options={[{ value: "all", label: "Todos" }, { value: "food", label: "Alimentação" }, { value: "books", label: "Livraria" }]} />
        <Segmented aria-label="Visualização" value={view} onChange={setView} options={[{ value: "list", label: "Lista" }, { value: "grid", label: "Grade" }]} />
      </div>
    </Card>
  );
}

export function OverlaysDemo() {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <CardHeader title="Sobreposições" description="Modal com foco preso, toasts e menu de ações." />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="danger-outline" onPress={() => setOpen(true)}>
          Cancelar validação
        </Button>
        <Button variant="secondary" onPress={() => toast.success("Aluno cadastrado.", { description: "O convite foi enviado por e-mail." })}>
          Toast de sucesso
        </Button>
        <Button variant="secondary" onPress={() => toast.error("Não foi possível salvar.", { description: "Tente de novo em instantes." })}>
          Toast de erro
        </Button>
        <Button variant="secondary" onPress={() => toast.info("Parceiro pausado.", { action: { label: "Desfazer", onAction: () => toast.success("Parceiro reativado.") } })}>
          Toast com desfazer
        </Button>
        <ActionMenu
          label="Ações do aluno"
          items={[
            { id: "edit", label: "Editar dados", icon: <Pencil />, onAction: () => toast.info("Editar") },
            { id: "delete", label: "Excluir", icon: <Trash2 />, destructive: true, onAction: () => setOpen(true) },
          ]}
        />
      </div>
      <div className="mt-4">
        <Tabs label="Segurança" tabs={[{ id: "events", label: "Eventos", content: <p className="text-body-md text-muted-foreground">Eventos agrupados.</p> }, { id: "audit", label: "Trilha", content: <p className="text-body-md text-muted-foreground">Trilha de auditoria.</p> }]} />
      </div>
      <ConfirmDialog
        isOpen={open}
        onOpenChange={setOpen}
        title="Cancelar esta validação?"
        description="A cota do aluno volta e o registro fica marcado como cancelado."
        confirmLabel="Cancelar validação"
        onConfirm={() => {
          setOpen(false);
          toast.success("Validação cancelada.");
        }}
      />
    </Card>
  );
}
