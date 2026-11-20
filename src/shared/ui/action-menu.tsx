"use client";

import { Ellipsis } from "lucide-react";
import type { ReactNode } from "react";
import { Menu, MenuItem, MenuTrigger, Popover, Separator } from "react-aria-components";
import { Button } from "./button";
import { cn } from "./cn";

export interface ActionMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  onAction: () => void;
}

/** Row actions. Destructive items go last, after a divider (manual § Menu). `pending` shows a spinner on the trigger while an action runs. */
export function ActionMenu({ label, items, pending = false }: { label: string; items: readonly ActionMenuItem[]; pending?: boolean }) {
  const safe = items.filter((i) => !i.destructive);
  const danger = items.filter((i) => i.destructive);
  const render = (item: ActionMenuItem) => (
    <MenuItem
      key={item.id}
      id={item.id}
      textValue={item.label}
      isDisabled={item.disabled}
      onAction={item.onAction}
      className={cn(
        "flex h-9 pointer-coarse:h-11 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-sm outline-none data-focused:bg-subtle data-disabled:cursor-not-allowed data-disabled:opacity-50",
        "[&_svg]:size-4 [&_svg]:text-muted-foreground",
        item.destructive && "text-denied [&_svg]:text-denied",
      )}
    >
      {item.icon}
      {item.label}
    </MenuItem>
  );
  return (
    <MenuTrigger>
      <Button variant="ghost" size="icon" aria-label={label} loading={pending} isDisabled={pending} className="text-muted-foreground">
        {pending ? null : <Ellipsis />}
      </Button>
      <Popover placement="bottom end" className="z-(--z-popover) min-w-56 rounded-card bg-card p-1.5 shadow-md ring-1 ring-border outline-none">
        <Menu className="flex flex-col outline-none">
          {safe.map(render)}
          {danger.length > 0 && safe.length > 0 ? <Separator className="my-1.5 border-t border-border" /> : null}
          {danger.map(render)}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
