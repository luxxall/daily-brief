import { GoogleGenAI } from "@google/genai";
import { truncateText } from "./text-utils";
import {
  DIGEST_RESPONSE_JSON_SCHEMA,
  GeminiDigestResponseSchema,
  type DigestItem,
  type DigestItemSource,
  type GeminiDigestResponse,
  type RawContentItem,
} from "./types";

export const GEMINI_MODEL_CASCADE = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
] as const;

const MAX_TOTAL_PROMPT_CHARS = 240_000;
const FALLBACK_DELAY_MS = 1_500;

export interface SynthesisResult {
  digest: GeminiDigestResponse;
  modelUsed: string;
  totalTokens?: number;
}

function buildSystemInstruction(editorialRules: string): string {
  return [
    editorialRules,
    "",
    "---",
    "",
    "## Dodatkowe instrukcje techniczne (obowiązkowe)",
    "- Zwróć WYŁĄCZNIE poprawny obiekt JSON zgodny z przekazanym schematem (`summary_intro`, `items`).",
    "- **Krytyczne — deduplikacja między źródłami:** Jeśli dwa lub więcej materiałów (np. artykuł RSS z Onetu/Bankiera i film z YouTube) dotyczą tego samego wydarzenia lub głównego tematu, MUSISZ połączyć je w JEDNĄ kartę w `items` i umieścić WSZYSTKIE wykorzystane materiały w tablicy `sources` tej karty.",
    "- W polu `sources` używaj WYŁĄCZNIE dokładnych wartości `url`, `source_name`, `type` oraz `title` z dostarczonych poniżej materiałów wejściowych. Nigdy nie wymyślaj adresów URL ani nazw źródeł.",
    "- Posortuj karty w `items` malejąco według pola `priority` (od 5 do 1).",
    "- Każda karta musi mieć dokładnie 3 lub 4 konkretne, faktograficzne punkty w `key_points`.",
    "- Zwracaj uwagę na wszystkie aktywne kategorie (szczególnie gdy pojawiły się ważne materiały z Polski, Świata i Geopolityki, Technologii i AI, Gospodarki, F1 lub Gier), ale nie dodawaj słabych zapychaczy.",
  ].join("\n");
}

function buildMaterialsPrompt(
  items: readonly RawContentItem[],
  digestDate: string
): string {
  // Dynamically tighten per-item budget only if total payload would exceed safe context budget.
  const totalRawChars = items.reduce((acc, item) => acc + item.content.length, 0);
  const perItemCap =
    totalRawChars > MAX_TOTAL_PROMPT_CHARS
      ? Math.max(1_500, Math.floor(MAX_TOTAL_PROMPT_CHARS / Math.max(items.length, 1)))
      : 8_000;

  const header = [
    `Data wydania (strefa Europe/Warsaw): ${digestDate}`,
    `Liczba zebranych materiałów źródłowych z ostatnich 28 godzin: ${items.length}`,
    "",
    "Przeanalizuj poniższe materiały, połącz duplikaty tematyczne (między portalami RSS i kanałami YouTube) w pojedyncze karty z wieloma wpisami w `sources`, i przygotuj dzisiejsze wydanie Daily Brief.",
    "",
    "=== MATERIAŁY ŹRÓDŁOWE ===",
  ].join("\n");

  const blocks = items.map((item, idx) => {
    const content =
      item.content.length > perItemCap ? truncateText(item.content, perItemCap) : item.content;

    return [
      `--- [MATERIAŁ #${idx + 1}] ---`,
      `source_name: ${item.sourceName}`,
      `type: ${item.sourceType}`,
      `suggested_category: ${item.sourceCategory}`,
      `source_priority: ${item.sourcePriority}`,
      `published_at: ${item.publishedAt}`,
      `title: ${item.title}`,
      `url: ${item.url}`,
      `content:`,
      content,
    ].join("\n");
  });

  return `${header}\n\n${blocks.join("\n\n")}`;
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

function normalizeDigest(digest: GeminiDigestResponse): GeminiDigestResponse {
  const cleanedItems: DigestItem[] = digest.items.map((item) => {
    const seenSourceUrls = new Set<string>();
    const uniqueSources: DigestItemSource[] = [];

    for (const src of item.sources) {
      const key = src.url.trim();
      if (seenSourceUrls.has(key)) continue;
      seenSourceUrls.add(key);
      uniqueSources.push({
        title: src.title.trim(),
        url: key,
        source_name: src.source_name.trim(),
        type: src.type,
      });
    }

    return {
      ...item,
      title: item.title.trim(),
      lead: item.lead.trim(),
      key_points: item.key_points.map((pt) => pt.trim()),
      sources: uniqueSources,
    };
  });

  cleanedItems.sort((a, b) => b.priority - a.priority);

  return {
    summary_intro: digest.summary_intro.trim(),
    items: cleanedItems.slice(0, 20),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function synthesizeDigestWithGemini(params: {
  apiKey: string;
  editorialRules: string;
  items: readonly RawContentItem[];
  digestDate: string;
  models?: readonly string[];
}): Promise<SynthesisResult> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const systemInstruction = buildSystemInstruction(params.editorialRules);
  const promptInput = buildMaterialsPrompt(params.items, params.digestDate);
  const models = params.models ?? GEMINI_MODEL_CASCADE;

  console.log(
    `  [AI] Przygotowano kontekst: ${params.items.length} materiałów (${promptInput.length.toLocaleString("pl-PL")} znaków)`
  );

  const errors: Array<{ model: string; reason: string }> = [];

  for (let idx = 0; idx < models.length; idx += 1) {
    const model = models[idx];
    console.log(`  [AI] Próba syntezy modelem: ${model} (${idx + 1}/${models.length})...`);

    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: promptInput,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: DIGEST_RESPONSE_JSON_SCHEMA,
        },
        store: false,
      });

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

      const validated = GeminiDigestResponseSchema.safeParse(parsedJson);
      if (!validated.success) {
        const issues = validated.error.issues
          .slice(0, 6)
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ");
        throw new Error(`Odpowiedź modelu ${model} nie przeszła walidacji Zod: ${issues}`);
      }

      const normalized = normalizeDigest(validated.data);
      const totalTokens = interaction.usage?.total_tokens;

      console.log(
        `  [AI] Sukces (${model}): wygenerowano ${normalized.items.length} kart` +
          (totalTokens ? ` (tokeny: ${totalTokens.toLocaleString("pl-PL")})` : "")
      );

      return {
        digest: normalized,
        modelUsed: model,
        totalTokens,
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
        `  [AI WARN] Model ${model} nie powiódł się${status ? ` (HTTP ${status})` : ""}: ${reason}`
      );

      if (hasNext) {
        if (isFallbackableError(err)) {
          console.warn(
            `  [AI] Przełączam na kolejny model w kaskadzie za ${FALLBACK_DELAY_MS}ms...`
          );
          await sleep(FALLBACK_DELAY_MS);
        } else {
          console.warn(`  [AI] Próbuję kolejny model w kaskadzie...`);
        }
      }
    }
  }

  const summary = errors.map((e) => `  - ${e.model}: ${e.reason}`).join("\n");
  throw new Error(`Wszystkie modele Gemini w kaskadzie zawiodły:\n${summary}`);
}
