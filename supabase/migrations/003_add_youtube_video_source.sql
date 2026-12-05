-- ============================================================================
-- 003_add_youtube_video_source.sql
-- Allow 'youtube_video' in video_summaries.transcript_source for direct
-- Gemini YouTube URL multimodal analysis when text captions are unavailable.
-- ============================================================================

ALTER TABLE public.video_summaries
  DROP CONSTRAINT IF EXISTS video_summaries_transcript_source_check;

ALTER TABLE public.video_summaries
  ADD CONSTRAINT video_summaries_transcript_source_check
  CHECK (transcript_source IN ('transcript', 'youtube_video', 'description_fallback'));

COMMENT ON COLUMN public.video_summaries.transcript_source IS
  'Źródło treści wejściowej: transcript (napisy tekstowe), youtube_video (bezpośrednia analiza wideo YouTube w Gemini) lub legacy description_fallback.';
