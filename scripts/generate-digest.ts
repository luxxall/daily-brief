import {
  getCutoffDate,
  getWarsawDateString,
  loadActiveSources,
  loadEditorialRules,
  loadEnv,
} from "./lib/config";
import { fetchAllSources } from "./lib/fetch-sources";
import { synthesizeDigestWithGemini } from "./lib/gemini-synthesizer";
import { saveDigestIdempotently } from "./lib/supabase-writer";

const LOOKBACK_HOURS = 28;

async function main(): Promise<void> {
  const startedAt = Date.now();
  const now = new Date();
  const digestDate = getWarsawDateString(now);
  const cutoffDate = getCutoffDate(LOOKBACK_HOURS, now);

  console.log("============================================================");
  console.log(`Daily Brief — generowanie wydania na dzień ${digestDate} (Europe/Warsaw)`);
  console.log(`Okno czasowe: ostatnie ${LOOKBACK_HOURS}h (od ${cutoffDate.toISOString()})`);
  console.log("============================================================");

  // 1. Load environment & validated config
  console.log("\n[1/4] Wczytywanie konfiguracji i źródeł...");
  const env = loadEnv();
  const activeSources = loadActiveSources();
  const editorialRules = loadEditorialRules();

  const rssCount = activeSources.filter((s) => s.type === "rss").length;
  const ytCount = activeSources.filter((s) => s.type === "youtube").length;
  console.log(
    `  Aktywne źródła: ${activeSources.length} (RSS: ${rssCount}, YouTube: ${ytCount})`
  );

  if (activeSources.length === 0) {
    throw new Error("Brak aktywnych źródeł (active: true) w config/sources.json.");
  }

  // 2. Fetch materials from all active RSS & YouTube sources
  console.log("\n[2/4] Pobieranie materiałów ze źródeł...");
  const fetched = await fetchAllSources(activeSources, cutoffDate);

  console.log(
    `  Podsumowanie pobierania: ${fetched.items.length} unikalnych materiałów ` +
      `(źródła OK: ${fetched.sourcesProcessed}/${activeSources.length}, błędy: ${fetched.sourcesFailed})`
  );

  if (fetched.items.length === 0) {
    throw new Error(
      `Nie udało się pobrać żadnych materiałów z ostatnich ${LOOKBACK_HOURS}h — przerywam bez nadpisywania bazy.`
    );
  }

  // 3. Synthesize and deduplicate via Gemini API
  console.log("\n[3/4] Synteza i deduplikacja przez Gemini API...");
  const synthesis = await synthesizeDigestWithGemini({
    apiKey: env.GEMINI_API_KEY,
    editorialRules,
    items: fetched.items,
    digestDate,
  });

  const multiSourceCards = synthesis.digest.items.filter(
    (item) => item.sources.length > 1
  ).length;
  console.log(
    `  Karty połączone z wielu źródeł (deduplikacja): ${multiSourceCards}/${synthesis.digest.items.length}`
  );

  // 4. Save idempotently to Supabase
  console.log("\n[4/4] Zapis idempotentny do Supabase...");
  const saved = await saveDigestIdempotently({
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    digestDate,
    summaryIntro: synthesis.digest.summary_intro,
    items: synthesis.digest.items,
    sourcesProcessed: fetched.sourcesProcessed,
    modelUsed: synthesis.modelUsed,
  });

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log("\n============================================================");
  console.log("GOTOWE! Wydanie zapisane w Supabase:");
  console.log(`  digest_id:         ${saved.digestId}`);
  console.log(`  digest_date:       ${saved.digestDate}`);
  console.log(`  items_count:       ${saved.itemsInserted}`);
  console.log(`  sources_processed: ${fetched.sourcesProcessed}`);
  console.log(`  model_used:        ${synthesis.modelUsed}`);
  console.log(`  czas wykonania:    ${elapsedSec}s`);
  console.log("============================================================");
}

main().catch((err) => {
  console.error("\n[FATAL] Generowanie wydania zakończyło się błędem:");
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
