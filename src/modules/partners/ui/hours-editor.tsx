"use client";

import { Copy, Eraser, Moon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/text-field";
import { DAY_LABEL, DAYS, type Day, type OpeningHours } from "../domain/location";

type Row = { open: string; close: string };
type Rows = Record<Day, Row>;

const WEEKDAYS: readonly Day[] = ["tue", "wed", "thu", "fri"];

const rowsOf = (hours: OpeningHours): Rows => Object.fromEntries(DAYS.map((d) => [d, { open: hours[d]?.[0]?.[0] ?? "", close: hours[d]?.[0]?.[1] ?? "" }])) as Rows;

/**
 * Opening and closing time of each weekday; both empty means closed. Monday can be copied to the
 * other weekdays or to every day, so a store that opens at the same time all week types it once.
 */
export function HoursEditor({ initial, errors }: { initial: OpeningHours; errors: (field: string) => string[] | undefined }) {
  const [rows, setRows] = useState<Rows>(() => rowsOf(initial));
  const set = (day: Day, part: keyof Row, value: string) => setRows((r) => ({ ...r, [day]: { ...r[day], [part]: value } }));
  const copyMonday = (days: readonly Day[]) => setRows((r) => Object.fromEntries(DAYS.map((d) => [d, days.includes(d) ? { ...r.mon } : r[d]])) as Rows);
  const mondayEmpty = rows.mon.open === "" && rows.mon.close === "";

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">Horário de funcionamento</legend>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" isDisabled={mondayEmpty} onPress={() => copyMonday(WEEKDAYS)}>
          <Copy aria-hidden />
          Repetir a segunda de terça a sexta
        </Button>
        <Button variant="secondary" size="sm" isDisabled={mondayEmpty} onPress={() => copyMonday(DAYS.filter((d) => d !== "mon"))}>
          <Copy aria-hidden />
          Repetir em todos os dias
        </Button>
        <Button variant="ghost" size="sm" onPress={() => setRows(rowsOf({}))}>
          <Eraser aria-hidden />
          Limpar
        </Button>
      </div>
      {mondayEmpty ? <p className="text-label-sm text-muted-foreground">Preencha a segunda-feira para poder repetir o horário nos outros dias.</p> : null}
      <div className="grid gap-2 sm:grid-cols-2">
        {DAYS.map((day) => {
          const closed = rows[day].open === "" && rows[day].close === "";
          return (
            <div key={day} className="flex flex-col gap-2 rounded-card bg-subtle p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-label-md">{DAY_LABEL[day]}</span>
                {closed ? <span className="inline-flex items-center gap-1 text-label-sm text-muted-foreground"><Moon aria-hidden className="size-3.5" />Fechado</span> : null}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <TextField type="time" name={`hours_${day}_open`} label={<><span aria-hidden>Abre</span><span className="sr-only">Abre {DAY_LABEL[day]}</span></>} value={rows[day].open} onChange={(v) => set(day, "open", v)} errors={errors(`hours_${day}_open`)} />
                <TextField type="time" name={`hours_${day}_close`} label={<><span aria-hidden>Fecha</span><span className="sr-only">Fecha {DAY_LABEL[day]}</span></>} value={rows[day].close} onChange={(v) => set(day, "close", v)} errors={errors(`hours_${day}_close`)} />
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-label-sm text-muted-foreground">Dia sem horário preenchido conta como fechado.</p>
    </fieldset>
  );
}
