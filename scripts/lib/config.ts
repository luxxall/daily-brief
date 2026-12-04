import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";
import { SourcesFileSchema, type SourceConfig } from "./types";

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

export function loadActiveSources(): SourceConfig[] {
  const sourcesPath = path.resolve(getProjectRoot(), "config/sources.json");
  const raw = fs.readFileSync(sourcesPath, "utf-8");

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `Failed to parse config/sources.json as JSON: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const parsed = SourcesFileSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Validation failed for config/sources.json:\n${details}`);
  }

  return parsed.data.sources.filter((source) => source.active);
}

export function loadEditorialRules(): string {
  const rulesPath = path.resolve(getProjectRoot(), "config/editorial-rules.md");
  const rules = fs.readFileSync(rulesPath, "utf-8").trim();
  if (!rules) {
    throw new Error("config/editorial-rules.md is empty");
  }
  return rules;
}

export function getWarsawDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

export function getCutoffDate(windowHours: number = 28, now: Date = new Date()): Date {
  return new Date(now.getTime() - windowHours * 60 * 60 * 1000);
}
