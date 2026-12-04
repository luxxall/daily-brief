import Parser from "rss-parser";
import {
  DEFAULT_HTTP_TIMEOUT_MS,
  MAX_ITEM_CONTENT_CHARS,
  decodeResponseBuffer,
  extractArticleTextFromHtml,
  fetchWithTimeout,
  mapWithConcurrency,
  normalizeWhitespace,
  stripHtml,
  truncateText,
} from "./text-utils";
import type { RawContentItem, RssSourceConfig } from "./types";

const FEED_FETCH_TIMEOUT_MS = 10_000;
const ARTICLE_FETCH_TIMEOUT_MS = DEFAULT_HTTP_TIMEOUT_MS; // 8s
const MIN_RICH_RSS_CHARS = 350;
const MAX_RSS_ITEMS_PER_SOURCE = 25;
const ARTICLE_CONCURRENCY = 4;

interface RssFeedItem extends Parser.Item {
  "content:encoded"?: string;
  description?: string;
}

const rssParser = new Parser<Record<string, unknown>, RssFeedItem>({
  customFields: {
    item: ["content:encoded", "description"],
  },
});

function parsePublishedDate(item: RssFeedItem): Date | null {
  const raw = item.isoDate ?? item.pubDate;
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getInitialRssText(item: RssFeedItem): string {
  const candidates = [
    item["content:encoded"],
    item.content,
    item.contentSnippet,
    item.summary,
    item.description,
  ];

  let best = "";
  for (const candidate of candidates) {
    if (!candidate) continue;
    const cleaned = stripHtml(candidate);
    if (cleaned.length > best.length) {
      best = cleaned;
    }
  }
  return best;
}

async function fetchFullArticleText(url: string): Promise<string | null> {
  try {
    const response = await fetchWithTimeout(
      url,
      {
        headers: {
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7",
        },
      },
      ARTICLE_FETCH_TIMEOUT_MS
    );

    if (!response.ok) {
      return null;
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (
      contentType &&
      !contentType.includes("text/html") &&
      !contentType.includes("application/xhtml")
    ) {
      return null;
    }

    const buffer = await response.arrayBuffer();
    const html = decodeResponseBuffer(buffer, contentType);
    const extracted = extractArticleTextFromHtml(html);

    return extracted.length >= 120 ? extracted : null;
  } catch {
    return null;
  }
}

export async function fetchRssSource(
  source: RssSourceConfig,
  cutoffDate: Date
): Promise<RawContentItem[]> {
  const response = await fetchWithTimeout(
    source.url,
    {
      headers: {
        Accept:
          "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
      },
    },
    FEED_FETCH_TIMEOUT_MS
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText} for RSS feed ${source.url}`);
  }

  const buffer = await response.arrayBuffer();
  const xml = decodeResponseBuffer(buffer, response.headers.get("content-type"));
  const feed = await rssParser.parseString(xml);

  const recentEntries: Array<{ item: RssFeedItem; publishedAt: Date; url: string; title: string }> =
    [];

  for (const item of feed.items ?? []) {
    const publishedAt = parsePublishedDate(item);
    if (!publishedAt || publishedAt < cutoffDate) {
      continue;
    }

    const url = item.link?.trim();
    const title = normalizeWhitespace(stripHtml(item.title ?? ""));
    if (!url || !title) {
      continue;
    }

    try {
      const parsedUrl = new URL(url);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        continue;
      }
    } catch {
      continue;
    }

    recentEntries.push({ item, publishedAt, url, title });
  }

  recentEntries.sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
  const selected = recentEntries.slice(0, MAX_RSS_ITEMS_PER_SOURCE);

  return mapWithConcurrency(selected, ARTICLE_CONCURRENCY, async (entry) => {
    const rssText = getInitialRssText(entry.item);
    let finalContent = rssText;
    let contentOrigin: RawContentItem["contentOrigin"] = "rss_feed";

    if (rssText.length < MIN_RICH_RSS_CHARS) {
      const articleText = await fetchFullArticleText(entry.url);
      if (articleText && articleText.length > rssText.length) {
        finalContent = articleText;
        contentOrigin = "rss_article";
      }
    }

    if (!finalContent) {
      finalContent = entry.title;
    }

    return {
      sourceId: source.id,
      sourceName: source.name,
      sourceType: "rss",
      sourceCategory: source.category,
      sourcePriority: source.priority,
      title: entry.title,
      url: entry.url,
      publishedAt: entry.publishedAt.toISOString(),
      content: truncateText(finalContent, MAX_ITEM_CONTENT_CHARS),
      contentOrigin,
    };
  });
}
