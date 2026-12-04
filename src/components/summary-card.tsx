import { Clock, Layers, Newspaper } from "lucide-react";
import {
  formatGenerationTime,
  formatHeaderDate,
  formatPolishPlural,
} from "@/lib/date-utils";
import type { Digest } from "@/types/digest";

interface SummaryCardProps {
  digest: Digest;
  itemCount: number;
}

export function SummaryCard({ digest, itemCount }: SummaryCardProps) {
  const generatedTime = formatGenerationTime(digest.created_at);
  const sourcesLabel = formatPolishPlural(
    digest.sources_processed,
    "przetworzone źródło",
    "przetworzone źródła",
    "przetworzonych źródeł"
  );
  const topicsLabel = formatPolishPlural(
    itemCount,
    "temat",
    "tematy",
    "tematów"
  );

  return (
    <section
      aria-labelledby="brief-summary-heading"
      className="rounded-[22px] border border-line bg-card p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2">
          <span
            className="h-2 w-2 rounded-full bg-accent"
            aria-hidden="true"
          />
          <h2
            id="brief-summary-heading"
            className="text-[11px] font-semibold uppercase tracking-[0.08em] text-accent"
          >
            W skrócie
          </h2>
        </div>
        <span className="text-[12.5px] font-medium text-ink-muted">
          {formatHeaderDate(digest.digest_date)}
        </span>
      </div>

      <p className="mt-3 text-[15.5px] leading-[1.62] text-ink sm:text-[16px]">
        {digest.summary_intro}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3.5 text-[12.5px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Layers className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span>{sourcesLabel}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Newspaper className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span>{topicsLabel}</span>
        </span>
        {generatedTime && (
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
            <span>Wygenerowano o {generatedTime}</span>
          </span>
        )}
      </div>
    </section>
  );
}
