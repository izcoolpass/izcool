"use client";

import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { Button, ListBox, ListBoxItem, Popover, Select, SelectValue, type Key } from "react-aria-components";
import { cn } from "./cn";
import { FieldErrors, FieldHelp, FieldLabel, fieldClass, inputClass } from "./field-parts";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectFieldProps {
  name: string;
  label: ReactNode;
  options: readonly SelectOption[];
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  description?: ReactNode;
  errors?: string[] | undefined;
  optional?: boolean;
  isDisabled?: boolean;
  isRequired?: boolean;
  className?: string;
}

/** Select with a listbox popover. `name` is submitted through RAC's hidden native select (FormData-safe). */
export function SelectField({ name, label, options, defaultValue, value, onChange, placeholder = "Selecione", description, errors, optional, isDisabled, isRequired, className }: SelectFieldProps) {
  const invalid = Boolean(errors && errors.length > 0);
  return (
    <Select
      name={name}
      placeholder={placeholder}
      defaultSelectedKey={defaultValue}
      {...(value !== undefined ? { selectedKey: value } : {})}
      onSelectionChange={(key: Key | null) => onChange?.(key === null ? "" : String(key))}
      disabledKeys={options.filter((o) => o.disabled).map((o) => o.value)}
      isDisabled={isDisabled}
      isRequired={isRequired}
      isInvalid={invalid}
      validationBehavior="aria"
      className={cn(fieldClass, className)}
    >
      <FieldLabel optional={optional}>{label}</FieldLabel>
      <Button className={cn(inputClass, "flex items-center justify-between gap-2 text-left data-focus-visible:border-focus")}>
        <SelectValue className="truncate data-placeholder:text-placeholder" />
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Button>
      <FieldHelp>{description}</FieldHelp>
      <FieldErrors errors={errors} />
      <Popover className="z-(--z-popover) w-(--trigger-width) overflow-auto rounded-card bg-card p-1.5 shadow-md ring-1 ring-border outline-none">
        <ListBox className="flex max-h-72 flex-col outline-none">
          {options.map((option) => (
            <ListBoxItem
              key={option.value}
              id={option.value}
              textValue={option.label}
              className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-sm outline-none data-disabled:cursor-not-allowed data-disabled:text-muted-foreground data-focused:bg-subtle data-selected:font-semibold"
            >
              {({ isSelected }) => (
                <>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{option.label}</span>
                    {option.description ? <span className="text-xs text-muted-foreground">{option.description}</span> : null}
                  </span>
                  {isSelected ? <Check aria-hidden className="size-4 text-brand-text" /> : null}
                </>
              )}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}
