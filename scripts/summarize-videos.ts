import {
  getCutoffDate,
  loadActiveChannels,
  loadEnv,
  loadSummaryRules,
  parseCliArgs,
} from "./lib/config";
import { summarizeVideoWithGemini } from "./lib/gemini-summarizer";
import {
  createSupabaseAdminClient,
  getExistingVideoIds,
  saveVideoSummary,
} from "./lib/supabase-writer";
import { sleep } from "./lib/text-utils";
import type { ActiveTranscriptSource, VideoSummaryInsert } from "./lib/types";
import {
  fetchAllChannelsFeed,
  fetchVideoTranscript,
  orderVideosRoundRobinByChannel,
} from "./lib/youtube-fetcher";

const INTER_VIDEO_DELAY_MS = 2_500;
const MAX_DIRECT_VIDEO_DURATION_SECONDS = 90 * 60; // 90 min guard for free-tier 8h/day YouTube video limit

async function main(): Promise<void> {
  const startedAt = Date.now();
  const options = parseCliArgs(process.argv.slice(2));
  const now = new Date();
  const cutoffDate = getCutoffDate(options.hours, now);

  console.log("============================================================");
  console.log("YouTube Video Summaries — generowanie głębokich skrótów");
  console.log(`Limit na uruchomienie: ${options.limit} filmów`);
  console.log(
    `Okno czasowe: ostatnie ${options.hours}h (od ${cutoffDate.toISOString()})`
  );
  console.log("============================================================");

  // 1. Load environment, validated channel config & summary rules
  console.log("\n[1/4] Wczytywanie konfiguracji i aktywnych kanałów...");
  const env = loadEnv();
  const activeChannels = loadActiveChannels();
  const summaryRules = loadSummaryRules();

  console.log(`  Aktywne kanały YouTube: ${activeChannels.length}`);
  if (activeChannels.length === 0) {
    throw new Error("Brak aktywnych kanałów (active: true) w config/channels.json.");
  }

  // 2. Fetch YouTube RSS feeds for all active channels (filtering Shorts & older videos)
  console.log("\n[2/4] Pobieranie feedów RSS z kanałów YouTube...");
  const feedResult = await fetchAllChannelsFeed(activeChannels, cutoffDate);

  console.log(
    `  Znaleziono ${feedResult.candidates.length} kandydatów w oknie ${options.hours}h ` +
      `(kanały OK: ${feedResult.channelsSucceeded}/${activeChannels.length}, błędy: ${feedResult.channelsFailed})`
  );

  if (feedResult.channelsSucceeded === 0 && feedResult.channelsFailed > 0) {
    throw new Error(
      `Nie udało się pobrać żadnego z ${activeChannels.length} feedów YouTube — sprawdź połączenie sieciowe.`
    );
  }

  if (feedResult.candidates.length === 0) {
    console.log("\nBrak nowych filmów w zadanym oknie czasowym. Kończę bez zmian.");
    return;
  }

  // 3. Check in ONE Supabase query which youtube_video_id already exist
  console.log("\n[3/4] Sprawdzanie istniejących skrótów w Supabase...");
  const supabase = createSupabaseAdminClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY
  );

  const candidateIds = feedResult.candidates.map((c) => c.youtubeVideoId);
  const existingIds = await getExistingVideoIds(supabase, candidateIds);
  const missingVideos = orderVideosRoundRobinByChannel(
    feedResult.candidates.filter((candidate) => !existingIds.has(candidate.youtubeVideoId))
  );
  const uniqueMissingChannels = new Set(missingVideos.map((v) => v.channelId)).size;

  console.log(
    `  Już w bazie: ${existingIds.size} | Nowe do przetworzenia: ${missingVideos.length} ` +
      `(kanały: ${uniqueMissingChannels}, kolejność: round-robin, limit: ${options.limit})`
  );

  if (missingVideos.length === 0) {
    console.log("\nWszystkie filmy z tego okna czasowego mają już skróty w bazie. Kończę.");
    return;
  }

  // 4. Process each new video independently (1 video = 1 Gemini call + immediate DB save)
  console.log(
    "\n[4/4] Przetwarzanie nowych filmów (napisy -> fallback na analizę wideo YouTube w Gemini, bez description_fallback)..."
  );

  let attemptedCount = 0;
  let savedCount = 0;
  let savedViaTranscriptCount = 0;
  let savedViaDirectVideoCount = 0;
  let failedCount = 0;
  let skippedShortsCount = 0;
  let skippedUnavailableCount = 0;

  for (let idx = 0; idx < missingVideos.length && attemptedCount < options.limit; idx += 1) {
    const video = missingVideos[idx];
    const remainingCandidates = missingVideos.length - idx - 1;

    try {
      console.log(
        `\n  (${attemptedCount + 1}/${options.limit}) [${video.channelName}] ${video.title} (${video.youtubeVideoId})`
      );

      // a) Fetch transcript (PL/EN), duration, live/upcoming flag, and detect hidden Shorts
      const transcriptInfo = await fetchVideoTranscript(video.youtubeVideoId);

      if (transcriptInfo.isShort) {
        skippedShortsCount += 1;
        console.log(`    [SKIP] Wykryto YouTube Short (${video.youtubeVideoId}) — pomijam.`);
        continue;
      }

      if (transcriptInfo.isLiveOrUpcoming) {
        skippedUnavailableCount += 1;
        console.log(
          `    [SKIP] Transmisja na żywo lub zaplanowana premiera (${video.youtubeVideoId}) — spróbuję po zakończeniu.`
        );
        continue;
      }

      const bestDescription =
        transcriptInfo.playerDescription &&
        transcriptInfo.playerDescription.length > video.description.length
          ? transcriptInfo.playerDescription
          : video.description;

      let transcriptSource: ActiveTranscriptSource;

      if (transcriptInfo.transcript) {
        transcriptSource = "transcript";
        console.log(
          `    Napisy (${transcriptInfo.language ?? "auto"}): ${transcriptInfo.transcript.length.toLocaleString("pl-PL")} znaków`
        );
      } else {
        if (
          transcriptInfo.durationSeconds !== null &&
          transcriptInfo.durationSeconds > MAX_DIRECT_VIDEO_DURATION_SECONDS
        ) {
          skippedUnavailableCount += 1;
          const durationMin = Math.round(transcriptInfo.durationSeconds / 60);
          console.log(
            `    [SKIP] Brak napisów, a film trwa ${durationMin} min (powyżej limitu ${MAX_DIRECT_VIDEO_DURATION_SECONDS / 60} min dla analizy wideo) — pomijam do czasu pojawienia się napisów.`
          );
          continue;
        }

        transcriptSource = "youtube_video";
        const durationNote =
          transcriptInfo.durationSeconds !== null
            ? ` (~${Math.max(1, Math.round(transcriptInfo.durationSeconds / 60))} min)`
            : "";
        console.log(
          `    Brak napisów — używam bezpośredniej analizy wideo YouTube w Gemini${durationNote} (youtube_video)`
        );
      }

      attemptedCount += 1;

      // b) Generate deep summary with Gemini (model fallback cascade + Structured Output + Zod)
      const aiResult = await summarizeVideoWithGemini({
        apiKey: env.GEMINI_API_KEY,
        summaryRules,
        video,
        transcript: transcriptInfo.transcript,
        transcriptLanguage: transcriptInfo.language,
        transcriptSource,
        description: bestDescription,
      });

      // c) Immediately persist this single summary to Supabase
      const row: VideoSummaryInsert = {
        youtube_video_id: video.youtubeVideoId,
        channel_id: video.channelId,
        channel_name: video.channelName,
        category: video.category,
        title: video.title,
        thumbnail_url: video.thumbnailUrl,
        video_url: video.videoUrl,
        published_at: video.publishedAt,
        tldr: aiResult.summary.tldr,
        key_takeaways: aiResult.summary.key_takeaways,
        notable_facts: aiResult.summary.notable_facts,
        worth_watching: aiResult.summary.worth_watching,
        worth_watching_reason: aiResult.summary.worth_watching_reason,
        transcript_source: transcriptSource,
        model_used: aiResult.modelUsed,
      };

      const saved = await saveVideoSummary(supabase, row);
      savedCount += 1;
      if (transcriptSource === "transcript") {
        savedViaTranscriptCount += 1;
      } else {
        savedViaDirectVideoCount += 1;
      }

      const tokenNote = aiResult.totalTokens
        ? `, tokeny: ${aiResult.totalTokens.toLocaleString("pl-PL")}`
        : "";
      console.log(
        `    [OK] Zapisano w video_summaries (id=${saved.id ?? "istniał"}, źródło=${transcriptSource}, ` +
          `model=${aiResult.modelUsed}, ocena=${aiResult.summary.worth_watching}, ` +
          `tezy=${aiResult.summary.key_takeaways.length}, fakty=${aiResult.summary.notable_facts.length}${tokenNote})`
      );
    } catch (err) {
      failedCount += 1;
      const message = err instanceof Error ? err.message : String(err);
      console.error(`    [ERROR] Film ${video.youtubeVideoId} nie powiódł się (pominięty, bez zapisu): ${message}`);
    }

    // d) Polite pause between Gemini calls to stay safely within free-tier RPM limits
    const willProcessMore = attemptedCount < options.limit && remainingCandidates > 0;
    if (willProcessMore) {
      await sleep(INTER_VIDEO_DELAY_MS);
    }
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log("\n============================================================");
  console.log("PODSUMOWANIE URUCHOMIENIA:");
  console.log(`  Kanały sprawdzone:          ${feedResult.channelsSucceeded}/${activeChannels.length}`);
  console.log(`  Kandydaci w oknie:          ${feedResult.candidates.length}`);
  console.log(`  Pominięte (w bazie):        ${existingIds.size}`);
  console.log(`  Pominięte (Shorts):         ${skippedShortsCount}`);
  console.log(`  Pominięte (live/za długie): ${skippedUnavailableCount}`);
  console.log(
    `  Zapisane skróty:            ${savedCount} (napisy: ${savedViaTranscriptCount}, wideo YouTube: ${savedViaDirectVideoCount})`
  );
  console.log(`  Błędy filmów:               ${failedCount}`);
  console.log(`  Czas wykonania:             ${elapsedSec}s`);
  console.log("============================================================");

  if (attemptedCount > 0 && savedCount === 0 && failedCount > 0) {
    throw new Error("Żaden z przetwarzanych filmów nie został zapisany — sprawdź logi powyżej.");
  }
}

main().catch((err) => {
  console.error("\n[FATAL] Pipeline zakończył się błędem:");
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
