'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, LayoutDashboard, RefreshCw } from 'lucide-react';

export default function AdminDashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(
      '[AdminDashboardError]',
      error.digest
        ? `digest=${error.digest}`
        : 'Unexpected error while rendering admin dashboard page.'
    );
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div
        role="alert"
        className="w-full max-w-md rounded-2xl border border-stone-200/80 bg-white p-8 text-center shadow-xs"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#FDFBF7] text-[#9a7b2e] ring-1 ring-[#cba858]/35">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>

        <h1 className="mt-5 font-heading text-xl font-semibold text-[#171310]">
          Không thể tải trang này
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          Dữ liệu của bạn vẫn an toàn. Vui lòng thử tải lại trang.
        </p>

        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#171310] px-5 py-2.5 text-sm font-medium text-[#e3c882] ring-1 ring-[#cba858]/40 shadow-xs transition-colors hover:bg-[#cba858] hover:text-[#171310] sm:w-auto"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Thử lại</span>
          </button>

          <Link
            href="/admin"
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-stone-200 bg-[#FDFBF7] px-5 py-2.5 text-sm font-medium text-[#2C261F] transition-colors hover:border-[#cba858]/60 hover:bg-white sm:w-auto"
          >
            <LayoutDashboard
              className="h-4 w-4 text-stone-500"
              aria-hidden="true"
            />
            <span>Về Tổng quan</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
