'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ExternalLink, LogIn, LogOut, Phone, Loader2 } from 'lucide-react';
import { updateBookingStatus } from '@/app/admin/actions';

export interface DashboardQuickActionsProps {
  bookingId: string;
  status: string;
  phone: string;
}

export default function DashboardQuickActions({
  bookingId,
  status,
  phone,
}: DashboardQuickActionsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleStatusChange = (nextStatus: 'CONFIRMED' | 'CHECKED_IN' | 'CHECKED_OUT') => {
    setError(null);
    startTransition(async () => {
      try {
        await updateBookingStatus(bookingId, nextStatus);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Cập nhật thất bại');
      }
    });
  };

  const cleanPhone = phone.replace(/\s+/g, '');
  const zaloDigits = phone.replace(/\D/g, '');

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center justify-end gap-1.5">
        {status === 'PENDING' && (
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleStatusChange('CONFIRMED')}
            className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white shadow-xs hover:bg-amber-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            <span>Xác nhận</span>
          </button>
        )}

        {status === 'CONFIRMED' && (
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleStatusChange('CHECKED_IN')}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogIn className="h-3.5 w-3.5" />
            )}
            <span>Check-in</span>
          </button>
        )}

        {status === 'CHECKED_IN' && (
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleStatusChange('CHECKED_OUT')}
            title="Check-out và chuyển phòng sang Buồng phòng cần dọn"
            className="inline-flex items-center gap-1 rounded-md bg-[#2C261F] px-2.5 py-1 text-xs font-medium text-white shadow-xs hover:bg-[#cba858] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            <span>Check-out</span>
          </button>
        )}

        {cleanPhone && (
          <a
            href={`tel:${cleanPhone}`}
            aria-label={`Gọi ${phone}`}
            title={`Gọi ${phone}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-600 hover:border-[#cba858] hover:bg-[#FDFBF7] hover:text-[#2C261F] transition-colors"
          >
            <Phone className="h-3.5 w-3.5" />
          </a>
        )}

        {zaloDigits && (
          <a
            href={`https://zalo.me/${zaloDigits}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Nhắn Zalo ${phone}`}
            title={`Nhắn Zalo ${phone}`}
            className="inline-flex h-7 items-center justify-center rounded-md border border-sky-200 bg-sky-50/70 px-1.5 text-[11px] font-semibold text-sky-700 hover:border-sky-300 hover:bg-sky-100 transition-colors"
          >
            Zalo
          </a>
        )}

        <Link
          href={`/admin/bookings?q=${encodeURIComponent(bookingId)}`}
          aria-label="Xem chi tiết đặt phòng"
          title="Xem chi tiết đặt phòng"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-500 hover:border-[#cba858] hover:bg-[#FDFBF7] hover:text-[#2C261F] transition-colors"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>

      {error && (
        <span className="text-[11px] font-medium text-rose-600">{error}</span>
      )}
    </div>
  );
}
