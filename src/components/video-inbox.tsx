"use client";

import { ArrowUp, CheckCheck, RefreshCw, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CategoryFilter,
  type CategoryOption,
} from "@/components/category-filter";
import { ChannelFilter, type ChannelOption } from "@/components/channel-filter";
import { EmptyState } from "@/components/empty-state";
import { InboxContentSkeleton } from "@/components/inbox-skeleton";
import { ThemeToggle } from "@/components/theme-toggle";
import { VideoSummaryCard } from "@/components/video-summary-card";
import { formatPolishPlural } from "@/lib/date-utils";
import {
  fetchVideoSummaries,
  updateVideoSummariesFlags,
  updateVideoSummaryFlags,
} from "@/lib/supabase";
import {
  sortCategoriesCanonically,
  type InboxTab,
  type VideoSummary,
  type VideoSummaryFlagPatch,
} from "@/types/video-summary";

interface VideoInboxProps {
  initialVideos: VideoSummary[];
  initialError: string | null;
  initialNowIso: string;
}

interface ToastState {
  id: number;
  message: string;
  variant: "info" | "error";
  undo?: {
    videoIds: string[];
    field: keyof VideoSummaryFlagPatch;
    value: boolean;
  };
}

const TAB_DEFINITIONS: ReadonlyArray<{ id: InboxTab; label: string }> = [
  { id: "unread", label: "Do przeczytania" },
  { id: "saved", label: "Zapisane" },
  { id: "all", label: "Wszystkie" },
];

export function VideoInbox({
  initialVideos,
  initialError,
  initialNowIso,
}: VideoInboxProps) {
  const [videos, setVideos] = useState<VideoSummary[]>(initialVideos);
  const [activeTab, setActiveTab] = useState<InboxTab>("unread");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<string | null>(null);
  const [retainedInUnreadIds, setRetainedInUnreadIds] = useState<Set<string>>(
    () => new Set()
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(initialError);
  const [nowIso, setNowIso] = useState<string>(initialNowIso);
  const [toast, setToast] = useState<ToastState | null>(null);

  const videosRef = useRef<VideoSummary[]>(videos);
  useEffect(() => {
    videosRef.current = videos;
  }, [videos]);

  const mutationSeqRef = useRef<Map<string, number>>(new Map());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastIdRef = useRef<number>(0);

  const retainInUnread = useCallback((videoId: string) => {
    setRetainedInUnreadIds((prev) => {
      if (prev.has(videoId)) return prev;
      const next = new Set(prev);
      next.add(videoId);
      return next;
    });
  }, []);

  const releaseFromUnread = useCallback((videoId: string) => {
    setRetainedInUnreadIds((prev) => {
      if (!prev.has(videoId)) return prev;
      const next = new Set(prev);
      next.delete(videoId);
      return next;
    });
  }, []);

  const clearRetainedInUnread = useCallback(() => {
    setRetainedInUnreadIds((prev) => (prev.size > 0 ? new Set() : prev));
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      variant: "info" | "error",
      undo?: ToastState["undo"]
    ) => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      const nextId = ++toastIdRef.current;
      setToast({ id: nextId, message, variant, undo });

      toastTimerRef.current = setTimeout(() => {
        setToast((current) => (current?.id === nextId ? null : current));
        toastTimerRef.current = null;
      }, 4_500);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleRefresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const freshVideos = await fetchVideoSummaries();
      clearRetainedInUnread();
      setVideos(freshVideos);
      setNowIso(new Date().toISOString());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Wystąpił nieoczekiwany błąd podczas odświeżania skrzynki."
      );
    } finally {
      setIsLoading(false);
    }
  }, [clearRetainedInUnread]);

  const mutateFlag = useCallback(
    async (
      videoId: string,
      field: keyof VideoSummaryFlagPatch,
      nextValue: boolean,
      options?: { isUndo?: boolean; silent?: boolean }
    ) => {
      const currentVideo = videosRef.current.find((item) => item.id === videoId);
      if (!currentVideo) return;

      const previousValue = currentVideo[field];
      if (previousValue === nextValue) return;

      const seqKey = `${videoId}:${field}`;
      const nextSeq = (mutationSeqRef.current.get(seqKey) ?? 0) + 1;
      mutationSeqRef.current.set(seqKey, nextSeq);

      // Keep ref immediately consistent for rapid follow-up actions
      videosRef.current = videosRef.current.map((item) =>
        item.id === videoId ? { ...item, [field]: nextValue } : item
      );

      // Optimistic update
      setVideos((prev) =>
        prev.map((item) =>
          item.id === videoId ? { ...item, [field]: nextValue } : item
        )
      );

      if (
        field === "is_read" &&
        nextValue === true &&
        activeTab === "unread" &&
        !options?.isUndo &&
        !options?.silent
      ) {
        showToast("Oznaczono jako przeczytane", "info", {
          videoIds: [videoId],
          field: "is_read",
          value: false,
        });
      } else if (
        field === "is_saved" &&
        nextValue === false &&
        activeTab === "saved" &&
        !options?.isUndo &&
        !options?.silent
      ) {
        showToast("Usunięto z zapisanych", "info", {
          videoIds: [videoId],
          field: "is_saved",
          value: true,
        });
      }

      try {
        const updated = await updateVideoSummaryFlags(videoId, {
          [field]: nextValue,
        });

        if (mutationSeqRef.current.get(seqKey) !== nextSeq) {
          return;
        }

        videosRef.current = videosRef.current.map((item) =>
          item.id === videoId ? { ...item, [field]: updated[field] } : item
        );
        setVideos((prev) =>
          prev.map((item) =>
            item.id === videoId ? { ...item, [field]: updated[field] } : item
          )
        );
        if (field === "is_read" && updated.is_read === false) {
          releaseFromUnread(videoId);
        }
      } catch {
        if (mutationSeqRef.current.get(seqKey) !== nextSeq) {
          return;
        }

        // Roll back only the failed field
        videosRef.current = videosRef.current.map((item) =>
          item.id === videoId ? { ...item, [field]: previousValue } : item
        );
        setVideos((prev) =>
          prev.map((item) =>
            item.id === videoId ? { ...item, [field]: previousValue } : item
          )
        );
        if (field === "is_read" && previousValue === false) {
          releaseFromUnread(videoId);
        }

        showToast(
          "Nie udało się zapisać zmiany. Spróbuj ponownie.",
          "error"
        );
      }
    },
    [activeTab, releaseFromUnread, showToast]
  );

  const mutateFlagBatch = useCallback(
    async (
      videoIds: string[],
      field: keyof VideoSummaryFlagPatch,
      nextValue: boolean,
      options?: { isUndo?: boolean }
    ) => {
      const targetIdSet = new Set(videoIds);
      const targets = videosRef.current.filter(
        (item) => targetIdSet.has(item.id) && item[field] !== nextValue
      );
      if (targets.length === 0) return;

      const idsToUpdate = targets.map((item) => item.id);
      const previousValues = new Map<string, boolean>(
        targets.map((item) => [item.id, item[field]])
      );
      const seqById = new Map<string, number>();

      for (const id of idsToUpdate) {
        const seqKey = `${id}:${field}`;
        const nextSeq = (mutationSeqRef.current.get(seqKey) ?? 0) + 1;
        mutationSeqRef.current.set(seqKey, nextSeq);
        seqById.set(id, nextSeq);
      }

      const updateIdSet = new Set(idsToUpdate);

      // Optimistic update
      setVideos((prev) =>
        prev.map((item) =>
          updateIdSet.has(item.id) ? { ...item, [field]: nextValue } : item
        )
      );

      if (field === "is_read" && nextValue === true && !options?.isUndo) {
        showToast(
          `Oznaczono ${formatPolishPlural(
            idsToUpdate.length,
            "film",
            "filmy",
            "filmów"
          )} jako przeczytane`,
          "info",
          {
            videoIds: idsToUpdate,
            field: "is_read",
            value: false,
          }
        );
      }

      try {
        const updatedRows = await updateVideoSummariesFlags(idsToUpdate, {
          [field]: nextValue,
        });
        const updatedById = new Map(updatedRows.map((row) => [row.id, row]));

        setVideos((prev) =>
          prev.map((item) => {
            const expectedSeq = seqById.get(item.id);
            if (expectedSeq === undefined) return item;
            if (mutationSeqRef.current.get(`${item.id}:${field}`) !== expectedSeq) {
              return item;
            }
            const updated = updatedById.get(item.id);
            return updated ? { ...item, [field]: updated[field] } : item;
          })
        );
      } catch {
        // Roll back only items whose latest mutation is still this batch
        setVideos((prev) =>
          prev.map((item) => {
            const expectedSeq = seqById.get(item.id);
            if (expectedSeq === undefined) return item;
            if (mutationSeqRef.current.get(`${item.id}:${field}`) !== expectedSeq) {
              return item;
            }
            const previousValue = previousValues.get(item.id);
            return previousValue === undefined
              ? item
              : { ...item, [field]: previousValue };
          })
        );

        showToast(
          "Nie udało się zapisać zmian. Spróbuj ponownie.",
          "error"
        );
      }
    },
    [showToast]
  );

  const handleAutoMarkRead = useCallback(
    (video: VideoSummary) => {
      if (video.is_read) return;
      if (activeTab === "unread") {
        retainInUnread(video.id);
      }
      void mutateFlag(video.id, "is_read", true, { silent: true });
    },
    [activeTab, retainInUnread, mutateFlag]
  );

  const handleToggleRead = useCallback(
    (video: VideoSummary) => {
      if (!video.is_read) {
        releaseFromUnread(video.id);
      }
      void mutateFlag(video.id, "is_read", !video.is_read);
    },
    [releaseFromUnread, mutateFlag]
  );

  const handleToggleSaved = useCallback(
    (video: VideoSummary) => {
      void mutateFlag(video.id, "is_saved", !video.is_saved);
    },
    [mutateFlag]
  );

  const handleUndo = useCallback(() => {
    if (!toast?.undo) return;
    const { videoIds, field, value } = toast.undo;
    clearToast();
    if (videoIds.length === 1) {
      void mutateFlag(videoIds[0], field, value, { isUndo: true });
    } else if (videoIds.length > 1) {
      void mutateFlagBatch(videoIds, field, value, { isUndo: true });
    }
  }, [toast, clearToast, mutateFlag, mutateFlagBatch]);

  // Keep stream sorted newest first by published_at
  const sortedVideos = useMemo(() => {
    return [...videos].sort(
      (a, b) => Date.parse(b.published_at) - Date.parse(a.published_at)
    );
  }, [videos]);

  const tabCounts = useMemo(() => {
    let unread = 0;
    let saved = 0;
    for (const item of sortedVideos) {
      if (!item.is_read) unread += 1;
      if (item.is_saved) saved += 1;
    }
    return {
      unread,
      saved,
      all: sortedVideos.length,
    };
  }, [sortedVideos]);

  const tabVideos = useMemo(() => {
    if (activeTab === "unread") {
      return sortedVideos.filter(
        (item) => !item.is_read || retainedInUnreadIds.has(item.id)
      );
    }
    if (activeTab === "saved") {
      return sortedVideos.filter((item) => item.is_saved);
    }
    return sortedVideos;
  }, [sortedVideos, activeTab, retainedInUnreadIds]);

  // Categories present in the active tab with counts
  const categoryOptions: CategoryOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of tabVideos) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    const orderedNames = sortCategoriesCanonically(Array.from(counts.keys()));
    return orderedNames.map((name) => ({
      name,
      count: counts.get(name) ?? 0,
    }));
  }, [tabVideos]);

  const effectiveCategory =
    selectedCategory &&
    categoryOptions.some((option) => option.name === selectedCategory)
      ? selectedCategory
      : null;

  const categoryFilteredVideos = useMemo(() => {
    if (!effectiveCategory) return tabVideos;
    return tabVideos.filter((item) => item.category === effectiveCategory);
  }, [tabVideos, effectiveCategory]);

  // Channels available within the active tab + category
  const channelOptions: ChannelOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of categoryFilteredVideos) {
      counts.set(item.channel_name, (counts.get(item.channel_name) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b, "pl"))
      .map(([name, count]) => ({ name, count }));
  }, [categoryFilteredVideos]);

  const effectiveChannel =
    selectedChannel &&
    channelOptions.some((option) => option.name === selectedChannel)
      ? selectedChannel
      : null;

  const visibleVideos = useMemo(() => {
    if (!effectiveChannel) return categoryFilteredVideos;
    return categoryFilteredVideos.filter(
      (item) => item.channel_name === effectiveChannel
    );
  }, [categoryFilteredVideos, effectiveChannel]);

  const unreadVisibleVideos = useMemo(
    () => visibleVideos.filter((item) => !item.is_read),
    [visibleVideos]
  );

  const handleMarkAllAsRead = useCallback(() => {
    if (unreadVisibleVideos.length === 0) return;
    clearRetainedInUnread();
    void mutateFlagBatch(
      unreadVisibleVideos.map((item) => item.id),
      "is_read",
      true
    );
  }, [unreadVisibleVideos, clearRetainedInUnread, mutateFlagBatch]);

  const hasActiveFilters = Boolean(effectiveCategory || effectiveChannel);

  const handleTabChange = (nextTab: InboxTab) => {
    clearRetainedInUnread();
    setActiveTab(nextTab);
  };

  const handleSelectCategory = (category: string | null) => {
    setSelectedCategory(category);
  };

  const handleResetFilters = () => {
    setSelectedCategory(null);
    setSelectedChannel(null);
  };

  const subtitle =
    tabCounts.unread > 0
      ? `${formatPolishPlural(
          tabCounts.unread,
          "nieprzeczytany film",
          "nieprzeczytane filmy",
          "nieprzeczytanych filmów"
        )}`
      : tabCounts.all > 0
        ? "Wszystkie filmy nadrobione"
        : "Inbox skrótów YouTube";

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="sticky top-0 z-20 border-b border-line bg-header backdrop-blur-xl pt-safe">
        <div className="mx-auto max-w-[700px] px-4 pb-3 pt-3 sm:px-6 sm:pb-3.5 sm:pt-4">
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
                  Skróty YT
                </h1>
                <p className="truncate text-[12.5px] font-medium text-ink-muted">
                  {subtitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={isLoading}
                aria-label="Odśwież listę skrótów"
                title="Odśwież listę skrótów"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-secondary shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-line-strong hover:text-ink active:scale-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <RefreshCw
                  className={[
                    "h-[17px] w-[17px]",
                    isLoading ? "motion-safe:animate-spin" : "",
                  ].join(" ")}
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
              </button>

              <ThemeToggle />
            </div>
          </div>

          {/* iOS Segmented Control Tabs */}
          <div
            role="tablist"
            aria-label="Zakładki skrzynki"
            className="mt-3 grid grid-cols-3 gap-1 rounded-[14px] bg-subtle/85 p-1"
          >
            {TAB_DEFINITIONS.map((tab) => {
              const isSelected = activeTab === tab.id;
              const count = tabCounts[tab.id];

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleTabChange(tab.id)}
                  className={[
                    "inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-[10px] px-2 py-1.5 text-[13px] font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent sm:text-[13.5px]",
                    isSelected
                      ? "bg-card text-ink shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                      : "text-ink-secondary hover:text-ink",
                  ].join(" ")}
                >
                  <span className="truncate">{tab.label}</span>
                  <span
                    className={[
                      "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none",
                      isSelected
                        ? "bg-subtle text-ink"
                        : "bg-card/65 text-ink-muted",
                    ].join(" ")}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[700px] flex-1 px-4 pb-20 pt-4 sm:px-6 sm:pt-5">
        {isLoading ? (
          <InboxContentSkeleton />
        ) : error ? (
          <EmptyState
            variant="error"
            errorMessage={error}
            onRetry={() => void handleRefresh()}
          />
        ) : tabVideos.length === 0 ? (
          <EmptyState
            variant={
              activeTab === "unread" && tabCounts.all > 0
                ? "unread-done"
                : activeTab === "saved"
                  ? "saved-empty"
                  : "inbox-empty"
            }
            savedCount={tabCounts.saved}
            allCount={tabCounts.all}
            onShowSaved={() => handleTabChange("saved")}
            onShowAll={() => handleTabChange("all")}
            onShowUnread={() => handleTabChange("unread")}
            onRetry={() => void handleRefresh()}
          />
        ) : (
          <div className="space-y-4">
            {/* Filters */}
            <div className="space-y-2.5">
              {categoryOptions.length > 0 && (
                <CategoryFilter
                  categories={categoryOptions}
                  totalCount={tabVideos.length}
                  selectedCategory={effectiveCategory}
                  onSelectCategory={handleSelectCategory}
                />
              )}

              {channelOptions.length > 1 || effectiveChannel ? (
                <ChannelFilter
                  channels={channelOptions}
                  selectedChannel={effectiveChannel}
                  onSelectChannel={setSelectedChannel}
                />
              ) : null}
            </div>

            {/* Cards list or filtered empty state */}
            {visibleVideos.length === 0 ? (
              <EmptyState
                variant="filtered-empty"
                onResetFilters={handleResetFilters}
              />
            ) : (
              <>
                <div className="space-y-3">
                {unreadVisibleVideos.length > 0 && (
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={handleMarkAllAsRead}
                      aria-label={`Oznacz wszystkie (${unreadVisibleVideos.length}) jako przeczytane`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-line bg-card px-3.5 py-1.5 text-[13px] font-medium text-ink-secondary shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all hover:border-line-strong hover:text-ink active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <CheckCheck
                        className="h-4 w-4 shrink-0"
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                      <span>Oznacz wszystkie jako przeczytane</span>
                      <span className="rounded-full bg-subtle px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none text-ink-muted">
                        {unreadVisibleVideos.length}
                      </span>
                    </button>
                  </div>
                )}

                <section
                  aria-label="Lista skrótów filmów z YouTube"
                  className="space-y-3"
                >
                  {visibleVideos.map((video, index) => (
                    <VideoSummaryCard
                      key={video.id}
                      video={video}
                      referenceNowIso={nowIso}
                      isAboveFold={index < 2}
                      showUnreadIndicator={activeTab !== "unread"}
                      onAutoMarkRead={handleAutoMarkRead}
                      onToggleRead={handleToggleRead}
                      onToggleSaved={handleToggleSaved}
                    />
                  ))}
                </section>
              </div>

                <footer className="pt-3 text-center">
                  <p className="text-[12.5px] text-ink-muted">
                    Wyświetlono{" "}
                    {formatPolishPlural(
                      visibleVideos.length,
                      "film",
                      "filmy",
                      "filmów"
                    )}
                    {effectiveCategory ? ` w kategorii „${effectiveCategory}”` : ""}
                    {effectiveChannel ? ` z kanału „${effectiveChannel}”` : ""}.
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="inline-flex items-center rounded-full bg-ink px-4 py-1.5 text-[13px] font-medium text-page transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        Wyczyść filtry
                      </button>
                    )}

                    {visibleVideos.length > 3 && (
                      <button
                        type="button"
                        onClick={scrollToTop}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3.5 py-1.5 text-[13px] font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <ArrowUp
                          className="h-3.5 w-3.5"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        <span>Wróć na górę</span>
                      </button>
                    )}
                  </div>
                </footer>
              </>
            )}
          </div>
        )}
      </main>

      {/* Non-blocking optimistic action feedback / Undo toast */}
      {toast && (
        <div
          role={toast.variant === "error" ? "alert" : "status"}
          aria-live={toast.variant === "error" ? "assertive" : "polite"}
          className="fixed inset-x-4 bottom-5 z-30 mx-auto max-w-[420px]"
          style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        >
          <div
            className={[
              "flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-[13.5px] font-medium shadow-[0_8px_28px_rgba(0,0,0,0.18)] backdrop-blur-xl",
              toast.variant === "error"
                ? "border-rose-500/30 bg-rose-600 text-white"
                : "border-line-strong bg-ink text-page",
            ].join(" ")}
          >
            <span>{toast.message}</span>

            <div className="flex shrink-0 items-center gap-1.5">
              {toast.undo && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className="inline-flex items-center gap-1 rounded-full bg-page/16 px-3 py-1 text-[12.5px] font-semibold text-page transition-colors hover:bg-page/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>Cofnij</span>
                </button>
              )}

              <button
                type="button"
                onClick={clearToast}
                aria-label="Zamknij powiadomienie"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
