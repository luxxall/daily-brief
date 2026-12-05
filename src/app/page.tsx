import { io } from "next/cache";
import { Suspense } from "react";
import { FullPageSkeleton } from "@/components/inbox-skeleton";
import { VideoInbox } from "@/components/video-inbox";
import { fetchVideoSummaries } from "@/lib/supabase";
import type { VideoSummary } from "@/types/video-summary";

async function InboxLoader() {
  await io();

  let initialVideos: VideoSummary[] = [];
  let initialError: string | null = null;

  try {
    initialVideos = await fetchVideoSummaries();
  } catch (err) {
    initialError =
      err instanceof Error
        ? err.message
        : "Nie udało się połączyć z bazą skrótów YouTube.";
  }

  const initialNowIso = new Date().toISOString();

  return (
    <VideoInbox
      initialVideos={initialVideos}
      initialError={initialError}
      initialNowIso={initialNowIso}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<FullPageSkeleton />}>
      <InboxLoader />
    </Suspense>
  );
}
