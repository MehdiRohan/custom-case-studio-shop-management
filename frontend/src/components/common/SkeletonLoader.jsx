export function SkeletonBox({ className = '' }) {
  return (
    <div
      className={`animate-shimmer rounded-xl ${className}`}
      aria-hidden="true"
    />
  );
}

export function CardGridSkeleton({
  count = 6,
  columnsClass = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3',
  cardHeightClass = 'h-32',
}) {
  return (
    <div className={columnsClass}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={`card-skeleton-${idx}`}
          className={`rounded-3xl border border-slate-200 bg-white p-5 shadow-sm ${cardHeightClass}`}
        >
          <div className="flex h-full items-center gap-4">
            <SkeletonBox className="h-14 w-14 shrink-0 rounded-2xl" />
            <div className="flex-1 space-y-2.5">
              <SkeletonBox className="h-3 w-20" />
              <SkeletonBox className="h-5 w-3/4" />
              <SkeletonBox className="h-3 w-1/2" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function DesignGallerySkeleton({ count = 8 }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={`design-skeleton-${idx}`}
          className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
        >
          <SkeletonBox className="aspect-[3/4] w-full rounded-none" />
          <div className="space-y-2 p-3.5">
            <SkeletonBox className="h-4 w-4/5" />
            <div className="flex items-center justify-between">
              <SkeletonBox className="h-3 w-1/3" />
              <SkeletonBox className="h-3 w-12" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function DetailStudioSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="grid items-start gap-8 lg:grid-cols-12">
        <div className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white p-8 lg:col-span-6">
          <SkeletonBox className="h-[520px] w-[256px] rounded-[34px]" />
        </div>
        <div className="space-y-5 lg:col-span-6">
          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6">
            <SkeletonBox className="h-3 w-28" />
            <SkeletonBox className="h-7 w-2/3" />
          </div>
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <SkeletonBox className="h-4 w-32" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <SkeletonBox className="h-14 w-full rounded-2xl" />
              <SkeletonBox className="h-14 w-full rounded-2xl" />
              <SkeletonBox className="h-14 w-full rounded-2xl" />
              <SkeletonBox className="h-14 w-full rounded-2xl" />
            </div>
          </div>
          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6">
            <SkeletonBox className="h-4 w-36" />
            <SkeletonBox className="h-14 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5, columns = 5 }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <tr key={`table-skeleton-${rowIdx}`}>
          {Array.from({ length: columns }).map((__, colIdx) => (
            <td key={`cell-${rowIdx}-${colIdx}`} className="px-4 py-3.5">
              <SkeletonBox className="h-4 w-full max-w-[160px] rounded-md" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function LiveQueueSkeleton({ count = 3 }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={`queue-skeleton-${idx}`}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <SkeletonBox className="h-5 w-36" />
            <SkeletonBox className="h-6 w-20 rounded-full" />
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5">
            <SkeletonBox className="h-14 w-11 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2">
              <SkeletonBox className="h-4 w-3/4" />
              <SkeletonBox className="h-3 w-1/2" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <SkeletonBox className="h-5 w-16" />
            <SkeletonBox className="h-8 w-28 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}
