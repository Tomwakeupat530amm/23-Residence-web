'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, X } from 'lucide-react';
import { createRoom } from '../../actions';

type PropertyOption = {
  id: string;
  name: string;
};

export default function AddRoomModal({
  properties,
}: {
  properties: PropertyOption[];
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isLoading]);

  function handleOpen() {
    setError(null);
    setIsOpen(true);
  }

  function handleClose() {
    if (isLoading) return;
    setIsOpen(false);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    try {
      await createRoom(formData);
      setIsOpen(false);
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Đã có lỗi xảy ra');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="rounded-lg bg-[#171310] px-4 py-2 text-sm font-semibold text-[#cba858] shadow-xs transition-colors hover:bg-[#cba858] hover:text-[#171310] cursor-pointer"
      >
        + Thêm phòng
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171310]/65 p-4 backdrop-blur-xs text-left"
          role="dialog"
          aria-modal="true"
          aria-label="Thêm phòng mới"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#cba858]/40 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#cba858]/30 bg-[#171310] px-6 py-4">
              <h2 className="font-heading text-xl font-bold text-[#cba858]">
                Thêm phòng mới
              </h2>
              <button
                type="button"
                onClick={handleClose}
                disabled={isLoading}
                aria-label="Đóng"
                className="rounded-lg p-1 text-stone-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              <form
                id="add-room-form"
                onSubmit={handleSubmit}
                className="space-y-4"
              >
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span className="flex-1">{error}</span>
                    <button
                      type="button"
                      onClick={() => setError(null)}
                      aria-label="Đóng lỗi"
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="propertyId"
                    className="mb-1 block text-sm font-medium text-[#171310]"
                  >
                    Cơ sở <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="propertyId"
                    name="propertyId"
                    required
                    className="w-full rounded-lg border border-[#e8dfd0] bg-white px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                  >
                    <option value="">-- Chọn cơ sở --</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="name"
                    className="mb-1 block text-sm font-medium text-[#171310]"
                  >
                    Tên phòng <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    required
                    className="w-full rounded-lg border border-[#e8dfd0] bg-white px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    placeholder="VD: Phòng 101"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="roomType"
                      className="mb-1 block text-sm font-medium text-[#171310]"
                    >
                      Loại phòng <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="roomType"
                      name="roomType"
                      required
                      className="w-full rounded-lg border border-[#e8dfd0] bg-white px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    >
                      <option value="STANDARD">Tiêu chuẩn</option>
                      <option value="DELUXE">Deluxe</option>
                      <option value="SUITE">Suite</option>
                      <option value="STUDIO">Studio</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="capacity"
                      className="mb-1 block text-sm font-medium text-[#171310]"
                    >
                      Sức chứa (người) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      id="capacity"
                      name="capacity"
                      required
                      min="1"
                      className="w-full rounded-lg border border-[#e8dfd0] bg-white px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                      placeholder="VD: 2"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="price"
                    className="mb-1 block text-sm font-medium text-[#171310]"
                  >
                    Giá phòng (VNĐ/đêm) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    id="price"
                    name="price"
                    required
                    min="0"
                    step="1000"
                    className="w-full rounded-lg border border-[#e8dfd0] bg-white px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    placeholder="VD: 500000"
                  />
                </div>

                {/* Package & Weekend Pricing */}
                <div className="space-y-3 border-t border-[#e8dfd0] pt-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#171310]">
                      Giá theo gói &amp; Cuối tuần
                    </h3>
                    <p className="mt-0.5 text-xs text-stone-500">
                      Để trống để hệ thống tự tính theo tỷ lệ mặc định từ giá
                      đêm.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="price2h"
                        className="mb-1 block text-xs font-medium text-[#171310]"
                      >
                        Gói 2 giờ (VNĐ)
                      </label>
                      <input
                        type="number"
                        id="price2h"
                        name="price2h"
                        min="0"
                        step="1000"
                        className="w-full rounded-lg border border-[#e8dfd0] px-3 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                        placeholder="Mặc định 40% giá đêm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="price4h"
                        className="mb-1 block text-xs font-medium text-[#171310]"
                      >
                        Gói 4 giờ (VNĐ)
                      </label>
                      <input
                        type="number"
                        id="price4h"
                        name="price4h"
                        min="0"
                        step="1000"
                        className="w-full rounded-lg border border-[#e8dfd0] px-3 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                        placeholder="Mặc định 60% giá đêm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="priceDaytime"
                        className="mb-1 block text-xs font-medium text-[#171310]"
                      >
                        Trong ngày (VNĐ)
                      </label>
                      <input
                        type="number"
                        id="priceDaytime"
                        name="priceDaytime"
                        min="0"
                        step="1000"
                        className="w-full rounded-lg border border-[#e8dfd0] px-3 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                        placeholder="Mặc định 70% giá đêm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="priceOvernight"
                        className="mb-1 block text-xs font-medium text-[#171310]"
                      >
                        Qua đêm (VNĐ)
                      </label>
                      <input
                        type="number"
                        id="priceOvernight"
                        name="priceOvernight"
                        min="0"
                        step="1000"
                        className="w-full rounded-lg border border-[#e8dfd0] px-3 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                        placeholder="Mặc định 80% giá đêm"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="weekendMultiplier"
                      className="mb-1 block text-xs font-medium text-[#171310]"
                    >
                      Hệ số cuối tuần
                    </label>
                    <input
                      type="number"
                      id="weekendMultiplier"
                      name="weekendMultiplier"
                      min="1"
                      step="0.05"
                      defaultValue="1.0"
                      className="w-full rounded-lg border border-[#e8dfd0] px-3 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    />
                    <p className="mt-1 text-[11px] text-stone-500">
                      vd: 1.2 = +20% cuối tuần T6–CN theo Cài đặt
                    </p>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="description"
                    className="mb-1 block text-sm font-medium text-[#171310]"
                  >
                    Mô tả (không bắt buộc)
                  </label>
                  <textarea
                    id="description"
                    name="description"
                    rows={2}
                    className="w-full resize-none rounded-lg border border-[#e8dfd0] px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    placeholder="Nhập mô tả về phòng..."
                  />
                </div>
              </form>
            </div>

            <div className="flex justify-end gap-3 border-t border-[#e8dfd0] bg-[#FDFBF7] px-6 py-4">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg border border-[#e8dfd0] bg-white px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-100 cursor-pointer"
                disabled={isLoading}
              >
                Hủy
              </button>
              <button
                type="submit"
                form="add-room-form"
                disabled={isLoading}
                className="flex items-center gap-2 rounded-lg bg-[#171310] px-6 py-2 text-sm font-semibold text-[#cba858] transition-colors hover:bg-[#cba858] hover:text-[#171310] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current/25 border-t-current" />
                    Đang lưu...
                  </>
                ) : (
                  'Lưu phòng'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
