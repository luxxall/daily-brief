import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  getSafeThumbnailUrl,
  getSafeVideoUrl,
  parseStringArray,
  parseTranscriptSource,
  parseWorthWatching,
  type VideoSummary,
  type VideoSummaryFlagPatch,
} from "@/types/video-summary";

let cachedClient: SupabaseClient | null = null;

function getSupabasePublicClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Brak konfiguracji NEXT_PUBLIC_SUPABASE_URL lub NEXT_PUBLIC_SUPABASE_ANON_KEY."
    );
  }

  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  return cachedClient;
}

interface RawVideoSummaryRow {
  id: string;
  youtube_video_id: string;
  channel_id: string;
  channel_name: string;
  category: string;
  title: string;
  thumbnail_url: string | null;
  video_url: string;
  published_at: string;
  tldr: string;
  key_takeaways: unknown;
  notable_facts: unknown;
  worth_watching: unknown;
  worth_watching_reason: string;
  transcript_source: unknown;
  model_used: string | null;
  is_read: boolean;
  is_saved: boolean;
  created_at: string;
}

const VIDEO_SUMMARY_SELECT_COLUMNS = [
  "id",
  "youtube_video_id",
  "channel_id",
  "channel_name",
  "category",
  "title",
  "thumbnail_url",
  "video_url",
  "published_at",
  "tldr",
  "key_takeaways",
  "notable_facts",
  "worth_watching",
  "worth_watching_reason",
  "transcript_source",
  "model_used",
  "is_read",
  "is_saved",
  "created_at",
].join(", ");

function mapVideoSummaryRow(row: RawVideoSummaryRow): VideoSummary {
  const youtubeVideoId = String(row.youtube_video_id);
  const rawThumbnail =
    typeof row.thumbnail_url === "string" ? row.thumbnail_url : null;

  return {
    id: String(row.id),
    youtube_video_id: youtubeVideoId,
    channel_id: String(row.channel_id),
    channel_name: String(row.channel_name),
    category: String(row.category),
    title: String(row.title),
    thumbnail_url: getSafeThumbnailUrl(rawThumbnail, youtubeVideoId),
    video_url: getSafeVideoUrl(String(row.video_url ?? ""), youtubeVideoId),
    published_at: String(row.published_at),
    tldr: String(row.tldr),
    key_takeaways: parseStringArray(row.key_takeaways),
    notable_facts: parseStringArray(row.notable_facts),
    worth_watching: parseWorthWatching(row.worth_watching),
    worth_watching_reason: String(row.worth_watching_reason ?? ""),
    transcript_source: parseTranscriptSource(row.transcript_source),
    model_used: typeof row.model_used === "string" ? row.model_used : null,
    is_read: Boolean(row.is_read),
    is_saved: Boolean(row.is_saved),
    created_at: String(row.created_at),
  };
}

export async function fetchVideoSummaries(limit = 200): Promise<VideoSummary[]> {
  const supabase = getSupabasePublicClient();

  const { data, error } = await supabase
    .from("video_summaries")
    .select(VIDEO_SUMMARY_SELECT_COLUMNS)
    .order("published_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<RawVideoSummaryRow[]>();

  if (error) {
    throw new Error(`Nie udało się pobrać skrótów filmów: ${error.message}`);
  }

  return (data ?? []).map(mapVideoSummaryRow);
}

/**
 * Updates only `is_read` and/or `is_saved` columns via public anon key,
 * respecting PostgreSQL column-level UPDATE grants and RLS policies.
 */
export async function updateVideoSummaryFlags(
  id: string,
  patch: VideoSummaryFlagPatch
): Promise<Pick<VideoSummary, "id" | "is_read" | "is_saved">> {
  const payload: VideoSummaryFlagPatch = {};
  if (typeof patch.is_read === "boolean") {
    payload.is_read = patch.is_read;
  }
  if (typeof patch.is_saved === "boolean") {
    payload.is_saved = patch.is_saved;
  }

  if (Object.keys(payload).length === 0) {
    throw new Error("Brak pól do zaktualizowania.");
  }

  const supabase = getSupabasePublicClient();

  const { data, error } = await supabase
    .from("video_summaries")
    .update(payload)
    .eq("id", id)
    .select("id, is_read, is_saved")
    .single<{ id: string; is_read: boolean; is_saved: boolean }>();

  if (error) {
    throw new Error(`Nie udało się zapisać zmiany stanu: ${error.message}`);
  }

  return {
    id: String(data.id),
    is_read: Boolean(data.is_read),
    is_saved: Boolean(data.is_saved),
  };
}

const BATCH_UPDATE_CHUNK_SIZE = 50;

/**
 * Batch-updates `is_read` and/or `is_saved` for multiple video summaries
 * via public anon key, chunked to stay well within PostgREST URL limits.
 */
export async function updateVideoSummariesFlags(
  ids: string[],
  patch: VideoSummaryFlagPatch
): Promise<Array<Pick<VideoSummary, "id" | "is_read" | "is_saved">>> {
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) {
    return [];
  }

  const payload: VideoSummaryFlagPatch = {};
  if (typeof patch.is_read === "boolean") {
    payload.is_read = patch.is_read;
  }
  if (typeof patch.is_saved === "boolean") {
    payload.is_saved = patch.is_saved;
  }

  if (Object.keys(payload).length === 0) {
    throw new Error("Brak pól do zaktualizowania.");
  }

  const supabase = getSupabasePublicClient();
  const updatedRows: Array<Pick<VideoSummary, "id" | "is_read" | "is_saved">> =
    [];

  for (let i = 0; i < uniqueIds.length; i += BATCH_UPDATE_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + BATCH_UPDATE_CHUNK_SIZE);
    const { data, error } = await supabase
      .from("video_summaries")
      .update(payload)
      .in("id", chunk)
      .select("id, is_read, is_saved")
      .returns<Array<{ id: string; is_read: boolean; is_saved: boolean }>>();

    if (error) {
      throw new Error(`Nie udało się zapisać zmian stanu: ${error.message}`);
    }

    for (const row of data ?? []) {
      updatedRows.push({
        id: String(row.id),
        is_read: Boolean(row.is_read),
        is_saved: Boolean(row.is_saved),
      });
    }
  }

  return updatedRows;
}

