export const KNOWN_CATEGORIES = [
  "Polska i Publicystyka",
  "Świat i Geopolityka",
  "Technologia i AI",
  "Finanse i Gospodarka",
  "Nauka i Historia",
  "Motoryzacja",
  "Kultura i Rozrywka",
  "Inne",
] as const;

export type KnownCategory = (typeof KNOWN_CATEGORIES)[number];

export type WorthWatching = "summary_enough" | "worth_watching" | "must_watch";

export type TranscriptSource =
  | "transcript"
  | "youtube_video"
  | "description_fallback";

export type InboxTab = "unread" | "saved" | "all";

export interface VideoSummary {
  id: string;
  youtube_video_id: string;
  channel_id: string;
  channel_name: string;
  category: string;
  title: string;
  thumbnail_url: string | null;
  video_url: string;
  published_at: string; // ISO 8601 timestamptz
  tldr: string;
  key_takeaways: string[];
  notable_facts: string[];
  worth_watching: WorthWatching;
  worth_watching_reason: string;
  transcript_source: TranscriptSource;
  model_used: string | null;
  is_read: boolean;
  is_saved: boolean;
  created_at: string; // ISO 8601 timestamptz
}

export interface VideoSummaryFlagPatch {
  is_read?: boolean;
  is_saved?: boolean;
}

const SAFE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{6,20}$/;

export function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function parseWorthWatching(raw: unknown): WorthWatching {
  if (
    raw === "summary_enough" ||
    raw === "worth_watching" ||
    raw === "must_watch"
  ) {
    return raw;
  }
  return "summary_enough";
}

export function parseTranscriptSource(raw: unknown): TranscriptSource {
  if (raw === "youtube_video") {
    return "youtube_video";
  }
  if (raw === "description_fallback") {
    return "description_fallback";
  }
  return "transcript";
}

function isAllowedThumbnailHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return (
    normalized === "ytimg.com" ||
    normalized.endsWith(".ytimg.com") ||
    normalized === "img.youtube.com"
  );
}

export function getSafeThumbnailUrl(
  thumbnailUrl: string | null,
  youtubeVideoId: string
): string | null {
  const trimmed = thumbnailUrl?.trim();
  if (trimmed) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" && isAllowedThumbnailHost(parsed.hostname)) {
        return parsed.toString();
      }
    } catch {
      // Fall through to canonical YouTube thumbnail fallback
    }
  }

  if (SAFE_VIDEO_ID_RE.test(youtubeVideoId)) {
    return `https://i.ytimg.com/vi/${youtubeVideoId}/hqdefault.jpg`;
  }

  return null;
}

export function getSafeVideoUrl(
  videoUrl: string,
  youtubeVideoId: string
): string {
  const trimmed = videoUrl.trim();
  if (trimmed) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.toString();
      }
    } catch {
      // Fall through to canonical watch URL
    }
  }

  return `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeVideoId)}`;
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
  "Polska i Publicystyka": {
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
  "Finanse i Gospodarka": {
    dotClass: "bg-emerald-500 dark:bg-emerald-400",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  },
  "Nauka i Historia": {
    dotClass: "bg-cyan-600 dark:bg-cyan-400",
    badgeClass:
      "bg-cyan-500/10 text-cyan-800 dark:bg-cyan-400/15 dark:text-cyan-300",
  },
  Motoryzacja: {
    dotClass: "bg-amber-500 dark:bg-amber-400",
    badgeClass:
      "bg-amber-500/10 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  },
  "Kultura i Rozrywka": {
    dotClass: "bg-violet-500 dark:bg-violet-400",
    badgeClass:
      "bg-violet-500/10 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
  },
  Inne: {
    dotClass: "bg-zinc-500 dark:bg-zinc-400",
    badgeClass:
      "bg-zinc-500/10 text-zinc-700 dark:bg-zinc-400/15 dark:text-zinc-300",
  },
};

const DEFAULT_CATEGORY_STYLE: CategoryStyle = {
  dotClass: "bg-zinc-500 dark:bg-zinc-400",
  badgeClass:
    "bg-zinc-500/10 text-zinc-700 dark:bg-zinc-400/15 dark:text-zinc-300",
};

export function getCategoryStyle(category: string): CategoryStyle {
  return CATEGORY_STYLES[category] ?? DEFAULT_CATEGORY_STYLE;
}

export interface VerdictMeta {
  label: string;
  badgeClass: string;
  calloutClass: string;
}

const VERDICT_META: Record<WorthWatching, VerdictMeta> = {
  summary_enough: {
    label: "Wystarczy skrót",
    badgeClass:
      "bg-emerald-500/12 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
    calloutClass:
      "border-emerald-500/20 bg-emerald-500/[0.06] dark:border-emerald-400/20 dark:bg-emerald-400/[0.08]",
  },
  worth_watching: {
    label: "Warto obejrzeć",
    badgeClass:
      "bg-sky-500/12 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300",
    calloutClass:
      "border-sky-500/20 bg-sky-500/[0.06] dark:border-sky-400/20 dark:bg-sky-400/[0.08]",
  },
  must_watch: {
    label: "Obowiązkowy",
    badgeClass:
      "bg-amber-500/15 text-amber-900 dark:bg-amber-400/18 dark:text-amber-300",
    calloutClass:
      "border-amber-500/25 bg-amber-500/[0.08] dark:border-amber-400/25 dark:bg-amber-400/[0.09]",
  },
};

export function getVerdictMeta(verdict: WorthWatching): VerdictMeta {
  return VERDICT_META[verdict];
}
