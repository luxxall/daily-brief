import { GoogleGenAI, type GoogleGenAIInteraction } from "@google/genai";
import { MAX_TRANSCRIPT_CHARS, sleep, truncateText } from "./text-utils";
import {
  GeminiFullTranscriptSummarySchema,
  VIDEO_SUMMARY_JSON_SCHEMA,
  type ActiveTranscriptSource,
  type FeedVideoCandidate,
  type GeminiVideoSummary,
} from "./types";

export const GEMINI_MODEL_CASCADE = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
] as const;

const AGENTIC_VIDEO_MODELS = new Set<string>([
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
]);

const FALLBACK_DELAY_MS = 1_500;
const MAX_DESCRIPTION_CONTEXT_CHARS = 2_000;
const BACKGROUND_POLL_INTERVAL_MS = 5_000;
const BACKGROUND_MAX_WAIT_MS = 4 * 60 * 1_000;
const BACKGROUND_MAX_POLL_RETRIES = 3;
const IN_PROGRESS_STATUSES = new Set<string>(["in_progress", "queued"]);

export interface VideoSummaryResult {
  summary: GeminiVideoSummary;
  modelUsed: string;
  totalTokens?: number;
}

function buildSystemInstruction(summaryRules: string): string {
  return [
    summaryRules,
    "",
    "---",
    "",
    "## Instrukcje techniczne (obowiązkowe)",
    "- Zwróć WYŁĄCZNIE poprawny obiekt JSON zgodny ze schematem (`tldr`, `key_takeaways`, `notable_facts`, `worth_watching`, `worth_watching_reason`).",
    "- Cała treść odpowiedzi musi być po polsku.",
    "- Zero metakomentarzy typu „W tym filmie autor mówi...”, „Prowadzący omawia...”, „W materiale poruszono...”.",
    "- Podaj dokładnie 4 do 7 konkretnych tez w `key_takeaways` opartych na rzeczywistej treści filmu.",
    "- W `worth_watching_reason` napisz dokładnie jedno konkretne zdanie.",
  ].join("\n");
}

function buildVideoPrompt(params: {
  video: FeedVideoCandidate;
  transcript: string | null;
  transcriptLanguage: string | null;
  transcriptSource: ActiveTranscriptSource;
  description: string;
}): string {
  const { video, transcript, transcriptLanguage, transcriptSource, description } = params;

  const lines: string[] = [
    "Przygotuj głęboki, konkretny skrót poniższego filmu YouTube.",
    "",
    "=== METADANE FILMU ===",
    `Kanał: ${video.channelName}`,
    `Kategoria: ${video.category}`,
    `Tytuł: ${video.title}`,
    `Data publikacji: ${video.publishedAt}`,
    `URL: ${video.videoUrl}`,
    `Źródło treści (transcript_source): ${transcriptSource}`,
  ];

  if (transcriptSource === "transcript" && transcript) {
    if (transcriptLanguage) {
      lines.push(`Język napisów: ${transcriptLanguage}`);
    }
    if (description) {
      lines.push(
        "",
        "=== OPIS FILMU (kontekst pomocniczy) ===",
        truncateText(description, MAX_DESCRIPTION_CONTEXT_CHARS)
      );
    }
    lines.push(
      "",
      "=== TRANSKRYPCJA FILMU ===",
      truncateText(transcript, MAX_TRANSCRIPT_CHARS)
    );
  } else {
    lines.push(
      "",
      "=== INSTRUKCJA ANALIZY BEZPOŚREDNIEGO WIDEO ===",
      "Pełny film YouTube jest załączony jako źródło wideo/audio w tym żądaniu.",
      "Przeanalizuj dokładnie treść wypowiedzi, argumenty i dane z całego materiału wideo (nie ograniczaj się do tytułu i opisu)."
    );
    if (description) {
      lines.push(
        "",
        "=== OPIS FILMU (kontekst pomocniczy) ===",
        truncateText(description, MAX_DESCRIPTION_CONTEXT_CHARS)
      );
    }
  }

  return lines.join("\n");
}

function extractJsonString(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  return trimmed;
}

function getErrorStatusCode(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const record = err as Record<string, unknown>;
  for (const key of ["status", "statusCode", "code"]) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
  }
  const message = record.message;
  if (typeof message === "string") {
    const match = message.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (match?.[1]) {
      return Number.parseInt(match[1], 10);
    }
  }
  return null;
}

function isAuthError(err: unknown): boolean {
  const status = getErrorStatusCode(err);
  if (status === 401 || status === 403) return true;
  const message = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return message.includes("api_key_invalid") || message.includes("invalid api key");
}

function isFallbackableError(err: unknown): boolean {
  if (isAuthError(err)) return false;

  const status = getErrorStatusCode(err);
  if (status !== null && [404, 429, 500, 502, 503, 504].includes(status)) {
    return true;
  }

  const message = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    message.includes("resource_exhausted") ||
    message.includes("unavailable") ||
    message.includes("overloaded") ||
    message.includes("rate limit") ||
    message.includes("quota") ||
    message.includes("not found") ||
    message.includes("timeout") ||
    message.includes("fetch failed")
  );
}

function formatInteractionErrors(
  errors: Array<{ code?: string; message?: string }> | undefined
): string {
  if (!errors || errors.length === 0) return "";
  const formatted = errors
    .map((e) => [e.code, e.message].filter(Boolean).join(": "))
    .filter(Boolean)
    .join("; ");
  return formatted ? ` (${formatted})` : "";
}

async function pollBackgroundInteraction(
  ai: GoogleGenAI,
  initial: GoogleGenAIInteraction,
  model: string
): Promise<GoogleGenAIInteraction> {
  let current = initial;
  const deadline = Date.now() + BACKGROUND_MAX_WAIT_MS;
  let consecutivePollErrors = 0;

  while (IN_PROGRESS_STATUSES.has(current.status)) {
    if (Date.now() >= deadline) {
      await ai.interactions.cancel(current.id).catch(() => undefined);
      throw new Error(
        `Model ${model} przekroczył timeout (${Math.round(
          BACKGROUND_MAX_WAIT_MS / 1_000
        )}s) w trybie background (status: ${current.status})`
      );
    }

    await sleep(BACKGROUND_POLL_INTERVAL_MS);

    try {
      current = await ai.interactions.get(current.id);
      consecutivePollErrors = 0;
    } catch (pollErr) {
      if (isAuthError(pollErr)) {
        throw pollErr;
      }
      consecutivePollErrors += 1;
      if (consecutivePollErrors > BACKGROUND_MAX_POLL_RETRIES) {
        throw pollErr;
      }
    }
  }

  return current;
}

function normalizeSummary(summary: GeminiVideoSummary): GeminiVideoSummary {
  return {
    tldr: summary.tldr.trim(),
    key_takeaways: summary.key_takeaways.map((item) => item.trim()).filter(Boolean),
    notable_facts: summary.notable_facts.map((item) => item.trim()).filter(Boolean),
    worth_watching: summary.worth_watching,
    worth_watching_reason: summary.worth_watching_reason.trim(),
  };
}

export async function summarizeVideoWithGemini(params: {
  apiKey: string;
  summaryRules: string;
  video: FeedVideoCandidate;
  transcript: string | null;
  transcriptLanguage: string | null;
  transcriptSource: ActiveTranscriptSource;
  description: string;
  models?: readonly string[];
}): Promise<VideoSummaryResult> {
  if (params.transcriptSource === "transcript" && !params.transcript) {
    throw new Error("Brak transkrypcji dla trybu transcript.");
  }

  const useDirectVideo = params.transcriptSource === "youtube_video";
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    ...(useDirectVideo ? { apiVersion: "v1beta" } : {}),
  });
  const systemInstruction = buildSystemInstruction(params.summaryRules);
  const promptText = buildVideoPrompt({
    video: params.video,
    transcript: params.transcript,
    transcriptLanguage: params.transcriptLanguage,
    transcriptSource: params.transcriptSource,
    description: params.description,
  });
  const models = params.models ?? GEMINI_MODEL_CASCADE;
  const validationSchema = GeminiFullTranscriptSummarySchema;

  const errors: Array<{ model: string; reason: string }> = [];

  for (let idx = 0; idx < models.length; idx += 1) {
    const model = models[idx];
    const interactionInput = useDirectVideo
      ? [
          { type: "text" as const, text: promptText },
          {
            type: "video" as const,
            uri: params.video.videoUrl,
            resolution: "low" as const,
            ...(AGENTIC_VIDEO_MODELS.has(model)
              ? { processing: "agentic" as const }
              : {}),
          },
        ]
      : promptText;

    let backgroundInteractionId: string | null = null;

    try {
      let interaction = await ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: interactionInput,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: VIDEO_SUMMARY_JSON_SCHEMA,
        },
        ...(useDirectVideo ? { background: true, store: true } : { store: false }),
      });

      if (useDirectVideo) {
        backgroundInteractionId = interaction.id;
        interaction = await pollBackgroundInteraction(ai, interaction, model);
      }

      if (interaction.status !== "completed") {
        const errorDetails = formatInteractionErrors(interaction.errors);
        throw new Error(
          `Model ${model} zakończył przetwarzanie ze statusem "${interaction.status}"${errorDetails}`
        );
      }

      const rawText = interaction.output_text;
      if (!rawText) {
        throw new Error(`Model ${model} zwrócił pustą odpowiedź (status: ${interaction.status})`);
      }

      const jsonText = extractJsonString(rawText);
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(jsonText);
      } catch (parseErr) {
        throw new Error(
          `Model ${model} zwrócił niepoprawny JSON: ${
            parseErr instanceof Error ? parseErr.message : String(parseErr)
          }`
        );
      }

      const validated = validationSchema.safeParse(parsedJson);
      if (!validated.success) {
        const issues = validated.error.issues
          .slice(0, 6)
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ");
        throw new Error(`Odpowiedź modelu ${model} nie przeszła walidacji Zod: ${issues}`);
      }

      return {
        summary: normalizeSummary(validated.data),
        modelUsed: model,
        totalTokens: interaction.usage?.total_tokens,
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      errors.push({ model, reason });

      if (isAuthError(err)) {
        throw new Error(`Błąd uwierzytelniania Gemini API (${model}): ${reason}`);
      }

      const hasNext = idx < models.length - 1;
      const status = getErrorStatusCode(err);
      console.warn(
        `    [AI WARN] Model ${model} nie powiódł się${status ? ` (HTTP ${status})` : ""}: ${reason}`
      );

      if (hasNext && isFallbackableError(err)) {
        await sleep(FALLBACK_DELAY_MS);
      }
    } finally {
      if (backgroundInteractionId) {
        await ai.interactions.delete(backgroundInteractionId).catch(() => undefined);
      }
    }
  }

  const summary = errors.map((e) => `  - ${e.model}: ${e.reason}`).join("\n");
  throw new Error(`Wszystkie modele Gemini w kaskadzie zawiodły:\n${summary}`);
}
