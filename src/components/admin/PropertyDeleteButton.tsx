'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, X, Loader2, AlertTriangle, AlertCircle } from 'lucide-react';
import { deleteProperty } from '@/app/admin/deep.actions';

export interface PropertyDeleteButtonProps {
  propertyId: string;
  propertyName: string;
  roomCount: number;
  bookingCount: number;
}

export default function PropertyDeleteButton({
  propertyId,
  propertyName,
  roomCount,
  bookingCount,
}: PropertyDeleteButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isDeleting]);

  const handleOpen = () => {
    setError(null);
    setIsOpen(true);
  };

  const handleDelete = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    setError(null);

    try {
      const res = await deleteProperty(propertyId);
      if (!res?.success) {
        setError(
          res?.error ||
            'Không thể xóa cơ sở này. Vui lòng xóa hoặc chuyển các phòng và đơn đặt liên quan trước.'
        );
      } else {
        setIsOpen(false);
        router.refresh();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Đã xảy ra lỗi khi xóa cơ sở. Vui lòng thử lại.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="inline-flex items-center gap-1 rounded-lg border border-rose-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
        title={`Xóa cơ sở ${propertyName}`}
      >
        <Trash2 className="h-3.5 w-3.5" />
        <span>Xóa</span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171310]/65 p-4 backdrop-blur-xs text-left"
          role="dialog"
          aria-modal="true"
          aria-label={`Xác nhận xóa cơ sở ${propertyName}`}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeleting) {
              setIsOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#cba858]/35 bg-[#FDFBF7] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#cba858]/25 bg-[#171310] px-5 py-4">
              <div className="flex items-center gap-2 text-rose-400">
                <AlertTriangle className="h-4 w-4" />
                <h3 className="font-heading text-base font-semibold tracking-wide text-white">
                  Xác nhận xóa cơ sở
                </h3>
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setIsOpen(false)}
                aria-label="Đóng"
                className="rounded-lg p-1 text-stone-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5">
              <p className="text-sm text-[#171310]">
                Bạn có chắc chắn muốn xóa cơ sở{' '}
                <span className="font-semibold">{propertyName}</span>? Thao tác
                này không thể hoàn tác.
              </p>

              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-stone-200 bg-white p-3 text-xs">
                <div>
                  <span className="block text-stone-500">Số phòng</span>
                  <span className="mt-0.5 block text-sm font-semibold text-[#171310] tabular-nums">
                    {roomCount} phòng
                  </span>
                </div>
                <div>
                  <span className="block text-stone-500">Đơn đặt phòng</span>
                  <span className="mt-0.5 block text-sm font-semibold text-[#171310] tabular-nums">
                    {bookingCount} đơn
                  </span>
                </div>
              </div>

              {(roomCount > 0 || bookingCount > 0) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  Cơ sở này hiện vẫn còn dữ liệu phòng hoặc lịch sử đặt phòng.
                  Hệ thống sẽ chặn xóa an toàn nếu vẫn còn ràng buộc dữ liệu.
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-stone-200 bg-white px-5 py-3.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setIsOpen(false)}
                className="rounded-lg border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    <span>Xóa cơ sở</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
