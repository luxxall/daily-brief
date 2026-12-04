"use client";

import { formatDatePill } from "@/lib/date-utils";
import type { DigestDateEntry } from "@/types/digest";

interface DateSwitcherProps {
  selectedDate: string;
  todayDate: string;
  availableDates: DigestDateEntry[];
  onSelectDate: (date: string) => void;
  isLoading?: boolean;
}

export function DateSwitcher({
  selectedDate,
  todayDate,
  availableDates,
  onSelectDate,
  isLoading = false,
}: DateSwitcherProps) {
  const availableSet = new Set(availableDates.map((entry) => entry.digest_date));

  // Build ordered pill list: always include today first, plus up to 7 available days from DB.
  const orderedDates: string[] = [todayDate];
  for (const entry of availableDates) {
    if (!orderedDates.includes(entry.digest_date)) {
      orderedDates.push(entry.digest_date);
    }
  }
  if (!orderedDates.includes(selectedDate)) {
    orderedDates.splice(1, 0, selectedDate);
  }

  return (
    <nav
      aria-label="Wybór daty wydania"
      className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 pt-1 no-scrollbar sm:mx-0 sm:px-0"
    >
      {orderedDates.map((isoDate) => {
        const isSelected = isoDate === selectedDate;
        const hasDigest = availableSet.has(isoDate);
        const { primary, secondary } = formatDatePill(isoDate, todayDate);

        return (
          <button
            key={isoDate}
            type="button"
            disabled={isLoading && isSelected}
            onClick={() => onSelectDate(isoDate)}
            aria-pressed={isSelected}
            className={[
              "group inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-all active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              isSelected
                ? "bg-ink text-page shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
                : "bg-subtle/80 text-ink-secondary hover:bg-subtle hover:text-ink",
            ].join(" ")}
          >
            <span>{primary}</span>
            {secondary && (
              <span
                className={[
                  "tabular-nums text-[12px]",
                  isSelected ? "text-page/75" : "text-ink-muted",
                ].join(" ")}
              >
                {secondary}
              </span>
            )}
            {!hasDigest && isoDate === todayDate && (
              <span
                className={[
                  "h-1.5 w-1.5 rounded-full",
                  isSelected ? "bg-page/50" : "bg-ink-muted/50",
                ].join(" ")}
                aria-hidden="true"
                title="Brak wydania na dziś"
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}
