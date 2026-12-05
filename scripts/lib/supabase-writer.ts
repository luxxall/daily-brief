import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { VideoSummaryInsert } from "./types";

export function createSupabaseAdminClient(
  supabaseUrl: string,
  serviceRoleKey: string
): SupabaseClient {
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Checks in a single Supabase query which youtube_video_id values
 * already exist in public.video_summaries.
 */
export async function getExistingVideoIds(
  supabase: SupabaseClient,
  videoIds: readonly string[]
): Promise<Set<string>> {
  if (videoIds.length === 0) {
    return new Set<string>();
  }

  const uniqueIds = Array.from(new Set(videoIds));
  const { data, error } = await supabase
    .from("video_summaries")
    .select("youtube_video_id")
    .in("youtube_video_id", uniqueIds);

  if (error) {
    throw new Error(
      `Nie udało się sprawdzić istniejących filmów w public.video_summaries: ${error.message}`
    );
  }

  const existing = new Set<string>();
  for (const row of data ?? []) {
    if (typeof row.youtube_video_id === "string" && row.youtube_video_id.length > 0) {
      existing.add(row.youtube_video_id);
    }
  }

  return existing;
}

/**
 * Immediately saves a single generated video summary into public.video_summaries.
 */
export async function saveVideoSummary(
  supabase: SupabaseClient,
  record: VideoSummaryInsert
): Promise<{ id: string | null; inserted: boolean }> {
  const { data, error } = await supabase
    .from("video_summaries")
    .upsert(record, {
      onConflict: "youtube_video_id",
      ignoreDuplicates: true,
    })
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(
      `Nie udało się zapisać skrótu dla filmu ${record.youtube_video_id}: ${error.message}`
    );
  }

  return {
    id: data?.id ? String(data.id) : null,
    inserted: Boolean(data?.id),
  };
}
