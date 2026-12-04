import { ArrowUpRight, ChevronDown, Globe, Play, Sparkles } from "lucide-react";
import { getCategoryStyle, type DigestItem } from "@/types/digest";

interface DigestCardProps {
  item: DigestItem;
}

export function DigestCard({ item }: DigestCardProps) {
  const categoryStyle = getCategoryStyle(item.category);
  const isTopPriority = item.priority >= 5;

  // Detect duplicate source_name entries inside the same card so we always
  // display a concise title clue to differentiate multiple articles from one portal.
  const sourceNameCounts = new Map<string, number>();
  for (const source of item.sources) {
    sourceNameCounts.set(
      source.source_name,
      (sourceNameCounts.get(source.source_name) ?? 0) + 1
    );
  }

  return (
    <details className="brief-card group rounded-[20px] border border-line bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-line-strong open:border-line-strong">
      <summary className="cursor-pointer select-none px-5 py-4.5 focus-visible:rounded-[20px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:px-6 sm:py-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={[
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium",
                categoryStyle.badgeClass,
              ].join(" ")}
            >
              <span
                className={["h-1.5 w-1.5 rounded-full", categoryStyle.dotClass].join(
                  " "
                )}
                aria-hidden="true"
              />
              {item.category}
            </span>

            {isTopPriority && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11.5px] font-medium text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                <Sparkles className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                Najważniejsze
              </span>
            )}
          </div>

          <span
            className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-subtle/70 text-ink-muted transition-colors group-hover:bg-subtle group-hover:text-ink"
            aria-hidden="true"
          >
            <ChevronDown className="brief-chevron h-4 w-4" strokeWidth={2} />
          </span>
        </div>

        <span className="mt-2.5 block text-[17px] font-semibold leading-[1.32] tracking-[-0.015em] text-ink sm:text-[18px]">
          {item.title}
        </span>

        <p className="mt-2 text-[14.5px] leading-[1.56] text-ink-secondary sm:text-[15px]">
          {item.lead}
        </p>
      </summary>

      <div className="border-t border-line px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
        {item.key_points.length > 0 && (
          <ul className="space-y-2.5">
            {item.key_points.map((point, index) => (
              <li
                key={`${item.id}-point-${index}`}
                className="flex items-start gap-3 text-[14.5px] leading-[1.58] text-ink sm:text-[15px]"
              >
                <span
                  className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70"
                  aria-hidden="true"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        )}

        {item.sources.length > 0 && (
          <div className="mt-5 border-t border-line/80 pt-3.5">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-muted">
              Źródła ({item.sources.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {item.sources.map((source, index) => {
                const isYouTube = source.type === "youtube";
                const showTitleHint =
                  (sourceNameCounts.get(source.source_name) ?? 0) > 1 &&
                  source.title &&
                  source.title !== source.source_name;

                return (
                  <a
                    key={`${item.id}-src-${index}`}
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={source.title}
                    aria-label={`${source.source_name}: ${source.title} (otwiera w nowej karcie)`}
                    className="group/src inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-page/75 px-3 py-1.5 text-[12.5px] font-medium text-ink-secondary transition-colors hover:border-line-strong hover:bg-subtle/70 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <span
                      className={[
                        "inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full",
                        isYouTube
                          ? "bg-red-500/12 text-red-600 dark:bg-red-500/20 dark:text-red-400"
                          : "bg-subtle text-ink-muted",
                      ].join(" ")}
                      aria-hidden="true"
                    >
                      {isYouTube ? (
                        <Play className="h-2.5 w-2.5 fill-current" />
                      ) : (
                        <Globe className="h-2.5 w-2.5" strokeWidth={2.1} />
                      )}
                    </span>

                    <span className="truncate">
                      <span className="text-ink">{source.source_name}</span>
                      {showTitleHint && (
                        <span className="text-ink-muted">
                          {" "}
                          · {source.title}
                        </span>
                      )}
                    </span>

                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform group-hover/src:translate-x-0.5 group-hover/src:-translate-y-0.5 group-hover/src:text-ink"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
