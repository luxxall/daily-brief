"use client";

import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  FilterX,
  Inbox,
  RefreshCw,
} from "lucide-react";

export type EmptyStateVariant =
  | "unread-done"
  | "saved-empty"
  | "inbox-empty"
  | "filtered-empty"
  | "error";

interface EmptyStateProps {
  variant: EmptyStateVariant;
  errorMessage?: string | null;
  savedCount?: number;
  allCount?: number;
  onShowAll?: () => void;
  onShowSaved?: () => void;
  onShowUnread?: () => void;
  onResetFilters?: () => void;
  onRetry?: () => void;
}

export function EmptyState({
  variant,
  errorMessage,
  savedCount = 0,
  allCount = 0,
  onShowAll,
  onShowSaved,
  onShowUnread,
  onResetFilters,
  onRetry,
}: EmptyStateProps) {
  if (variant === "error") {
    return (
      <section className="rounded-[24px] border border-line bg-card px-6 py-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-600 dark:bg-rose-400/15 dark:text-rose-400">
          <AlertCircle className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
          Nie udało się wczytać skrótów
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-ink-secondary">
          {errorMessage ||
            "Sprawdź połączenie z internetem i spróbuj ponownie odświeżyć skrzynkę."}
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

  if (variant === "filtered-empty") {
    return (
      <section className="rounded-[24px] border border-line bg-card px-6 py-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-subtle text-ink-secondary">
          <FilterX className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
          Brak filmów dla wybranych filtrów
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-ink-secondary">
          W tej zakładce nie ma skrótów pasujących do aktywnej kategorii lub
          wybranego kanału.
        </p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[14px] font-medium text-page transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span>Wyczyść filtry</span>
          </button>
        )}
      </section>
    );
  }

  if (variant === "saved-empty") {
    return (
      <section className="rounded-[24px] border border-line bg-card px-6 py-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
          <Bookmark className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
          Brak zapisanych skrótów
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-ink-secondary">
          Kliknij przycisk „Zapisz” na dowolnej karcie, aby odłożyć ciekawy
          materiał na później.
        </p>
        {onShowUnread && (
          <button
            type="button"
            onClick={onShowUnread}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[14px] font-medium text-page transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span>Przejdź do nieprzeczytanych</span>
          </button>
        )}
      </section>
    );
  }

  if (variant === "unread-done") {
    return (
      <section className="rounded-[24px] border border-line bg-card px-6 py-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
          <CheckCircle2 className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
          Wszystkie filmy nadrobione
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-ink-secondary">
          Skrzynka jest pusta — jesteś na bieżąco ze wszystkimi nowymi skrótami z
          obserwowanych kanałów.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {savedCount > 0 && onShowSaved && (
            <button
              type="button"
              onClick={onShowSaved}
              className="inline-flex items-center gap-2 rounded-full bg-ink px-4.5 py-2 text-[13.5px] font-medium text-page transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span>Zapisane ({savedCount})</span>
            </button>
          )}
          {allCount > 0 && onShowAll && (
            <button
              type="button"
              onClick={onShowAll}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-4.5 py-2 text-[13.5px] font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span>Zobacz wszystkie ({allCount})</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-[24px] border border-line bg-card px-6 py-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-subtle text-ink-secondary">
        <Inbox className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
        Brak skrótów w skrzynce
      </h2>
      <p className="mx-auto mt-2 max-w-sm text-[14.5px] leading-relaxed text-ink-secondary">
        Nowe podsumowania pojawią się automatycznie po najbliższym uruchomieniu
        pipeline’u streszczającego filmy z YouTube.
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-card px-4.5 py-2 text-[13.5px] font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          <span>Odśwież</span>
        </button>
      )}
    </section>
  );
}
