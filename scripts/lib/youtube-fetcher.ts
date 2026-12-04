import Parser from "rss-parser";
import {
  DEFAULT_HTTP_TIMEOUT_MS,
  MAX_ITEM_CONTENT_CHARS,
  decodeHtmlEntities,
  decodeResponseBuffer,
  fetchWithTimeout,
  mapWithConcurrency,
  normalizeWhitespace,
  stripHtml,
  truncateText,
} from "./text-utils";
import type { RawContentItem, YoutubeSourceConfig } from "./types";

const YT_FEED_TIMEOUT_MS = 10_000;
const YT_VIDEO_CONCURRENCY = 3;
const MAX_VIDEOS_PER_CHANNEL = 10;

interface YoutubeMediaGroup {
  "media:description"?: string[];
  "media:title"?: string[];
}

interface YoutubeFeedItem extends Parser.Item {
  "yt:videoId"?: string;
  "media:group"?: YoutubeMediaGroup;
  id?: string;
}

interface CaptionTrack {
  baseUrl?: string;
  languageCode?: string;
  kind?: string;
}

interface PlayerResponseShape {
  videoDetails?: {
    lengthSeconds?: string;
    shortDescription?: string;
  };
  captions?: {
    playerCaptionsTracklistRenderer?: {
      captionTracks?: CaptionTrack[];
    };
  };
}

const youtubeFeedParser = new Parser<Record<string, unknown>, YoutubeFeedItem>({
  customFields: {
    item: ["yt:videoId", "media:group"],
  },
});

function extractVideoId(item: YoutubeFeedItem): string | null {
  if (item["yt:videoId"]?.trim()) {
    return item["yt:videoId"].trim();
  }
  if (item.id?.startsWith("yt:video:")) {
    return item.id.slice("yt:video:".length).trim();
  }
  if (item.link) {
    try {
      const parsed = new URL(item.link);
      const v = parsed.searchParams.get("v");
      if (v) return v;
      const shortsMatch = parsed.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/);
      if (shortsMatch?.[1]) return shortsMatch[1];
    } catch {
      return null;
    }
  }
  return null;
}

function isLikelyShortByMetadata(title: string, description: string, url: string): boolean {
  if (url.toLowerCase().includes("/shorts/")) {
    return true;
  }
  const combined = `${title} ${description}`;
  return /(?:^|\s)#shorts?\b/i.test(combined);
}

async function isShortViaEndpoint(videoId: string): Promise<boolean | null> {
  try {
    const response = await fetchWithTimeout(
      `https://www.youtube.com/shorts/${videoId}`,
      {
        method: "HEAD",
        redirect: "manual",
      },
      4_000
    );
    if (response.status === 200) return true;
    if (response.status >= 300 && response.status < 400) return false;
    return null;
  } catch {
    return null;
  }
}

async function fetchPlayerResponseViaInnertube(
  videoId: string
): Promise<PlayerResponseShape | null> {
  try {
    const response = await fetchWithTimeout(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent":
            "com.google.android.youtube/20.10.38 (Linux; U; Android 14; pl_PL) gzip",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "ANDROID",
              clientVersion: "20.10.38",
              hl: "pl",
              gl: "PL",
            },
          },
          videoId,
        }),
      },
      DEFAULT_HTTP_TIMEOUT_MS
    );

    if (!response.ok) return null;
    return (await response.json()) as PlayerResponseShape;
  } catch {
    return null;
  }
}

function extractJsonObjectAfterMarker(source: string, marker: string): string | null {
  const markerIndex = source.indexOf(marker);
  if (markerIndex === -1) return null;

  const start = source.indexOf("{", markerIndex + marker.length);
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }
  return null;
}

async function fetchPlayerResponseViaWatchPage(
  videoId: string
): Promise<PlayerResponseShape | null> {
  try {
    const response = await fetchWithTimeout(
      `https://www.youtube.com/watch?v=${videoId}&hl=pl`,
      {
        headers: {
          "Accept-Language": "pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7",
          Cookie: "CONSENT=YES+cb.20210328-17-p0.en+FX+678",
        },
      },
      DEFAULT_HTTP_TIMEOUT_MS
    );

    if (!response.ok) return null;
    const html = await response.text();
    const rawJson = extractJsonObjectAfterMarker(html, "ytInitialPlayerResponse");
    if (!rawJson) return null;

    return JSON.parse(rawJson) as PlayerResponseShape;
  } catch {
    return null;
  }
}

function pickPreferredCaptionTrack(tracks: CaptionTrack[]): CaptionTrack | null {
  const validTracks = tracks.filter(
    (track): track is CaptionTrack & { baseUrl: string; languageCode: string } =>
      Boolean(track.baseUrl && track.languageCode)
  );

  if (validTracks.length === 0) return null;

  const selectors: Array<(t: CaptionTrack & { languageCode: string }) => boolean> = [
    (t) => t.languageCode.toLowerCase().startsWith("pl") && t.kind !== "asr",
    (t) => t.languageCode.toLowerCase().startsWith("pl"),
    (t) => t.languageCode.toLowerCase().startsWith("en") && t.kind !== "asr",
    (t) => t.languageCode.toLowerCase().startsWith("en"),
  ];

  for (const predicate of selectors) {
    const found = validTracks.find(predicate);
    if (found) return found;
  }

  return null;
}

function parseJson3Transcript(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as {
      events?: Array<{ segs?: Array<{ utf8?: string }> }>;
    };
    if (!Array.isArray(parsed.events)) return null;

    const parts: string[] = [];
    for (const event of parsed.events) {
      if (!Array.isArray(event.segs)) continue;
      for (const seg of event.segs) {
        if (typeof seg.utf8 === "string") {
          parts.push(seg.utf8);
        }
      }
    }

    const joined = normalizeWhitespace(parts.join(" ").replace(/\s+\n/g, " "));
    return joined.length >= 40 ? joined : null;
  } catch {
    return null;
  }
}

function parseXmlTranscript(xml: string): string | null {
  const segments: string[] = [];

  const textTagRegex = /<text\b[^>]*>([\s\S]*?)<\/text>/gi;
  let match: RegExpExecArray | null;
  while ((match = textTagRegex.exec(xml)) !== null) {
    const cleaned = decodeHtmlEntities((match[1] ?? "").replace(/<[^>]+>/g, " "));
    if (cleaned.trim()) segments.push(cleaned.trim());
  }

  if (segments.length === 0) {
    const pTagRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
    while ((match = pTagRegex.exec(xml)) !== null) {
      const cleaned = decodeHtmlEntities((match[1] ?? "").replace(/<[^>]+>/g, " "));
      if (cleaned.trim()) segments.push(cleaned.trim());
    }
  }

  const joined = normalizeWhitespace(segments.join(" "));
  return joined.length >= 40 ? joined : null;
}

async function downloadCaptionTrack(baseUrl: string): Promise<string | null> {
  // Prefer json3 format for clean parsing; fall back to default XML.
  try {
    const jsonUrl = baseUrl.includes("fmt=")
      ? baseUrl.replace(/fmt=[^&]+/, "fmt=json3")
      : `${baseUrl}&fmt=json3`;

    const jsonRes = await fetchWithTimeout(jsonUrl, {}, DEFAULT_HTTP_TIMEOUT_MS);
    if (jsonRes.ok) {
      const body = await jsonRes.text();
      const parsed = parseJson3Transcript(body);
      if (parsed) return parsed;
    }
  } catch {
    // Fall through to XML fetch
  }

  try {
    const xmlRes = await fetchWithTimeout(baseUrl, {}, DEFAULT_HTTP_TIMEOUT_MS);
    if (!xmlRes.ok) return null;
    const xml = await xmlRes.text();
    return parseXmlTranscript(xml);
  } catch {
    return null;
  }
}

interface VideoInspectionResult {
  isShort: boolean;
  transcript: string | null;
  language: string | null;
}

async function inspectVideoAndFetchTranscript(
  videoId: string
): Promise<VideoInspectionResult> {
  let player = await fetchPlayerResponseViaInnertube(videoId);
  let tracks = player?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];

  if (!player || tracks.length === 0) {
    const watchPlayer = await fetchPlayerResponseViaWatchPage(videoId);
    if (watchPlayer) {
      player = player ?? watchPlayer;
      const watchTracks =
        watchPlayer.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
      if (watchTracks.length > 0) {
        tracks = watchTracks;
      }
    }
  }

  const lengthSeconds = Number.parseInt(player?.videoDetails?.lengthSeconds ?? "", 10);
  if (Number.isFinite(lengthSeconds) && lengthSeconds > 0 && lengthSeconds <= 185) {
    const shortCheck = await isShortViaEndpoint(videoId);
    if (shortCheck === true || (shortCheck === null && lengthSeconds <= 65)) {
      return { isShort: true, transcript: null, language: null };
    }
  }

  const preferred = pickPreferredCaptionTrack(tracks);
  if (!preferred?.baseUrl) {
    return { isShort: false, transcript: null, language: null };
  }

  const transcript = await downloadCaptionTrack(preferred.baseUrl);
  return {
    isShort: false,
    transcript,
    language: preferred.languageCode ?? null,
  };
}

export async function fetchYoutubeSource(
  source: YoutubeSourceConfig,
  cutoffDate: Date
): Promise<RawContentItem[]> {
  const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
    source.channelId
  )}`;

  const response = await fetchWithTimeout(
    feedUrl,
    {
      headers: {
        Accept: "application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
      },
    },
    YT_FEED_TIMEOUT_MS
  );

  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} ${response.statusText} for YouTube feed ${feedUrl}`
    );
  }

  const buffer = await response.arrayBuffer();
  const xml = decodeResponseBuffer(buffer, response.headers.get("content-type"));
  const feed = await youtubeFeedParser.parseString(xml);

  const candidates: Array<{
    videoId: string;
    title: string;
    url: string;
    description: string;
    publishedAt: Date;
  }> = [];

  for (const item of feed.items ?? []) {
    const rawDate = item.isoDate ?? item.pubDate;
    if (!rawDate) continue;
    const publishedAt = new Date(rawDate);
    if (Number.isNaN(publishedAt.getTime()) || publishedAt < cutoffDate) {
      continue;
    }

    const videoId = extractVideoId(item);
    const title = normalizeWhitespace(stripHtml(item.title ?? ""));
    if (!videoId || !title) continue;

    const url = item.link?.trim() || `https://www.youtube.com/watch?v=${videoId}`;
    const rawDescription =
      item["media:group"]?.["media:description"]?.[0] ?? item.contentSnippet ?? "";
    const description = normalizeWhitespace(stripHtml(rawDescription));

    if (isLikelyShortByMetadata(title, description, url)) {
      continue;
    }

    candidates.push({ videoId, title, url, description, publishedAt });
  }

  candidates.sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
  const selected = candidates.slice(0, MAX_VIDEOS_PER_CHANNEL);

  const inspected = await mapWithConcurrency(
    selected,
    YT_VIDEO_CONCURRENCY,
    async (video): Promise<RawContentItem | null> => {
      let inspection: VideoInspectionResult = {
        isShort: false,
        transcript: null,
        language: null,
      };

      try {
        inspection = await inspectVideoAndFetchTranscript(video.videoId);
      } catch (err) {
        console.warn(
          `  [YT WARN] ${source.name} (${video.videoId}): błąd pobierania napisów — fallback na opis (${
            err instanceof Error ? err.message : String(err)
          })`
        );
      }

      if (inspection.isShort) {
        return null;
      }

      if (inspection.transcript) {
        const descriptionPrefix = video.description
          ? `Opis: ${truncateText(video.description, 800)}\n\n`
          : "";
        const combined = `${descriptionPrefix}Transkrypcja (${inspection.language ?? "auto"}):\n${inspection.transcript}`;

        return {
          sourceId: source.id,
          sourceName: source.name,
          sourceType: "youtube",
          sourceCategory: source.category,
          sourcePriority: source.priority,
          title: video.title,
          url: `https://www.youtube.com/watch?v=${video.videoId}`,
          publishedAt: video.publishedAt.toISOString(),
          content: truncateText(combined, MAX_ITEM_CONTENT_CHARS),
          contentOrigin: "youtube_transcript",
        };
      }

      const fallbackContent = video.description
        ? `${video.title}\n\nOpis filmu: ${video.description}`
        : video.title;

      return {
        sourceId: source.id,
        sourceName: source.name,
        sourceType: "youtube",
        sourceCategory: source.category,
        sourcePriority: source.priority,
        title: video.title,
        url: `https://www.youtube.com/watch?v=${video.videoId}`,
        publishedAt: video.publishedAt.toISOString(),
        content: truncateText(fallbackContent, MAX_ITEM_CONTENT_CHARS),
        contentOrigin: "youtube_description",
      };
    }
  );

  return inspected.filter((item): item is RawContentItem => item !== null);
}
