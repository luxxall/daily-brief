import Parser from "rss-parser";
import {
  DEFAULT_HTTP_TIMEOUT_MS,
  MAX_TRANSCRIPT_CHARS,
  decodeHtmlEntities,
  decodeResponseBuffer,
  fetchWithTimeout,
  mapWithConcurrency,
  normalizeWhitespace,
  stripHtml,
  truncateText,
} from "./text-utils";
import type {
  ChannelConfig,
  ChannelFetchReport,
  FeedVideoCandidate,
  VideoTranscriptResult,
} from "./types";

const YT_FEED_TIMEOUT_MS = 10_000;
const CHANNEL_FEED_CONCURRENCY = 5;

interface YoutubeMediaThumbnail {
  $?: {
    url?: string;
  };
}

interface YoutubeMediaGroup {
  "media:description"?: string[];
  "media:title"?: string[];
  "media:thumbnail"?: YoutubeMediaThumbnail[];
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
  playabilityStatus?: {
    status?: string;
  };
  videoDetails?: {
    lengthSeconds?: string;
    shortDescription?: string;
    isLive?: boolean;
    isUpcoming?: boolean;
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

function extractThumbnailUrl(item: YoutubeFeedItem, videoId: string): string {
  const fromMedia = item["media:group"]?.["media:thumbnail"]?.[0]?.$?.url?.trim();
  if (fromMedia) {
    return fromMedia;
  }
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export async function fetchChannelFeedVideos(
  channel: ChannelConfig,
  cutoffDate: Date
): Promise<FeedVideoCandidate[]> {
  const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
    channel.channelId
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
      `HTTP ${response.status} ${response.statusText} dla feedu YouTube (${channel.channelId})`
    );
  }

  const buffer = await response.arrayBuffer();
  const xml = decodeResponseBuffer(buffer, response.headers.get("content-type"));
  const feed = await youtubeFeedParser.parseString(xml);

  const candidates: FeedVideoCandidate[] = [];

  for (const item of feed.items ?? []) {
    const rawDate = item.isoDate ?? item.pubDate;
    if (!rawDate) continue;
    const publishedAt = new Date(rawDate);
    if (Number.isNaN(publishedAt.getTime()) || publishedAt < cutoffDate) {
      continue;
    }

    const rawLink = item.link?.trim() ?? "";
    if (rawLink.toLowerCase().includes("/shorts/")) {
      continue;
    }

    const videoId = extractVideoId(item);
    const title = normalizeWhitespace(stripHtml(item.title ?? ""));
    if (!videoId || !title) continue;

    const rawDescription =
      item["media:group"]?.["media:description"]?.[0] ?? item.contentSnippet ?? "";
    const description = normalizeWhitespace(stripHtml(rawDescription));

    if (isLikelyShortByMetadata(title, description, rawLink)) {
      continue;
    }

    candidates.push({
      youtubeVideoId: videoId,
      channelId: channel.channelId,
      channelName: channel.name,
      category: channel.category,
      title,
      thumbnailUrl: extractThumbnailUrl(item, videoId),
      videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
      description,
      publishedAt: publishedAt.toISOString(),
    });
  }

  return candidates;
}

export interface FetchAllFeedsResult {
  candidates: FeedVideoCandidate[];
  channelsSucceeded: number;
  channelsFailed: number;
  reports: ChannelFetchReport[];
}

export async function fetchAllChannelsFeed(
  channels: readonly ChannelConfig[],
  cutoffDate: Date
): Promise<FetchAllFeedsResult> {
  const allCandidates: FeedVideoCandidate[] = [];

  const reports = await mapWithConcurrency(
    channels,
    CHANNEL_FEED_CONCURRENCY,
    async (channel): Promise<ChannelFetchReport> => {
      try {
        const items = await fetchChannelFeedVideos(channel, cutoffDate);
        allCandidates.push(...items);

        if (items.length > 0) {
          console.log(`  [YT] ${channel.name}: ${items.length} film(ów) w oknie czasowym`);
        }

        return {
          channelId: channel.channelId,
          channelName: channel.name,
          success: true,
          candidatesCount: items.length,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn(`  [WARN] Kanał "${channel.name}" nie powiódł się: ${message}`);

        return {
          channelId: channel.channelId,
          channelName: channel.name,
          success: false,
          candidatesCount: 0,
          error: message,
        };
      }
    }
  );

  // Deduplicate by youtubeVideoId and sort newest first
  const seenIds = new Set<string>();
  const uniqueCandidates: FeedVideoCandidate[] = [];
  for (const candidate of allCandidates) {
    if (seenIds.has(candidate.youtubeVideoId)) continue;
    seenIds.add(candidate.youtubeVideoId);
    uniqueCandidates.push(candidate);
  }

  uniqueCandidates.sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
  );

  const channelsSucceeded = reports.filter((r) => r.success).length;
  const channelsFailed = reports.length - channelsSucceeded;

  return {
    candidates: uniqueCandidates,
    channelsSucceeded,
    channelsFailed,
    reports,
  };
}

/**
 * Interleaves videos in round-robin order by channel (newest first within each channel,
 * channels ordered by their freshest video) so high-volume channels cannot starve quieter ones.
 */
export function orderVideosRoundRobinByChannel(
  videos: readonly FeedVideoCandidate[]
): FeedVideoCandidate[] {
  const sorted = [...videos].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
  );

  const queuesByChannel = new Map<string, FeedVideoCandidate[]>();
  for (const video of sorted) {
    const queue = queuesByChannel.get(video.channelId);
    if (queue) {
      queue.push(video);
    } else {
      queuesByChannel.set(video.channelId, [video]);
    }
  }

  const queues = Array.from(queuesByChannel.values());
  const ordered: FeedVideoCandidate[] = [];

  for (let round = 0; ; round += 1) {
    let addedInRound = false;
    for (const queue of queues) {
      const candidate = queue[round];
      if (candidate) {
        ordered.push(candidate);
        addedInRound = true;
      }
    }
    if (!addedInRound) {
      break;
    }
  }

  return ordered;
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

export async function fetchVideoTranscript(
  videoId: string
): Promise<VideoTranscriptResult> {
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

  const rawShortDesc = player?.videoDetails?.shortDescription;
  const playerDescription = rawShortDesc ? normalizeWhitespace(stripHtml(rawShortDesc)) : null;

  const isLiveOrUpcoming =
    player?.videoDetails?.isLive === true ||
    player?.videoDetails?.isUpcoming === true ||
    player?.playabilityStatus?.status === "LIVE_STREAM_OFFLINE";

  const parsedLength = Number.parseInt(player?.videoDetails?.lengthSeconds ?? "", 10);
  const durationSeconds =
    Number.isFinite(parsedLength) && parsedLength > 0 ? parsedLength : null;

  if (durationSeconds === null || durationSeconds <= 185) {
    const shortCheck = await isShortViaEndpoint(videoId);
    if (
      shortCheck === true ||
      (shortCheck === null && durationSeconds !== null && durationSeconds <= 65)
    ) {
      return {
        isShort: true,
        isLiveOrUpcoming: false,
        durationSeconds,
        transcript: null,
        language: null,
        playerDescription,
      };
    }
  }

  if (isLiveOrUpcoming) {
    return {
      isShort: false,
      isLiveOrUpcoming: true,
      durationSeconds,
      transcript: null,
      language: null,
      playerDescription,
    };
  }

  const preferred = pickPreferredCaptionTrack(tracks);
  if (!preferred?.baseUrl) {
    return {
      isShort: false,
      isLiveOrUpcoming: false,
      durationSeconds,
      transcript: null,
      language: null,
      playerDescription,
    };
  }

  const rawTranscript = await downloadCaptionTrack(preferred.baseUrl);
  const transcript = rawTranscript ? truncateText(rawTranscript, MAX_TRANSCRIPT_CHARS) : null;

  return {
    isShort: false,
    isLiveOrUpcoming: false,
    durationSeconds,
    transcript,
    language: preferred.languageCode ?? null,
    playerDescription,
  };
}
