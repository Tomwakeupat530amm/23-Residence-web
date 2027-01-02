'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Info, X } from 'lucide-react';
import { updateRoom } from '../../actions';

type PropertyOption = {
  id: string;
  name: string;
};

type Room = {
  id: string;
  name: string;
  roomType: string;
  price: number;
  price2h?: number | null;
  price4h?: number | null;
  priceDaytime?: number | null;
  priceOvernight?: number | null;
  weekendMultiplier?: number | null;
  capacity: number;
  description: string;
  status: string;
  images?: string[];
  area?: string | null;
  bedType?: string | null;
  amenities?: unknown;
};

function formatRoomPrice(price: number | null | undefined): string {
  return new Intl.NumberFormat('en-US').format(price || 0);
}

export default function EditRoomModal({
  room,
}: {
  room: Room;
  properties?: PropertyOption[];
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [openTick, setOpenTick] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [priceStr, setPriceStr] = useState(() => formatRoomPrice(room.price));

  // Keep price synced if room prop refreshes from server
  const [prevRoomSignature, setPrevRoomSignature] = useState(
    `${room.id}:${room.price}`
  );
  const currentRoomSignature = `${room.id}:${room.price}`;
  if (currentRoomSignature !== prevRoomSignature) {
    setPrevRoomSignature(currentRoomSignature);
    setPriceStr(formatRoomPrice(room.price));
  }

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
    setPriceStr(formatRoomPrice(room.price));
    setError(null);
    setOpenTick((prev) => prev + 1);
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
      await updateRoom(room.id, formData);
      setIsOpen(false);
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Đã có lỗi xảy ra');
    } finally {
      setIsLoading(false);
    }
  }

  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/[^0-9]/g, '');
    if (val) {
      setPriceStr(new Intl.NumberFormat('en-US').format(parseInt(val, 10)));
    } else {
      setPriceStr('');
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="text-sm font-medium text-[#8c6f2b] hover:text-[#171310] hover:underline cursor-pointer"
      >
        Sửa
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171310]/65 p-4 backdrop-blur-xs text-left"
          role="dialog"
          aria-modal="true"
          aria-label={`Sửa thông tin phòng ${room.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#cba858]/40 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#cba858]/30 bg-[#171310] px-6 py-4">
              <div>
                <h2 className="font-heading text-xl font-bold text-[#cba858]">
                  Sửa thông tin phòng
                </h2>
                <p className="mt-0.5 text-xs text-stone-400">
                  Quản lý ảnh bìa &amp; thư viện ảnh tại nút &ldquo;Ảnh&rdquo;
                  ngoài danh sách phòng.
                </p>
              </div>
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
                key={`${room.id}-${openTick}`}
                id={`edit-room-form-${room.id}`}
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
                    htmlFor={`name-${room.id}`}
                    className="mb-1 block text-sm font-medium text-[#171310]"
                  >
                    Tên phòng <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    id={`name-${room.id}`}
                    name="name"
                    defaultValue={room.name}
                    required
                    className="w-full rounded-lg border border-[#e8dfd0] px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor={`roomType-${room.id}`}
                      className="mb-1 block text-sm font-medium text-[#171310]"
                    >
                      Loại phòng <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id={`roomType-${room.id}`}
                      name="roomType"
                      defaultValue={room.roomType}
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
                      htmlFor={`status-${room.id}`}
                      className="mb-1 block text-sm font-medium text-[#171310]"
                    >
                      Trạng thái <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id={`status-${room.id}`}
                      name="status"
                      defaultValue={room.status}
                      required
                      className="w-full rounded-lg border border-[#e8dfd0] bg-white px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    >
                      <option value="AVAILABLE">Đang trống</option>
                      <option value="OCCUPIED">Đang ở</option>
                      <option value="CLEANING">Đang dọn dẹp</option>
                      <option value="MAINTENANCE">Bảo trì</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor={`price-${room.id}`}
                      className="mb-1 block text-sm font-medium text-[#171310]"
                    >
                      Giá theo đêm (VNĐ) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      id={`price-${room.id}`}
                      name="price"
                      value={priceStr}
                      onChange={handlePriceChange}
                      required
                      className="w-full rounded-lg border border-[#e8dfd0] px-4 py-2 text-sm text-[#171310] tabular-nums outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`capacity-${room.id}`}
                      className="mb-1 block text-sm font-medium text-[#171310]"
                    >
                      Sức chứa (người) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      id={`capacity-${room.id}`}
                      name="capacity"
                      defaultValue={room.capacity}
                      required
                      min="1"
                      className="w-full rounded-lg border border-[#e8dfd0] px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    />
                  </div>
                </div>

                {/* Package & Weekend Pricing */}
                <div className="space-y-3 border-t border-[#e8dfd0] pt-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#171310]">
                      Giá theo gói &amp; Cuối tuần (mặc định)
                    </h3>
                    <p className="mt-1 flex items-start gap-1.5 rounded-lg border border-[#cba858]/35 bg-[#FDFBF7] px-3 py-2 text-xs text-[#6f5821]">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a68536]" />
                      <span>
                        Giá cấu hình riêng trong nút{' '}
                        <strong className="font-semibold text-[#171310]">
                          Bảng giá
                        </strong>{' '}
                        luôn được ưu tiên áp dụng thay cho các ô giá gói cũ bên
                        dưới.
                      </span>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor={`price2h-${room.id}`}
                        className="mb-1 block text-xs font-medium text-[#171310]"
                      >
                        Gói 2 giờ (VNĐ)
                      </label>
                      <input
                        type="number"
                        id={`price2h-${room.id}`}
                        name="price2h"
                        min="0"
                        step="1000"
                        defaultValue={room.price2h ?? ''}
                        placeholder="Mặc định 40% giá đêm"
                        className="w-full rounded-lg border border-[#e8dfd0] px-3 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`price4h-${room.id}`}
                        className="mb-1 block text-xs font-medium text-[#171310]"
                      >
                        Gói 4 giờ (VNĐ)
                      </label>
                      <input
                        type="number"
                        id={`price4h-${room.id}`}
                        name="price4h"
                        min="0"
                        step="1000"
                        defaultValue={room.price4h ?? ''}
                        placeholder="Mặc định 60% giá đêm"
                        className="w-full rounded-lg border border-[#e8dfd0] px-3 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`priceDaytime-${room.id}`}
                        className="mb-1 block text-xs font-medium text-[#171310]"
                      >
                        Trong ngày (VNĐ)
                      </label>
                      <input
                        type="number"
                        id={`priceDaytime-${room.id}`}
                        name="priceDaytime"
                        min="0"
                        step="1000"
                        defaultValue={room.priceDaytime ?? ''}
                        placeholder="Mặc định 70% giá đêm"
                        className="w-full rounded-lg border border-[#e8dfd0] px-3 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`priceOvernight-${room.id}`}
                        className="mb-1 block text-xs font-medium text-[#171310]"
                      >
                        Qua đêm (VNĐ)
                      </label>
                      <input
                        type="number"
                        id={`priceOvernight-${room.id}`}
                        name="priceOvernight"
                        min="0"
                        step="1000"
                        defaultValue={room.priceOvernight ?? ''}
                        placeholder="Mặc định 80% giá đêm"
                        className="w-full rounded-lg border border-[#e8dfd0] px-3 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`weekendMultiplier-${room.id}`}
                      className="mb-1 block text-xs font-medium text-[#171310]"
                    >
                      Hệ số cuối tuần
                    </label>
                    <input
                      type="number"
                      id={`weekendMultiplier-${room.id}`}
                      name="weekendMultiplier"
                      min="1"
                      step="0.05"
                      defaultValue={room.weekendMultiplier ?? 1.0}
                      className="w-full rounded-lg border border-[#e8dfd0] px-3 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    />
                    <p className="mt-1 text-[11px] text-stone-500">
                      vd: 1.2 = +20% cuối tuần T6–CN theo Cài đặt
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor={`area-${room.id}`}
                      className="mb-1 block text-sm font-medium text-[#171310]"
                    >
                      Diện tích
                    </label>
                    <input
                      type="text"
                      id={`area-${room.id}`}
                      name="area"
                      defaultValue={room.area || ''}
                      placeholder="vd: 35m2"
                      className="w-full rounded-lg border border-[#e8dfd0] px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`bedType-${room.id}`}
                      className="mb-1 block text-sm font-medium text-[#171310]"
                    >
                      Loại giường
                    </label>
                    <input
                      type="text"
                      id={`bedType-${room.id}`}
                      name="bedType"
                      defaultValue={room.bedType || ''}
                      placeholder="vd: 1 Giường đôi lớn"
                      className="w-full rounded-lg border border-[#e8dfd0] px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor={`amenities-${room.id}`}
                    className="mb-1 block text-sm font-medium text-[#171310]"
                  >
                    Tiện ích{' '}
                    <span className="font-normal text-stone-500">
                      (cách nhau bằng dấu phẩy)
                    </span>
                  </label>
                  <input
                    type="text"
                    id={`amenities-${room.id}`}
                    name="amenities"
                    defaultValue={(Array.isArray(room.amenities)
                      ? room.amenities
                      : []
                    ).join(', ')}
                    placeholder="vd: Bồn tắm, Ban công, Bếp riêng"
                    className="w-full rounded-lg border border-[#e8dfd0] px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`description-${room.id}`}
                    className="mb-1 block text-sm font-medium text-[#171310]"
                  >
                    Mô tả
                  </label>
                  <textarea
                    id={`description-${room.id}`}
                    name="description"
                    defaultValue={room.description}
                    rows={3}
                    className="w-full resize-none rounded-lg border border-[#e8dfd0] px-4 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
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
                form={`edit-room-form-${room.id}`}
                disabled={isLoading}
                className="flex items-center gap-2 rounded-lg bg-[#171310] px-6 py-2 text-sm font-semibold text-[#cba858] transition-colors hover:bg-[#cba858] hover:text-[#171310] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current/25 border-t-current" />
                    Đang lưu...
                  </>
                ) : (
                  'Lưu thay đổi'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
