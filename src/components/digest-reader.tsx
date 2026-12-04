"use client";

import { ArrowUp, CheckCircle2 } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { CategoryFilter, type CategoryOption } from "@/components/category-filter";
import { DateSwitcher } from "@/components/date-switcher";
import { DigestCard } from "@/components/digest-card";
import { DigestContentSkeleton } from "@/components/digest-skeleton";
import { EmptyState } from "@/components/empty-state";
import { SummaryCard } from "@/components/summary-card";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  formatDayMonthGenitive,
  formatHeaderDate,
  formatPolishPlural,
} from "@/lib/date-utils";
import { fetchDigestByDate, fetchRecentDigestDates } from "@/lib/supabase";
import {
  sortCategoriesCanonically,
  type DigestDateEntry,
  type DigestWithItems,
} from "@/types/digest";

interface DigestReaderProps {
  initialDate: string;
  todayDate: string;
  initialAvailableDates: DigestDateEntry[];
  initialData: DigestWithItems | null;
  initialError: string | null;
}

export function DigestReader({
  initialDate,
  todayDate,
  initialAvailableDates,
  initialData,
  initialError,
}: DigestReaderProps) {
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [availableDates, setAvailableDates] = useState<DigestDateEntry[]>(
    initialAvailableDates
  );
  const [data, setData] = useState<DigestWithItems | null>(initialData);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(initialError);

  const cacheRef = useRef<Map<string, DigestWithItems | null>>(
    new Map(initialError ? [] : [[initialDate, initialData]])
  );
  const requestIdRef = useRef<number>(0);

  const syncUrlDate = useCallback(
    (isoDate: string) => {
      if (typeof window === "undefined") return;
      const targetUrl =
        isoDate === todayDate ? "/" : `/?date=${encodeURIComponent(isoDate)}`;
      window.history.replaceState(null, "", targetUrl);
    },
    [todayDate]
  );

  const loadDate = useCallback(
    async (isoDate: string, options?: { forceRefresh?: boolean }) => {
      const forceRefresh = options?.forceRefresh ?? false;

      setSelectedDate(isoDate);
      setSelectedCategory(null);
      setError(null);
      syncUrlDate(isoDate);

      if (!forceRefresh && cacheRef.current.has(isoDate)) {
        setData(cacheRef.current.get(isoDate) ?? null);
        setIsLoading(false);
        return;
      }

      const currentRequestId = ++requestIdRef.current;
      setIsLoading(true);

      try {
        const [fetchedDigest, refreshedDates] = await Promise.all([
          fetchDigestByDate(isoDate),
          forceRefresh
            ? fetchRecentDigestDates(7).catch(() => null)
            : Promise.resolve(null),
        ]);

        if (requestIdRef.current !== currentRequestId) {
          return;
        }

        cacheRef.current.set(isoDate, fetchedDigest);
        setData(fetchedDigest);
        if (refreshedDates) {
          setAvailableDates(refreshedDates);
        }
      } catch (err) {
        if (requestIdRef.current !== currentRequestId) {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Wystąpił nieoczekiwany błąd podczas pobierania danych."
        );
      } finally {
        if (requestIdRef.current === currentRequestId) {
          setIsLoading(false);
        }
      }
    },
    [syncUrlDate]
  );

  const handleSelectDate = useCallback(
    (isoDate: string) => {
      if (isoDate === selectedDate && !error) {
        return;
      }
      void loadDate(isoDate);
    },
    [selectedDate, error, loadDate]
  );

  const handleRetry = useCallback(() => {
    void loadDate(selectedDate, { forceRefresh: true });
  }, [selectedDate, loadDate]);

  // Ensure items are always sorted descending by priority.
  const sortedItems = useMemo(() => {
    if (!data?.items) return [];
    return [...data.items].sort((a, b) => b.priority - a.priority);
  }, [data]);

  // Extract categories present in the currently displayed edition with counts.
  const categoryOptions: CategoryOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of sortedItems) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    const orderedNames = sortCategoriesCanonically(Array.from(counts.keys()));
    return orderedNames.map((name) => ({
      name,
      count: counts.get(name) ?? 0,
    }));
  }, [sortedItems]);

  const visibleItems = useMemo(() => {
    if (!selectedCategory) return sortedItems;
    return sortedItems.filter((item) => item.category === selectedCategory);
  }, [sortedItems, selectedCategory]);

  const latestAvailableDate = availableDates[0]?.digest_date ?? null;
  const isTodaySelected = selectedDate === todayDate;

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="sticky top-0 z-20 border-b border-line bg-header backdrop-blur-xl pt-safe">
        <div className="mx-auto max-w-[680px] px-4 pb-3 pt-3 sm:px-6 sm:pb-3.5 sm:pt-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[#161618] shadow-[0_1px_3px_rgba(0,0,0,0.18)] ring-1 ring-white/10"
                aria-hidden="true"
              >
                <svg
                  viewBox="0 0 36 36"
                  className="h-5 w-5"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <rect x="4" y="4" width="28" height="28" rx="6" fill="#F9F9FB" />
                  <circle cx="11.5" cy="11.5" r="2.6" fill="#007AFF" />
                  <rect x="16" y="9.8" width="11.5" height="3.4" rx="1.7" fill="#1C1C1E" />
                  <rect x="8.8" y="16.8" width="18.7" height="2.4" rx="1.2" fill="#3A3A3C" />
                  <rect x="8.8" y="21.2" width="18.7" height="2.4" rx="1.2" fill="#8E8E93" />
                  <rect x="8.8" y="25.6" width="12.2" height="2.4" rx="1.2" fill="#AEAEB2" />
                </svg>
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-[18px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[19px]">
                  Daily Brief
                </h1>
                <p className="truncate text-[12.5px] font-medium text-ink-muted">
                  {formatHeaderDate(selectedDate)}
                </p>
              </div>
            </div>

            <ThemeToggle />
          </div>

          <div className="mt-2.5">
            <DateSwitcher
              selectedDate={selectedDate}
              todayDate={todayDate}
              availableDates={availableDates}
              onSelectDate={handleSelectDate}
              isLoading={isLoading}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[680px] flex-1 px-4 pb-14 pt-5 sm:px-6 sm:pt-6">
        {isLoading ? (
          <DigestContentSkeleton />
        ) : error ? (
          <EmptyState
            variant="error"
            selectedDate={selectedDate}
            todayDate={todayDate}
            errorMessage={error}
            onRetry={handleRetry}
          />
        ) : !data ? (
          <EmptyState
            variant="empty"
            selectedDate={selectedDate}
            todayDate={todayDate}
            latestAvailableDate={latestAvailableDate}
            onSelectDate={handleSelectDate}
          />
        ) : (
          <div className="space-y-5">
            <SummaryCard digest={data.digest} itemCount={sortedItems.length} />

            {categoryOptions.length > 0 && (
              <CategoryFilter
                categories={categoryOptions}
                totalCount={sortedItems.length}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
              />
            )}

            <section aria-label="Wiadomości dnia" className="space-y-3">
              {visibleItems.map((item) => (
                <DigestCard key={item.id} item={item} />
              ))}
            </section>

            <footer className="pt-4">
              <div className="rounded-[22px] border border-line bg-card/70 px-6 py-8 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-subtle text-ink-secondary">
                  <CheckCircle2
                    className="h-5 w-5"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </div>

                <p className="mt-3 text-[16px] font-semibold tracking-[-0.01em] text-ink">
                  {isTodaySelected
                    ? "To wszystko na dziś"
                    : "To wszystko z tego wydania"}
                </p>

                <p className="mt-1 text-[13.5px] leading-relaxed text-ink-muted">
                  {selectedCategory
                    ? `Wyświetlono ${formatPolishPlural(
                        visibleItems.length,
                        "temat",
                        "tematy",
                        "tematów"
                      )} w kategorii „${selectedCategory}”.`
                    : `Koniec prasówki z ${formatDayMonthGenitive(
                        data.digest.digest_date
                      )} — jesteś na bieżąco.`}
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {selectedCategory && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(null)}
                      className="inline-flex items-center rounded-full bg-ink px-4 py-1.5 text-[13px] font-medium text-page transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      Pokaż wszystkie ({sortedItems.length})
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={scrollToTop}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3.5 py-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <ArrowUp className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    <span>Wróć na górę</span>
                  </button>
                </div>
              </div>
            </footer>
          </div>
        )}
      </main>
    </div>
  );
}
