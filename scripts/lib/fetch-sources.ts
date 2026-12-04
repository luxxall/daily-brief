import { fetchRssSource } from "./rss-fetcher";
import { mapWithConcurrency } from "./text-utils";
import type { RawContentItem, SourceConfig, SourceFetchReport } from "./types";
import { fetchYoutubeSource } from "./youtube-fetcher";

const SOURCE_CONCURRENCY = 4;

export interface FetchAllSourcesResult {
  items: RawContentItem[];
  sourcesProcessed: number;
  sourcesFailed: number;
  reports: SourceFetchReport[];
}

export async function fetchAllSources(
  sources: readonly SourceConfig[],
  cutoffDate: Date
): Promise<FetchAllSourcesResult> {
  const allItems: RawContentItem[] = [];

  const reports = await mapWithConcurrency(
    sources,
    SOURCE_CONCURRENCY,
    async (source): Promise<SourceFetchReport> => {
      try {
        const items =
          source.type === "rss"
            ? await fetchRssSource(source, cutoffDate)
            : await fetchYoutubeSource(source, cutoffDate);

        allItems.push(...items);

        const tag = source.type === "rss" ? "RSS" : "YT ";
        const extra =
          source.type === "youtube" && items.length > 0
            ? ` (transkrypcje: ${
                items.filter((i) => i.contentOrigin === "youtube_transcript").length
              }/${items.length})`
            : source.type === "rss" && items.length > 0
              ? ` (pełne artykuły: ${
                  items.filter((i) => i.contentOrigin === "rss_article").length
                }/${items.length})`
              : "";

        console.log(`  [${tag}] ${source.name}: ${items.length} materiałów${extra}`);

        return {
          sourceId: source.id,
          sourceName: source.name,
          sourceType: source.type,
          success: true,
          itemsCount: items.length,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn(`  [WARN] Źródło "${source.name}" (${source.type}) nie powiodło się: ${message}`);

        return {
          sourceId: source.id,
          sourceName: source.name,
          sourceType: source.type,
          success: false,
          itemsCount: 0,
          error: message,
        };
      }
    }
  );

  // Deduplicate exact identical URLs across feeds and sort newest/highest-priority first
  const seenUrls = new Set<string>();
  const uniqueItems: RawContentItem[] = [];
  for (const item of allItems) {
    const normalizedUrl = item.url.trim();
    if (seenUrls.has(normalizedUrl)) continue;
    seenUrls.add(normalizedUrl);
    uniqueItems.push(item);
  }

  uniqueItems.sort((a, b) => {
    const timeDiff = Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    if (timeDiff !== 0) return timeDiff;
    return b.sourcePriority - a.sourcePriority;
  });

  const sourcesProcessed = reports.filter((r) => r.success).length;
  const sourcesFailed = reports.length - sourcesProcessed;

  return {
    items: uniqueItems,
    sourcesProcessed,
    sourcesFailed,
    reports,
  };
}
