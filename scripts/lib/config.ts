import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";
import { ChannelsFileSchema, type ChannelConfig } from "./types";

export const DEFAULT_VIDEO_LIMIT = 20;
export const DEFAULT_LOOKBACK_HOURS = 48;

const EnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .trim()
    .url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL"),
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .trim()
    .min(1, "SUPABASE_SERVICE_ROLE_KEY is required"),
  GEMINI_API_KEY: z.string().trim().min(1, "GEMINI_API_KEY is required"),
});

export type PipelineEnv = z.infer<typeof EnvSchema>;

export interface CliOptions {
  limit: number;
  hours: number;
}

export function getProjectRoot(): string {
  return process.cwd();
}

export function loadEnv(): PipelineEnv {
  const root = getProjectRoot();
  const envLocalPath = path.resolve(root, ".env.local");
  const envPath = path.resolve(root, ".env");

  if (fs.existsSync(envLocalPath)) {
    dotenv.config({ path: envLocalPath, override: false, quiet: true });
  }
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false, quiet: true });
  }

  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Missing or invalid environment variables:\n${details}`);
  }

  return parsed.data;
}

export function loadActiveChannels(): ChannelConfig[] {
  const channelsPath = path.resolve(getProjectRoot(), "config/channels.json");
  const raw = fs.readFileSync(channelsPath, "utf-8");

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `Failed to parse config/channels.json as JSON: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }

  const parsed = ChannelsFileSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Validation failed for config/channels.json:\n${details}`);
  }

  return parsed.data.channels.filter((channel) => channel.active);
}

export function loadSummaryRules(): string {
  const rulesPath = path.resolve(getProjectRoot(), "config/summary-rules.md");
  const rules = fs.readFileSync(rulesPath, "utf-8").trim();
  if (!rules) {
    throw new Error("config/summary-rules.md is empty");
  }
  return rules;
}

export function parseCliArgs(argv: readonly string[]): CliOptions {
  let limit = DEFAULT_VIDEO_LIMIT;
  let hours = DEFAULT_LOOKBACK_HOURS;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg.startsWith("--limit=")) {
      const value = Number.parseInt(arg.slice("--limit=".length), 10);
      if (!Number.isInteger(value) || value <= 0) {
        throw new Error(`Nieprawidłowa wartość dla --limit: "${arg}" (wymagana dodatnia liczba całkowita).`);
      }
      limit = value;
      continue;
    }

    if (arg === "--limit" && argv[i + 1] !== undefined) {
      const raw = argv[i + 1];
      const value = Number.parseInt(raw, 10);
      if (!Number.isInteger(value) || value <= 0) {
        throw new Error(`Nieprawidłowa wartość dla --limit: "${raw}" (wymagana dodatnia liczba całkowita).`);
      }
      limit = value;
      i += 1;
      continue;
    }

    if (arg.startsWith("--hours=")) {
      const value = Number.parseFloat(arg.slice("--hours=".length));
      if (!Number.isFinite(value) || value <= 0) {
        throw new Error(`Nieprawidłowa wartość dla --hours: "${arg}" (wymagana dodatnia liczba).`);
      }
      hours = value;
      continue;
    }

    if (arg === "--hours" && argv[i + 1] !== undefined) {
      const raw = argv[i + 1];
      const value = Number.parseFloat(raw);
      if (!Number.isFinite(value) || value <= 0) {
        throw new Error(`Nieprawidłowa wartość dla --hours: "${raw}" (wymagana dodatnia liczba).`);
      }
      hours = value;
      i += 1;
      continue;
    }
  }

  return { limit, hours };
}

export function getCutoffDate(
  windowHours: number = DEFAULT_LOOKBACK_HOURS,
  now: Date = new Date()
): Date {
  return new Date(now.getTime() - windowHours * 60 * 60 * 1000);
}
