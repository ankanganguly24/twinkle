import { Skeleton } from "@/components/ui/skeleton";

export function StudioSkeleton({ setup = false }: { setup?: boolean }) {
  return (
    <div className="min-h-svh bg-background" role="status" aria-label="Loading Twinkle">
      <span className="sr-only">Loading Twinkle…</span>
      <div aria-hidden="true">
        <header className="flex h-16 items-center justify-between border-b px-4 md:px-6">
          <Skeleton className="h-7 w-32" />
          <div className="flex gap-3">
            <Skeleton className="size-9" />
            <Skeleton className="size-9" />
          </div>
        </header>
        {setup ? (
          <div className="mx-auto grid w-[90%] max-w-xl gap-5 py-14">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-1 w-full" />
            <Skeleton className="h-12 w-3/4" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-12 w-32" />
          </div>
        ) : (
          <div className="grid min-h-[calc(100svh-4rem)] max-w-[1600px] md:grid-cols-[224px_minmax(0,1fr)] xl:grid-cols-[236px_minmax(0,1fr)]">
            <aside className="hidden border-r p-4 md:block">
              {[2, 2, 2].map((count, group) => (
                <div key={group} className="mb-6 grid gap-2">
                  <Skeleton className="mb-1 h-3 w-20" />
                  {Array.from({ length: count }, (_, index) => (
                    <Skeleton key={index} className="h-10 w-full" />
                  ))}
                </div>
              ))}
            </aside>
            <main className="min-w-0 px-4 py-6 sm:px-6 md:px-8 md:py-8">
              <div className="mb-6 grid gap-2">
                <Skeleton className="h-3 w-36" />
                <Skeleton className="h-5 w-16" />
              </div>
              <div className="mx-auto max-w-6xl">
                <Skeleton className="mb-2 h-3 w-24" />
                <Skeleton className="mb-6 h-11 w-56 max-w-full" />
                <div className="mb-5 grid grid-cols-3 gap-2">
                  {[0, 1, 2].map(index => <Skeleton key={index} className="h-14 w-full" />)}
                </div>
                <div className="mb-6 grid gap-3 border bg-card p-5 md:p-6">
                  <Skeleton className="h-6 w-56 max-w-full" />
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <Skeleton className="h-11 flex-1" />
                    <Skeleton className="h-11 w-36 max-w-full" />
                  </div>
                  <Skeleton className="h-5 w-64 max-w-full" />
                </div>
                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(250px,0.8fr)]">
                  <div className="border bg-card">
                    <div className="grid gap-3 border-b bg-secondary p-6">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-8 w-3/4" />
                    </div>
                    <div className="grid gap-4 p-6">
                      <Skeleton className="h-5 w-24" />
                      <Skeleton className="h-24 w-full" />
                      <Skeleton className="h-5 w-32" />
                      <Skeleton className="h-16 w-full" />
                    </div>
                  </div>
                  <div className="grid gap-3 border bg-card p-5">
                    <Skeleton className="h-6 w-24" />
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-7 w-full" />
                  </div>
                </div>
              </div>
            </main>
          </div>
        )}
      </div>
    </div>
  );
}
