export const KNOWN_CATEGORIES = [
  "Polska",
  "Świat i Geopolityka",
  "Technologia i AI",
  "Gospodarka",
  "F1",
  "Gry",
  "Rozrywka",
] as const;

export type KnownCategory = (typeof KNOWN_CATEGORIES)[number];

export type SourceType = "rss" | "youtube";

export interface DigestItemSource {
  title: string;
  url: string;
  source_name: string;
  type: SourceType;
}

export interface Digest {
  id: string;
  digest_date: string; // YYYY-MM-DD
  summary_intro: string;
  items_count: number;
  sources_processed: number;
  model_used: string;
  created_at: string; // ISO 8601 timestamptz
}

export interface DigestItem {
  id: string;
  digest_id: string;
  category: string;
  title: string;
  lead: string;
  key_points: string[];
  priority: number; // 1..5
  sources: DigestItemSource[];
  created_at: string; // ISO 8601 timestamptz
}

export interface DigestDateEntry {
  digest_date: string;
  items_count: number;
}

export interface DigestWithItems {
  digest: Digest;
  items: DigestItem[];
}

export function parseKeyPoints(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function parseSources(raw: unknown): DigestItemSource[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const parsed: DigestItemSource[] = [];

  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }

    const record = entry as Record<string, unknown>;
    const title = typeof record.title === "string" ? record.title.trim() : "";
    const url = typeof record.url === "string" ? record.url.trim() : "";
    const sourceName =
      typeof record.source_name === "string" ? record.source_name.trim() : "";
    const rawType = record.type;
    const type: SourceType = rawType === "youtube" ? "youtube" : "rss";

    if (!url || (!url.startsWith("https://") && !url.startsWith("http://"))) {
      continue;
    }

    parsed.push({
      title: title || sourceName || url,
      url,
      source_name: sourceName || (type === "youtube" ? "YouTube" : "Portal"),
      type,
    });
  }

  return parsed;
}

export function sortCategoriesCanonically(categories: string[]): string[] {
  const orderMap = new Map<string, number>(
    KNOWN_CATEGORIES.map((category, index) => [category, index])
  );

  return [...categories].sort((a, b) => {
    const indexA = orderMap.get(a);
    const indexB = orderMap.get(b);
    if (indexA !== undefined && indexB !== undefined) {
      return indexA - indexB;
    }
    if (indexA !== undefined) return -1;
    if (indexB !== undefined) return 1;
    return a.localeCompare(b, "pl");
  });
}

export interface CategoryStyle {
  dotClass: string;
  badgeClass: string;
}

const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  Polska: {
    dotClass: "bg-rose-500 dark:bg-rose-400",
    badgeClass:
      "bg-rose-500/10 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
  },
  "Świat i Geopolityka": {
    dotClass: "bg-blue-500 dark:bg-blue-400",
    badgeClass:
      "bg-blue-500/10 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300",
  },
  "Technologia i AI": {
    dotClass: "bg-indigo-500 dark:bg-indigo-400",
    badgeClass:
      "bg-indigo-500/10 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300",
  },
  Gospodarka: {
    dotClass: "bg-emerald-500 dark:bg-emerald-400",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  },
  F1: {
    dotClass: "bg-amber-500 dark:bg-amber-400",
    badgeClass:
      "bg-amber-500/10 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  },
  Gry: {
    dotClass: "bg-violet-500 dark:bg-violet-400",
    badgeClass:
      "bg-violet-500/10 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
  },
  Rozrywka: {
    dotClass: "bg-violet-500 dark:bg-violet-400",
    badgeClass:
      "bg-violet-500/10 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
  },
};

const DEFAULT_CATEGORY_STYLE: CategoryStyle = {
  dotClass: "bg-zinc-500 dark:bg-zinc-400",
  badgeClass: "bg-zinc-500/10 text-zinc-700 dark:bg-zinc-400/15 dark:text-zinc-300",
};

export function getCategoryStyle(category: string): CategoryStyle {
  return CATEGORY_STYLES[category] ?? DEFAULT_CATEGORY_STYLE;
}
