import { z } from "zod";

export const CATEGORIES = [
  "Polska",
  "Świat i Geopolityka",
  "Technologia i AI",
  "Gospodarka",
  "F1",
  "Gry",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CategorySchema = z.enum(CATEGORIES);

const BaseSourceSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  category: CategorySchema,
  priority: z.number().int().min(1).max(5),
  active: z.boolean(),
});

export const RssSourceSchema = BaseSourceSchema.extend({
  type: z.literal("rss"),
  url: z.string().trim().url(),
});

export const YoutubeSourceSchema = BaseSourceSchema.extend({
  type: z.literal("youtube"),
  channelId: z.string().trim().min(1),
});

export const SourceConfigSchema = z.discriminatedUnion("type", [
  RssSourceSchema,
  YoutubeSourceSchema,
]);

export const SourcesFileSchema = z.object({
  version: z.number().int().positive(),
  sources: z.array(SourceConfigSchema),
});

export type RssSourceConfig = z.infer<typeof RssSourceSchema>;
export type YoutubeSourceConfig = z.infer<typeof YoutubeSourceSchema>;
export type SourceConfig = z.infer<typeof SourceConfigSchema>;
export type SourcesFile = z.infer<typeof SourcesFileSchema>;

export interface RawContentItem {
  sourceId: string;
  sourceName: string;
  sourceType: "rss" | "youtube";
  sourceCategory: Category;
  sourcePriority: number;
  title: string;
  url: string;
  publishedAt: string; // ISO 8601
  content: string;
  contentOrigin: "rss_feed" | "rss_article" | "youtube_transcript" | "youtube_description";
}

export interface SourceFetchReport {
  sourceId: string;
  sourceName: string;
  sourceType: "rss" | "youtube";
  success: boolean;
  itemsCount: number;
  error?: string;
}

export const DigestItemSourceSchema = z.object({
  title: z.string().trim().min(1),
  url: z.string().trim().url(),
  source_name: z.string().trim().min(1),
  type: z.enum(["rss", "youtube"]),
});

export const DigestItemSchema = z.object({
  category: CategorySchema,
  title: z.string().trim().min(1).max(160),
  lead: z.string().trim().min(1),
  key_points: z.array(z.string().trim().min(1)).min(3).max(4),
  priority: z.number().int().min(1).max(5),
  sources: z.array(DigestItemSourceSchema).min(1),
});

export const GeminiDigestResponseSchema = z.object({
  summary_intro: z.string().trim().min(1),
  items: z.array(DigestItemSchema).min(1),
});

export type DigestItemSource = z.infer<typeof DigestItemSourceSchema>;
export type DigestItem = z.infer<typeof DigestItemSchema>;
export type GeminiDigestResponse = z.infer<typeof GeminiDigestResponseSchema>;

/**
 * Compact JSON Schema passed to Gemini Interactions API `response_format.schema`.
 * Avoids nested minItems/maxItems and integer min/max bounds that trigger
 * Gemini's FSM state-limit 400 error; exact bounds are enforced by Zod afterwards.
 */
export const DIGEST_RESPONSE_JSON_SCHEMA = {
  type: "object",
  properties: {
    summary_intro: {
      type: "string",
      description: "2-3 concise Polish sentences summarizing the day.",
    },
    items: {
      type: "array",
      description: "10-20 deduplicated news cards sorted by priority desc.",
      items: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: [...CATEGORIES],
          },
          title: {
            type: "string",
            description: "Factual Polish headline, max 90 chars, no clickbait.",
          },
          lead: {
            type: "string",
            description: "1-2 Polish sentences explaining the core fact.",
          },
          key_points: {
            type: "array",
            description: "3-4 short factual bullet points.",
            items: {
              type: "string",
            },
          },
          priority: {
            type: "integer",
            description: "Integer priority from 1 to 5 (5 = highest).",
          },
          sources: {
            type: "array",
            description: "All merged source materials for this story.",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                url: { type: "string" },
                source_name: { type: "string" },
                type: {
                  type: "string",
                  enum: ["rss", "youtube"],
                },
              },
              required: ["title", "url", "source_name", "type"],
            },
          },
        },
        required: [
          "category",
          "title",
          "lead",
          "key_points",
          "priority",
          "sources",
        ],
      },
    },
  },
  required: ["summary_intro", "items"],
} as const;
