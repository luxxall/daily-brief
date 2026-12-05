import { z } from "zod";

export const WORTH_WATCHING_VALUES = [
  "summary_enough",
  "worth_watching",
  "must_watch",
] as const;

export type WorthWatching = (typeof WORTH_WATCHING_VALUES)[number];

export const TRANSCRIPT_SOURCE_VALUES = [
  "transcript",
  "youtube_video",
  "description_fallback",
] as const;

export type TranscriptSource = (typeof TRANSCRIPT_SOURCE_VALUES)[number];
export type ActiveTranscriptSource = "transcript" | "youtube_video";

export const ChannelConfigSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  channelId: z.string().trim().min(1),
  category: z.string().trim().min(1),
  active: z.boolean(),
});

export const ChannelsFileSchema = z.object({
  channels: z.array(ChannelConfigSchema),
});

export type ChannelConfig = z.infer<typeof ChannelConfigSchema>;
export type ChannelsFile = z.infer<typeof ChannelsFileSchema>;

export interface FeedVideoCandidate {
  youtubeVideoId: string;
  channelId: string;
  channelName: string;
  category: string;
  title: string;
  thumbnailUrl: string;
  videoUrl: string;
  description: string;
  publishedAt: string; // ISO 8601
}

export interface ChannelFetchReport {
  channelId: string;
  channelName: string;
  success: boolean;
  candidatesCount: number;
  error?: string;
}

export interface VideoTranscriptResult {
  isShort: boolean;
  isLiveOrUpcoming: boolean;
  durationSeconds: number | null;
  transcript: string | null;
  language: string | null;
  playerDescription: string | null;
}

export const GeminiVideoSummarySchema = z.object({
  tldr: z.string().trim().min(1),
  key_takeaways: z.array(z.string().trim().min(1)).min(1).max(7),
  notable_facts: z.array(z.string().trim().min(1)).default([]),
  worth_watching: z.enum(WORTH_WATCHING_VALUES),
  worth_watching_reason: z.string().trim().min(1),
});

export const GeminiFullTranscriptSummarySchema = GeminiVideoSummarySchema.extend({
  key_takeaways: z.array(z.string().trim().min(1)).min(4).max(7),
});

export type GeminiVideoSummary = z.infer<typeof GeminiVideoSummarySchema>;

export interface VideoSummaryInsert {
  youtube_video_id: string;
  channel_id: string;
  channel_name: string;
  category: string;
  title: string;
  thumbnail_url: string | null;
  video_url: string;
  published_at: string;
  tldr: string;
  key_takeaways: string[];
  notable_facts: string[];
  worth_watching: WorthWatching;
  worth_watching_reason: string;
  transcript_source: ActiveTranscriptSource;
  model_used: string;
}

/**
 * Compact JSON Schema passed to Gemini Interactions API `response_format.schema`.
 * Keeps structure flat and avoids tight minItems/maxItems FSM limits;
 * exact array length bounds are validated by Zod immediately after parsing.
 */
export const VIDEO_SUMMARY_JSON_SCHEMA = {
  type: "object",
  properties: {
    tldr: {
      type: "string",
      description:
        "2-3 concise, information-dense Polish sentences capturing the core thesis and conclusion without meta-commentary.",
    },
    key_takeaways: {
      type: "array",
      description:
        "4-7 concrete, self-contained key theses or conclusions in Polish.",
      items: {
        type: "string",
      },
    },
    notable_facts: {
      type: "array",
      description:
        "Hard numbers, statistics, dates, names, institutions, reports, tools, or sources explicitly mentioned in the video (empty array if none).",
      items: {
        type: "string",
      },
    },
    worth_watching: {
      type: "string",
      enum: [...WORTH_WATCHING_VALUES],
      description:
        "Honest recommendation: summary_enough, worth_watching, or must_watch.",
    },
    worth_watching_reason: {
      type: "string",
      description:
        "Exactly 1 concise Polish sentence justifying the worth_watching verdict.",
    },
  },
  required: [
    "tldr",
    "key_takeaways",
    "notable_facts",
    "worth_watching",
    "worth_watching_reason",
  ],
} as const;
