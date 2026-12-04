import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  parseKeyPoints,
  parseSources,
  type Digest,
  type DigestDateEntry,
  type DigestItem,
  type DigestWithItems,
} from "@/types/digest";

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

interface RawDigestRow {
  id: string;
  digest_date: string;
  summary_intro: string;
  items_count: number;
  sources_processed: number;
  model_used: string;
  created_at: string;
}

interface RawDigestItemRow {
  id: string;
  digest_id: string;
  category: string;
  title: string;
  lead: string;
  key_points: unknown;
  priority: number;
  sources: unknown;
  created_at: string;
}

function mapDigestRow(row: RawDigestRow): Digest {
  return {
    id: String(row.id),
    digest_date: String(row.digest_date),
    summary_intro: String(row.summary_intro),
    items_count: Number(row.items_count ?? 0),
    sources_processed: Number(row.sources_processed ?? 0),
    model_used: String(row.model_used ?? ""),
    created_at: String(row.created_at),
  };
}

function mapDigestItemRow(row: RawDigestItemRow): DigestItem {
  return {
    id: String(row.id),
    digest_id: String(row.digest_id),
    category: String(row.category),
    title: String(row.title),
    lead: String(row.lead),
    key_points: parseKeyPoints(row.key_points),
    priority: Number(row.priority),
    sources: parseSources(row.sources),
    created_at: String(row.created_at),
  };
}

export async function fetchRecentDigestDates(
  limit = 7
): Promise<DigestDateEntry[]> {
  const supabase = getSupabasePublicClient();

  const { data, error } = await supabase
    .from("digests")
    .select("digest_date, items_count")
    .order("digest_date", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Nie udało się pobrać listy wydań: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    digest_date: String(row.digest_date),
    items_count: Number(row.items_count ?? 0),
  }));
}

export async function fetchDigestByDate(
  digestDate: string
): Promise<DigestWithItems | null> {
  const supabase = getSupabasePublicClient();

  const { data: digestRow, error: digestError } = await supabase
    .from("digests")
    .select(
      "id, digest_date, summary_intro, items_count, sources_processed, model_used, created_at"
    )
    .eq("digest_date", digestDate)
    .maybeSingle<RawDigestRow>();

  if (digestError) {
    throw new Error(`Nie udało się pobrać wydania: ${digestError.message}`);
  }

  if (!digestRow) {
    return null;
  }

  const { data: itemRows, error: itemsError } = await supabase
    .from("digest_items")
    .select(
      "id, digest_id, category, title, lead, key_points, priority, sources, created_at"
    )
    .eq("digest_id", digestRow.id)
    .order("priority", { ascending: false })
    .order("created_at", { ascending: true })
    .returns<RawDigestItemRow[]>();

  if (itemsError) {
    throw new Error(`Nie udało się pobrać kart wiadomości: ${itemsError.message}`);
  }

  return {
    digest: mapDigestRow(digestRow),
    items: (itemRows ?? []).map(mapDigestItemRow),
  };
}
