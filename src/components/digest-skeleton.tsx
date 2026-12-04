export function DigestContentSkeleton() {
  return (
    <div
      className="space-y-5 motion-safe:animate-pulse"
      role="status"
      aria-label="Ładowanie prasówki"
    >
      {/* Summary card skeleton */}
      <div className="rounded-[22px] border border-line bg-card p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <div className="h-3 w-20 rounded-full bg-subtle" />
          <div className="h-3 w-28 rounded-full bg-subtle" />
        </div>
        <div className="mt-4 space-y-2.5">
          <div className="h-4 w-full rounded-full bg-subtle" />
          <div className="h-4 w-11/12 rounded-full bg-subtle" />
          <div className="h-4 w-3/4 rounded-full bg-subtle" />
        </div>
        <div className="mt-5 flex gap-4 border-t border-line pt-3.5">
          <div className="h-3 w-28 rounded-full bg-subtle" />
          <div className="h-3 w-24 rounded-full bg-subtle" />
        </div>
      </div>

      {/* Category pills skeleton */}
      <div className="flex gap-2 overflow-hidden py-1">
        <div className="h-9 w-28 shrink-0 rounded-full bg-card border border-line" />
        <div className="h-9 w-24 shrink-0 rounded-full bg-card border border-line" />
        <div className="h-9 w-36 shrink-0 rounded-full bg-card border border-line" />
        <div className="h-9 w-32 shrink-0 rounded-full bg-card border border-line" />
      </div>

      {/* Cards skeleton */}
      <div className="space-y-3">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className="rounded-[20px] border border-line bg-card px-5 py-5 sm:px-6"
          >
            <div className="flex items-center justify-between">
              <div className="h-5 w-28 rounded-full bg-subtle" />
              <div className="h-7 w-7 rounded-full bg-subtle" />
            </div>
            <div className="mt-3 space-y-2">
              <div className="h-5 w-11/12 rounded-full bg-subtle" />
              <div className="h-5 w-2/3 rounded-full bg-subtle" />
            </div>
            <div className="mt-3 space-y-1.5">
              <div className="h-3.5 w-full rounded-full bg-subtle/80" />
              <div className="h-3.5 w-5/6 rounded-full bg-subtle/80" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FullPageSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="sticky top-0 z-20 border-b border-line bg-header backdrop-blur-xl pt-safe">
        <div className="mx-auto max-w-[680px] px-4 py-3.5 sm:px-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-[11px] bg-subtle motion-safe:animate-pulse" />
              <div className="space-y-1.5 motion-safe:animate-pulse">
                <div className="h-4 w-24 rounded-full bg-subtle" />
                <div className="h-3 w-32 rounded-full bg-subtle/80" />
              </div>
            </div>
            <div className="h-10 w-10 rounded-full bg-subtle motion-safe:animate-pulse" />
          </div>
          <div className="mt-3 flex gap-1.5 motion-safe:animate-pulse">
            <div className="h-8 w-24 rounded-full bg-subtle" />
            <div className="h-8 w-24 rounded-full bg-subtle/80" />
            <div className="h-8 w-20 rounded-full bg-subtle/70" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[680px] flex-1 px-4 pb-12 pt-5 sm:px-6">
        <DigestContentSkeleton />
      </main>
    </div>
  );
}
