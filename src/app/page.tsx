import { Suspense } from "react";
import { DigestReader } from "@/components/digest-reader";
import { FullPageSkeleton } from "@/components/digest-skeleton";
import { getTodayWarsawDate, isValidIsoDate } from "@/lib/date-utils";
import { fetchDigestByDate, fetchRecentDigestDates } from "@/lib/supabase";
import type { DigestDateEntry, DigestWithItems } from "@/types/digest";

interface DigestLoaderProps {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}

async function DigestLoader({ searchParamsPromise }: DigestLoaderProps) {
  const searchParams = await searchParamsPromise;
  const todayDate = getTodayWarsawDate();

  const rawDateParam = searchParams.date;
  const dateParam = Array.isArray(rawDateParam)
    ? rawDateParam[0]
    : rawDateParam;

  const initialDate =
    dateParam && isValidIsoDate(dateParam) ? dateParam : todayDate;

  let availableDates: DigestDateEntry[] = [];
  let initialData: DigestWithItems | null = null;
  let initialError: string | null = null;

  try {
    const [recentDates, digest] = await Promise.all([
      fetchRecentDigestDates(7),
      fetchDigestByDate(initialDate),
    ]);
    availableDates = recentDates;
    initialData = digest;
  } catch (err) {
    initialError =
      err instanceof Error
        ? err.message
        : "Nie udało się połączyć z bazą wiadomości.";
  }

  return (
    <DigestReader
      initialDate={initialDate}
      todayDate={todayDate}
      initialAvailableDates={availableDates}
      initialData={initialData}
      initialError={initialError}
    />
  );
}

export default function HomePage(props: PageProps<"/">) {
  return (
    <Suspense fallback={<FullPageSkeleton />}>
      <DigestLoader searchParamsPromise={props.searchParams} />
    </Suspense>
  );
}
