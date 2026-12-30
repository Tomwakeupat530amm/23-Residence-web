export default function AdminDashboardLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Đang tải dữ liệu..."
      className="space-y-6 animate-pulse"
    >
      <span className="sr-only">Đang tải dữ liệu...</span>

      {/* Header bar skeleton */}
      <div
        aria-hidden="true"
        className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="space-y-2">
          <div className="h-3 w-36 rounded-full bg-[#cba858]/25" />
          <div className="h-7 w-56 rounded-lg bg-stone-200/90" />
        </div>
        <div className="h-8 w-48 rounded-full border border-stone-200/80 bg-white px-3.5 py-2 shadow-2xs">
          <div className="h-3.5 w-full rounded-full bg-stone-200/75" />
        </div>
      </div>

      {/* 3 KPI card skeletons */}
      <div
        aria-hidden="true"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className={`rounded-xl border border-stone-200/80 bg-white p-5 shadow-2xs ${
              index === 2 ? 'sm:col-span-2 xl:col-span-1' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="h-3 w-32 rounded-full bg-stone-200/80" />
              <div className="h-9 w-9 rounded-lg border border-stone-200/60 bg-[#FDFBF7]" />
            </div>
            <div className="mt-4 h-8 w-36 rounded-lg bg-stone-200/90" />
            <div className="mt-2.5 h-3 w-44 rounded-full bg-stone-200/60" />
          </div>
        ))}
      </div>

      {/* Content panel skeleton */}
      <div
        aria-hidden="true"
        className="overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-2xs"
      >
        {/* Panel header */}
        <div className="flex items-center justify-between gap-4 border-b border-stone-200/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="h-4 w-40 rounded-md bg-stone-200/90" />
            <div className="h-5 w-10 rounded-full bg-[#FDFBF7] ring-1 ring-stone-200/80" />
          </div>
          <div className="h-3.5 w-20 rounded-full bg-stone-200/75" />
        </div>

        {/* Column header strip */}
        <div className="grid grid-cols-4 gap-4 border-b border-stone-200/70 bg-[#FDFBF7] px-5 py-3">
          <div className="h-2.5 w-24 rounded-full bg-stone-200/80" />
          <div className="h-2.5 w-20 rounded-full bg-stone-200/70" />
          <div className="h-2.5 w-16 rounded-full bg-stone-200/70" />
          <div className="ml-auto h-2.5 w-14 rounded-full bg-stone-200/70" />
        </div>

        {/* Content rows */}
        <div className="divide-y divide-stone-100">
          {[
            ['w-36', 'w-28', 'w-20', 'w-16'],
            ['w-44', 'w-24', 'w-16', 'w-20'],
            ['w-32', 'w-32', 'w-24', 'w-16'],
            ['w-40', 'w-28', 'w-20', 'w-14'],
            ['w-36', 'w-24', 'w-16', 'w-20'],
          ].map(([c1, c2, c3, c4], rowIdx) => (
            <div
              key={rowIdx}
              className="grid grid-cols-4 items-center gap-4 px-5 py-4"
            >
              <div className="space-y-2">
                <div className={`h-3.5 ${c1} max-w-full rounded-md bg-stone-200/85`} />
                <div className="h-2.5 w-24 max-w-full rounded-full bg-stone-200/55" />
              </div>
              <div className={`h-3.5 ${c2} max-w-full rounded-md bg-stone-200/75`} />
              <div className={`h-5 ${c3} max-w-full rounded-full bg-[#FDFBF7] ring-1 ring-stone-200/70`} />
              <div className={`ml-auto h-7 ${c4} max-w-full rounded-lg bg-stone-200/70`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
