-- ============================================================================
-- 002_pivot_to_video_summaries.sql
-- Pivot schema from legacy digest tables to per-video YouTube summaries
-- ============================================================================

-- 1. Remove legacy tables
DROP TABLE IF EXISTS public.digest_items CASCADE;
DROP TABLE IF EXISTS public.digests CASCADE;

-- 2. Create public.video_summaries table
CREATE TABLE IF NOT EXISTS public.video_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  youtube_video_id text UNIQUE NOT NULL,
  channel_id text NOT NULL,
  channel_name text NOT NULL,
  category text NOT NULL,
  title text NOT NULL,
  thumbnail_url text,
  video_url text NOT NULL,
  published_at timestamptz NOT NULL,
  tldr text NOT NULL,
  key_takeaways jsonb NOT NULL CHECK (jsonb_typeof(key_takeaways) = 'array'),
  notable_facts jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(notable_facts) = 'array'),
  worth_watching text NOT NULL CHECK (worth_watching IN ('summary_enough', 'worth_watching', 'must_watch')),
  worth_watching_reason text NOT NULL,
  transcript_source text NOT NULL CHECK (transcript_source IN ('transcript', 'description_fallback')),
  model_used text,
  is_read boolean NOT NULL DEFAULT false,
  is_saved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.video_summaries IS 'Głębokie skróty pojedynczych filmów YouTube generowane przez Gemini (1 film = 1 rekord).';
COMMENT ON COLUMN public.video_summaries.tldr IS 'Zwięzłe sedno filmu (2-3 zdania).';
COMMENT ON COLUMN public.video_summaries.key_takeaways IS 'Tablica JSON 4-7 konkretnych głównych tez/wniosków.';
COMMENT ON COLUMN public.video_summaries.notable_facts IS 'Tablica JSON twardych liczb, faktów, nazwisk, źródeł lub narzędzi wspomnianych w filmie.';
COMMENT ON COLUMN public.video_summaries.worth_watching IS 'Ocena czy warto obejrzeć oryginał: summary_enough, worth_watching, must_watch.';
COMMENT ON COLUMN public.video_summaries.worth_watching_reason IS 'Jedno zdanie uzasadnienia oceny worth_watching.';
COMMENT ON COLUMN public.video_summaries.transcript_source IS 'Źródło treści wejściowej: transcript lub description_fallback.';

-- 3. Indexes for inbox & chronological views
CREATE INDEX IF NOT EXISTS idx_video_summaries_published_at_desc
  ON public.video_summaries (published_at DESC);

CREATE INDEX IF NOT EXISTS idx_video_summaries_is_read_published_at_desc
  ON public.video_summaries (is_read, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_video_summaries_is_saved_published_at_desc
  ON public.video_summaries (is_saved, published_at DESC);

-- 4. Row Level Security (RLS) & strict column-level UPDATE grants
ALTER TABLE public.video_summaries ENABLE ROW LEVEL SECURITY;

-- Revoke all table-level privileges from client roles and grant only SELECT + column-level UPDATE(is_read, is_saved)
REVOKE ALL ON public.video_summaries FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.video_summaries TO anon, authenticated;
GRANT UPDATE (is_read, is_saved) ON public.video_summaries TO anon, authenticated;
GRANT ALL ON public.video_summaries TO service_role;

-- Public read access for anon & authenticated
CREATE POLICY "Public read access for video_summaries"
  ON public.video_summaries
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Column-restricted update policy for frontend inbox actions (is_read, is_saved only via GRANT)
CREATE POLICY "Client update read and saved flags on video_summaries"
  ON public.video_summaries
  FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- Full CRUD policies for service_role (backend pipeline / GitHub Actions)
CREATE POLICY "Service role select video_summaries"
  ON public.video_summaries
  FOR SELECT
  TO service_role
  USING (true);

CREATE POLICY "Service role insert video_summaries"
  ON public.video_summaries
  FOR INSERT
  TO service_role
  WITH CHECK (true);

CREATE POLICY "Service role update video_summaries"
  ON public.video_summaries
  FOR UPDATE
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service role delete video_summaries"
  ON public.video_summaries
  FOR DELETE
  TO service_role
  USING (true);
