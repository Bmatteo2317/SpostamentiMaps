"use client";

import { MONTHS, MONTHS_SHORT } from "@/lib/format";
import { Chip } from "./ui";

type Props = {
  years: number[];
  year: number | "all";
  month: number | "all";
  onYear: (value: number | "all") => void;
  onMonth: (value: number | "all") => void;
  active: boolean;
  onReset: () => void;
};

export default function FilterBar({ years, year, month, onYear, onMonth, active, onReset }: Props) {
  return (
    <div className="rounded-2xl border border-ink/[0.07] bg-white p-3 shadow-card">
      <div className="flex items-center justify-between px-1 pb-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">Periodo</span>
        {active ? (
          <button
            type="button"
            onClick={onReset}
            className="text-[11px] font-medium text-brand-700 hover:underline"
          >
            Azzera filtro
          </button>
        ) : (
          <span className="text-[11px] text-ink-mute">Tutti gli anni</span>
        )}
      </div>

      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
        <Chip active={year === "all"} onClick={() => onYear("all")}>
          Tutti
        </Chip>
        {years.map((value) => (
          <Chip key={value} active={year === value} onClick={() => onYear(value)}>
            {value}
          </Chip>
        ))}
      </div>

      {year !== "all" ? (
        <div className="mt-2 border-t border-ink/[0.07] pt-2">
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
            <Chip active={month === "all"} onClick={() => onMonth("all")}>
              Tutti i mesi
            </Chip>
            {MONTHS.map((label, index) => (
              <Chip key={label} active={month === index} onClick={() => onMonth(index)}>
                {MONTHS_SHORT[index]}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
