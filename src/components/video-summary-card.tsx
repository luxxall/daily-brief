"use client";

import {
  ArrowUpRight,
  Bookmark,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Circle,
  Flame,
  Info,
  Play,
  PlayCircle,
  Sparkles,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  formatFullPublishedDate,
  formatPublishedDate,
} from "@/lib/date-utils";
import {
  getCategoryStyle,
  getVerdictMeta,
  type VideoSummary,
  type WorthWatching,
} from "@/types/video-summary";

interface VideoSummaryCardProps {
  video: VideoSummary;
  referenceNowIso: string;
  isAboveFold?: boolean;
  showUnreadIndicator?: boolean;
  onAutoMarkRead: (video: VideoSummary) => void;
  onToggleRead: (video: VideoSummary) => void;
  onToggleSaved: (video: VideoSummary) => void;
}

function VerdictIcon({ verdict }: { verdict: WorthWatching }) {
  if (verdict === "must_watch") {
    return <Flame className="h-3 w-3 shrink-0" strokeWidth={2.1} aria-hidden="true" />;
  }
  if (verdict === "worth_watching") {
    return <PlayCircle className="h-3 w-3 shrink-0" strokeWidth={2.1} aria-hidden="true" />;
  }
  return <CheckCheck className="h-3 w-3 shrink-0" strokeWidth={2.1} aria-hidden="true" />;
}

function splitNotableFact(fact: string): { lead: string; rest: string } | null {
  const separatorIndex = fact.indexOf(" — ");
  if (separatorIndex <= 0 || separatorIndex > 90) {
    return null;
  }
  return {
    lead: fact.slice(0, separatorIndex),
    rest: fact.slice(separatorIndex + 3),
  };
}

export function VideoSummaryCard({
  video,
  referenceNowIso,
  isAboveFold = false,
  showUnreadIndicator = false,
  onAutoMarkRead,
  onToggleRead,
  onToggleSaved,
}: VideoSummaryCardProps) {
  const [imageError, setImageError] = useState(false);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const videoRef = useRef(video);
  const onAutoMarkReadRef = useRef(onAutoMarkRead);

  useEffect(() => {
    videoRef.current = video;
    onAutoMarkReadRef.current = onAutoMarkRead;
  }, [video, onAutoMarkRead]);

  // Native toggle listener fallback (e.g. Find-in-page or programmatic open),
  // avoiding React synthetic onToggle quirks on iOS Safari / WebKit.
  useEffect(() => {
    const details = detailsRef.current;
    if (!details) return;

    const handleNativeToggle = () => {
      if (details.open && !videoRef.current.is_read) {
        onAutoMarkReadRef.current(videoRef.current);
      }
    };

    details.addEventListener("toggle", handleNativeToggle);
    return () => {
      details.removeEventListener("toggle", handleNativeToggle);
    };
  }, []);

  const categoryStyle = getCategoryStyle(video.category);
  const verdictMeta = getVerdictMeta(video.worth_watching);
  const formattedDate = formatPublishedDate(video.published_at, referenceNowIso);
  const fullDate = formatFullPublishedDate(video.published_at);
  const hasThumbnail = Boolean(video.thumbnail_url) && !imageError;

  // Primary trigger: synchronous click handler on <summary> (covers touch tap,
  // mouse click, and keyboard Enter/Space). Before the browser toggles <details>,
  // details.open is false when this click is expanding the card.
  const handleSummaryClick = () => {
    const details = detailsRef.current;
    if (details && !details.open && !video.is_read) {
      onAutoMarkRead(video);
    }
  };

  return (
    <article
      className={[
        "rounded-[20px] border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors",
        video.is_read
          ? "border-line/85 hover:border-line-strong"
          : "border-line hover:border-line-strong",
      ].join(" ")}
    >
      <details ref={detailsRef} className="video-card group">
        <summary
          onClick={handleSummaryClick}
          className="cursor-pointer select-none px-4 pb-4 pt-4 focus-visible:rounded-t-[20px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:px-5.5 sm:pb-4.5 sm:pt-4.5"
        >
          {/* Top badge row: Category + Verdict + Read status + Expand chevron */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={[
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium",
                  categoryStyle.badgeClass,
                ].join(" ")}
              >
                <span
                  className={[
                    "h-1.5 w-1.5 rounded-full",
                    categoryStyle.dotClass,
                  ].join(" ")}
                  aria-hidden="true"
                />
                {video.category}
              </span>

              <span
                className={[
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium",
                  verdictMeta.badgeClass,
                ].join(" ")}
              >
                <VerdictIcon verdict={video.worth_watching} />
                {verdictMeta.label}
              </span>

              {video.is_read && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11.5px] font-medium text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                  <CheckCircle2
                    className="h-3 w-3 shrink-0"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                  Przeczytane
                </span>
              )}
            </div>

            <span
              className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-subtle/75 text-ink-muted transition-colors group-hover:bg-subtle group-hover:text-ink"
              aria-hidden="true"
            >
              <ChevronDown className="video-chevron h-4 w-4" strokeWidth={2} />
            </span>
          </div>

          {/* Thumbnail + Channel / Date / Title */}
          <div className="mt-3 flex items-start gap-3 sm:gap-3.5">
            <div className="relative w-[104px] shrink-0 overflow-hidden rounded-[12px] bg-subtle ring-1 ring-inset ring-black/6 dark:ring-white/10 sm:w-[132px]">
              {hasThumbnail && video.thumbnail_url ? (
                <Image
                  src={video.thumbnail_url}
                  alt=""
                  width={264}
                  height={148}
                  sizes="(max-width: 640px) 104px, 132px"
                  loading={isAboveFold ? "eager" : "lazy"}
                  fetchPriority={isAboveFold ? "high" : undefined}
                  onError={() => setImageError(true)}
                  className="aspect-video w-full object-cover"
                />
              ) : (
                <div
                  className="flex aspect-video w-full items-center justify-center text-ink-muted"
                  aria-hidden="true"
                >
                  <Play className="h-5 w-5" strokeWidth={1.8} />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12.5px] leading-snug">
                {showUnreadIndicator && !video.is_read && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-accent"
                    title="Nieprzeczytane"
                    aria-label="Nieprzeczytane"
                  />
                )}
                <span className="truncate font-medium text-ink-secondary">
                  {video.channel_name}
                </span>
                {formattedDate && (
                  <>
                    <span className="text-ink-muted" aria-hidden="true">
                      ·
                    </span>
                    <time
                      dateTime={video.published_at}
                      title={fullDate}
                      className="shrink-0 tabular-nums text-ink-muted"
                    >
                      {formattedDate}
                    </time>
                  </>
                )}
              </div>

              <span className="mt-1 block text-[15.5px] font-semibold leading-[1.32] tracking-[-0.015em] text-ink sm:text-[17px]">
                {video.title}
              </span>
            </div>
          </div>

          {/* 2-sentence TL;DR */}
          <p className="mt-3 text-[14.5px] leading-[1.58] text-ink-secondary sm:text-[15px]">
            {video.tldr}
          </p>
        </summary>

        {/* Expanded deep summary body */}
        <div className="space-y-4.5 border-t border-line px-4 pb-5 pt-4 sm:px-5.5 sm:pb-5.5">
          {video.transcript_source === "description_fallback" && (
            <div className="flex items-start gap-2.5 rounded-[13px] border border-line bg-subtle/50 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-secondary">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted"
                strokeWidth={1.9}
                aria-hidden="true"
              />
              <span>
                Brak pełnych napisów — skrót przygotowano wyłącznie na podstawie
                tytułu i opisu filmu.
              </span>
            </div>
          )}

          {video.key_takeaways.length > 0 && (
            <section aria-label="Kluczowe wnioski">
              <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-muted">
                Kluczowe wnioski
              </p>
              <ul className="mt-2.5 space-y-2.5">
                {video.key_takeaways.map((takeaway, index) => (
                  <li
                    key={`${video.id}-takeaway-${index}`}
                    className="flex items-start gap-3 text-[14.5px] leading-[1.6] text-ink sm:text-[15px]"
                  >
                    <span
                      className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/75"
                      aria-hidden="true"
                    />
                    <span>{takeaway}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {video.notable_facts.length > 0 && (
            <section
              aria-label="Konkrety i fakty"
              className="rounded-[15px] border border-line/90 bg-page/75 p-3.5 sm:p-4"
            >
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-muted">
                <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Konkrety i fakty</span>
              </p>
              <ul className="mt-2.5 space-y-2">
                {video.notable_facts.map((fact, index) => {
                  const parts = splitNotableFact(fact);
                  return (
                    <li
                      key={`${video.id}-fact-${index}`}
                      className="flex items-start gap-2.5 text-[13.5px] leading-[1.55] sm:text-[14px]"
                    >
                      <span
                        className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-ink-muted"
                        aria-hidden="true"
                      />
                      {parts ? (
                        <span className="text-ink-secondary">
                          <strong className="font-semibold text-ink">
                            {parts.lead}
                          </strong>{" "}
                          — {parts.rest}
                        </span>
                      ) : (
                        <span className="text-ink">{fact}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {video.worth_watching_reason && (
            <section
              aria-label="Czy warto obejrzeć"
              className={[
                "rounded-[15px] border px-3.5 py-3 sm:px-4",
                verdictMeta.calloutClass,
              ].join(" ")}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={[
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold",
                    verdictMeta.badgeClass,
                  ].join(" ")}
                >
                  <VerdictIcon verdict={video.worth_watching} />
                  {verdictMeta.label}
                </span>
              </div>
              <p className="mt-2 text-[14px] leading-[1.56] text-ink">
                {video.worth_watching_reason}
              </p>
            </section>
          )}

          <div className="pt-0.5">
            <a
              href={video.video_url}
              target="_blank"
              rel="noopener noreferrer"
              className="group/yt inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-ink px-4.5 py-2 text-[14px] font-medium text-page transition-all hover:opacity-92 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:w-auto"
            >
              <span
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white"
                aria-hidden="true"
              >
                <Play className="ml-0.5 h-2.5 w-2.5 fill-current" />
              </span>
              <span>Obejrzyj na YouTube</span>
              <ArrowUpRight
                className="h-4 w-4 transition-transform group-hover/yt:translate-x-0.5 group-hover/yt:-translate-y-0.5"
                strokeWidth={2}
                aria-hidden="true"
              />
            </a>
          </div>
        </div>
      </details>

      {/* Card Action Bar (separate native controls outside <summary>) */}
      <footer className="flex items-center justify-between gap-2 rounded-b-[20px] border-t border-line bg-page/40 px-3 py-2 sm:px-4">
        <button
          type="button"
          onClick={() => onToggleRead(video)}
          aria-pressed={video.is_read}
          aria-label={
            video.is_read
              ? `Oznacz „${video.title}” jako nieprzeczytane`
              : `Oznacz „${video.title}” jako przeczytane`
          }
          className={[
            "inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-all active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            video.is_read
              ? "bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/18 dark:bg-emerald-400/15 dark:text-emerald-300"
              : "text-ink-secondary hover:bg-subtle/80 hover:text-ink",
          ].join(" ")}
        >
          {video.is_read ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Circle className="h-4 w-4 shrink-0" strokeWidth={1.85} aria-hidden="true" />
          )}
          <span>
            {video.is_read ? "Przeczytane" : "Oznacz jako przeczytane"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onToggleSaved(video)}
          aria-pressed={video.is_saved}
          aria-label={
            video.is_saved
              ? `Usuń „${video.title}” z zapisanych`
              : `Zapisz „${video.title}” na później`
          }
          className={[
            "inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-all active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            video.is_saved
              ? "bg-accent/12 text-accent hover:bg-accent/18"
              : "text-ink-secondary hover:bg-subtle/80 hover:text-ink",
          ].join(" ")}
        >
          <Bookmark
            className={[
              "h-4 w-4 shrink-0",
              video.is_saved ? "fill-current" : "",
            ].join(" ")}
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <span>{video.is_saved ? "Zapisane" : "Zapisz"}</span>
        </button>
      </footer>
    </article>
  );
}
