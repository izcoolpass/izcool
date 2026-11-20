"use client";

import type { ReactNode } from "react";
import { Tab, TabList, TabPanel, Tabs as AriaTabs, type Key } from "react-aria-components";

export interface TabSpec {
  id: string;
  label: ReactNode;
  content: ReactNode;
}

/** 44px tabs with a 2px brand underline on the active one (manual § Abas). */
export function Tabs({ label, tabs, defaultTab, onChange }: { label: string; tabs: readonly TabSpec[]; defaultTab?: string; onChange?: (id: string) => void }) {
  return (
    <AriaTabs defaultSelectedKey={defaultTab} onSelectionChange={(k: Key) => onChange?.(String(k))}>
      <TabList aria-label={label} className="flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((t) => (
          <Tab
            key={t.id}
            id={t.id}
            className="relative h-11 cursor-pointer px-3.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none data-focus-visible:outline-2 data-focus-visible:outline-focus data-selected:font-semibold data-selected:text-foreground data-selected:after:absolute data-selected:after:inset-x-2.5 data-selected:after:-bottom-px data-selected:after:h-0.5 data-selected:after:rounded-sm data-selected:after:bg-brand"
          >
            {t.label}
          </Tab>
        ))}
      </TabList>
      {tabs.map((t) => (
        <TabPanel key={t.id} id={t.id} className="pt-4 outline-none">
          {t.content}
        </TabPanel>
      ))}
    </AriaTabs>
  );
}
