export function InboxContentSkeleton() {
  return (
    <div
      className="space-y-4 motion-safe:animate-pulse"
      role="status"
      aria-label="Ładowanie skrótów filmów"
    >
      {/* Category pills skeleton */}
      <div className="flex gap-2 overflow-hidden py-1">
        <div className="h-9 w-28 shrink-0 rounded-full border border-line bg-card" />
        <div className="h-9 w-36 shrink-0 rounded-full border border-line bg-card" />
        <div className="h-9 w-32 shrink-0 rounded-full border border-line bg-card" />
        <div className="h-9 w-28 shrink-0 rounded-full border border-line bg-card" />
      </div>

      {/* Channel select skeleton */}
      <div className="h-10 w-full rounded-[13px] border border-line bg-card sm:max-w-[300px]" />

      {/* Video summary cards skeleton */}
      <div className="space-y-3">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className="rounded-[20px] border border-line bg-card"
          >
            <div className="p-4 sm:p-5.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  <div className="h-5 w-28 rounded-full bg-subtle" />
                  <div className="h-5 w-24 rounded-full bg-subtle/80" />
                </div>
                <div className="h-7 w-7 rounded-full bg-subtle" />
              </div>

              <div className="mt-3 flex items-start gap-3 sm:gap-3.5">
                <div className="aspect-video w-[104px] shrink-0 rounded-[12px] bg-subtle sm:w-[132px]" />
                <div className="flex-1 space-y-2 pt-0.5">
                  <div className="h-3 w-36 rounded-full bg-subtle/80" />
                  <div className="h-4.5 w-11/12 rounded-full bg-subtle" />
                  <div className="h-4.5 w-3/4 rounded-full bg-subtle" />
                </div>
              </div>

              <div className="mt-3 space-y-1.5">
                <div className="h-3.5 w-full rounded-full bg-subtle/80" />
                <div className="h-3.5 w-11/12 rounded-full bg-subtle/80" />
                <div className="h-3.5 w-2/3 rounded-full bg-subtle/70" />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-b-[20px] border-t border-line bg-page/40 px-4 py-2.5">
              <div className="h-5 w-36 rounded-full bg-subtle/80" />
              <div className="h-5 w-20 rounded-full bg-subtle/80" />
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
        <div className="mx-auto max-w-[700px] px-4 pb-3 pt-3 sm:px-6 sm:pb-3.5 sm:pt-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-[11px] bg-subtle motion-safe:animate-pulse" />
              <div className="space-y-1.5 motion-safe:animate-pulse">
                <div className="h-4.5 w-24 rounded-full bg-subtle" />
                <div className="h-3 w-32 rounded-full bg-subtle/80" />
              </div>
            </div>
            <div className="flex items-center gap-2 motion-safe:animate-pulse">
              <div className="h-10 w-10 rounded-full bg-subtle" />
              <div className="h-10 w-10 rounded-full bg-subtle" />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1 rounded-[14px] bg-subtle/70 p-1 motion-safe:animate-pulse">
            <div className="h-9 rounded-[10px] bg-card" />
            <div className="h-9 rounded-[10px] bg-transparent" />
            <div className="h-9 rounded-[10px] bg-transparent" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[700px] flex-1 px-4 pb-12 pt-5 sm:px-6">
        <InboxContentSkeleton />
      </main>
    </div>
  );
}
