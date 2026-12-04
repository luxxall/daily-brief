"use client";

import { AlertCircle, ArrowRight, RefreshCw, Sunrise } from "lucide-react";
import { formatDayMonthGenitive } from "@/lib/date-utils";

interface EmptyStateProps {
  variant: "empty" | "error";
  selectedDate: string;
  todayDate: string;
  latestAvailableDate?: string | null;
  errorMessage?: string | null;
  onSelectDate?: (date: string) => void;
  onRetry?: () => void;
}

export function EmptyState({
  variant,
  selectedDate,
  todayDate,
  latestAvailableDate,
  errorMessage,
  onSelectDate,
  onRetry,
}: EmptyStateProps) {
  if (variant === "error") {
    return (
      <section className="rounded-[24px] border border-line bg-card px-6 py-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 dark:bg-rose-400/15 dark:text-rose-400">
          <AlertCircle className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
          Nie udało się wczytać prasówki
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-ink-secondary">
          {errorMessage ||
            "Sprawdź połączenie z internetem i spróbuj odświeżyć wydanie."}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[14px] font-medium text-page transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Spróbuj ponownie</span>
          </button>
        )}
      </section>
    );
  }

  const isToday = selectedDate === todayDate;
  const formattedDay = formatDayMonthGenitive(selectedDate);
  const canJumpToLatest =
    Boolean(latestAvailableDate) &&
    latestAvailableDate !== selectedDate &&
    Boolean(onSelectDate);

  return (
    <section className="rounded-[24px] border border-line bg-card px-6 py-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-subtle text-ink-secondary">
        <Sunrise className="h-6 w-6" strokeWidth={1.7} aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
        {isToday
          ? "Dzisiejsze wydanie jeszcze się nie pojawiło"
          : `Brak wydania z ${formattedDay}`}
      </h2>
      <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-ink-secondary">
        {isToday
          ? "Poranna prasówka pojawia się codziennie po automatycznej syntezie źródeł. Zajrzyj za chwilę lub wybierz wcześniejszy dzień."
          : "Dla wybranej daty nie zapisano podsumowania wiadomości w bazie."}
      </p>

      {canJumpToLatest && latestAvailableDate && onSelectDate && (
        <button
          type="button"
          onClick={() => onSelectDate(latestAvailableDate)}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[14px] font-medium text-page transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span>
            Przejdź do ostatniego wydania (
            {formatDayMonthGenitive(latestAvailableDate)})
          </span>
          <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}
