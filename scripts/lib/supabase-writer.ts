import { createClient } from "@supabase/supabase-js";
import type { DigestItem } from "./types";

export interface SaveDigestParams {
  supabaseUrl: string;
  serviceRoleKey: string;
  digestDate: string; // YYYY-MM-DD (Europe/Warsaw)
  summaryIntro: string;
  items: readonly DigestItem[];
  sourcesProcessed: number;
  modelUsed: string;
}

export interface SaveDigestResult {
  digestId: string;
  digestDate: string;
  itemsInserted: number;
}

export async function saveDigestIdempotently(
  params: SaveDigestParams
): Promise<SaveDigestResult> {
  const supabase = createClient(params.supabaseUrl, params.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  // 1. Atomic upsert on unique digest_date so re-runs on the same day never create duplicates.
  const { data: digestRow, error: upsertError } = await supabase
    .from("digests")
    .upsert(
      {
        digest_date: params.digestDate,
        summary_intro: params.summaryIntro,
        items_count: params.items.length,
        sources_processed: params.sourcesProcessed,
        model_used: params.modelUsed,
        created_at: new Date().toISOString(),
      },
      { onConflict: "digest_date" }
    )
    .select("id")
    .single();

  if (upsertError || !digestRow?.id) {
    throw new Error(
      `Nie udało się zapisać rekordu w tabeli digests: ${
        upsertError?.message ?? "brak zwróconego ID"
      }`
    );
  }

  const digestId = String(digestRow.id);

  // 2. Remove any previous items for this digest_id before inserting the fresh batch.
  const { error: deleteError } = await supabase
    .from("digest_items")
    .delete()
    .eq("digest_id", digestId);

  if (deleteError) {
    throw new Error(
      `Nie udało się wyczyścić poprzednich kart w digest_items (digest_id=${digestId}): ${deleteError.message}`
    );
  }

  // 3. Insert newly synthesized cards.
  const rows = params.items.map((item) => ({
    digest_id: digestId,
    category: item.category,
    title: item.title,
    lead: item.lead,
    key_points: item.key_points,
    priority: item.priority,
    sources: item.sources,
  }));

  const { error: insertError } = await supabase.from("digest_items").insert(rows);

  if (insertError) {
    throw new Error(
      `Nie udało się wstawić kart do tabeli digest_items (digest_id=${digestId}): ${insertError.message}`
    );
  }

  return {
    digestId,
    digestDate: params.digestDate,
    itemsInserted: rows.length,
  };
}
