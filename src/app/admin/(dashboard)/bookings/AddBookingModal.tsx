'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, X } from 'lucide-react';
import { createManualBooking } from '../../actions';
import {
  type BookingType,
  type BookingPriceBreakdown,
  addDaysToDateStr,
  calculateBookingPrice,
  getPackageLabel,
  getVietnamTodayStr,
  parseVietnamDateTime,
  resolveBookingWindow,
} from '@/lib/booking';

type RoomOption = {
  id: string;
  name: string;
  price: number;
  price2h?: number | null;
  price4h?: number | null;
  priceDaytime?: number | null;
  priceOvernight?: number | null;
  weekendMultiplier?: number | null;
  property: {
    name: string;
  };
};

const SOURCES = [
  { value: 'WALK_IN', label: 'Khách vãng lai' },
  { value: 'ZALO', label: 'Zalo' },
  { value: 'FACEBOOK', label: 'Facebook' },
  { value: 'AIRBNB', label: 'Airbnb' },
  { value: 'CTV', label: 'CTV' },
  { value: 'TA', label: 'TA (Đại lý)' },
  { value: 'GO2JOY', label: 'Go2Joy' },
  { value: 'OTA', label: 'OTA (Booking / Agoda)' },
  { value: 'MANUAL', label: 'Thủ công / Khác' },
];

const BOOKING_TYPES: BookingType[] = [
  'DAILY',
  '2_HOURS',
  '4_HOURS',
  'DAYTIME',
  'OVERNIGHT',
];

function parseLocalDateTimeToDate(value: string): Date | null {
  if (!value || value.length < 16) return null;
  const dateStr = value.slice(0, 10);
  const timeStr = value.slice(11, 16);
  try {
    return parseVietnamDateTime(dateStr, timeStr);
  } catch {
    const fallback = new Date(value);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }
}

export default function AddBookingModal({
  rooms,
  initialOpen = false,
  todayDateStr,
}: {
  rooms: RoomOption[];
  initialOpen?: boolean;
  todayDateStr?: string;
}) {
  const router = useRouter();
  const baseToday = todayDateStr || getVietnamTodayStr();
  const baseTomorrow = addDaysToDateStr(baseToday, 1);

  const [isOpen, setIsOpen] = useState<boolean>(() => Boolean(initialOpen));
  const [prevInitialOpen, setPrevInitialOpen] = useState<boolean>(() =>
    Boolean(initialOpen)
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [roomId, setRoomId] = useState('');
  const [bookingType, setBookingType] = useState<BookingType>('DAILY');
  const [source, setSource] = useState<string>('WALK_IN');
  const [checkInLocal, setCheckInLocal] = useState(`${baseToday}T14:00`);
  const [checkOutLocal, setCheckOutLocal] = useState(`${baseTomorrow}T11:00`);
  const [manualPrice, setManualPrice] = useState<string | null>(null);

  if (Boolean(initialOpen) !== prevInitialOpen) {
    setPrevInitialOpen(Boolean(initialOpen));
    if (initialOpen) {
      const today = todayDateStr || getVietnamTodayStr();
      const tomorrow = addDaysToDateStr(today, 1);
      setRoomId('');
      setBookingType('DAILY');
      setSource('WALK_IN');
      setCheckInLocal(`${today}T14:00`);
      setCheckOutLocal(`${tomorrow}T11:00`);
      setManualPrice(null);
      setError(null);
      setIsOpen(true);
    }
  }

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === roomId) ?? null,
    [rooms, roomId]
  );

  const openModal = () => {
    const today = getVietnamTodayStr();
    const tomorrow = addDaysToDateStr(today, 1);
    setRoomId('');
    setBookingType('DAILY');
    setSource('WALK_IN');
    setCheckInLocal(`${today}T14:00`);
    setCheckOutLocal(`${tomorrow}T11:00`);
    setManualPrice(null);
    setError(null);
    setIsOpen(true);
  };

  const closeModal = useCallback(() => {
    setIsOpen(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('new')) {
        url.searchParams.delete('new');
        const query = url.searchParams.toString();
        router.replace(query ? `${url.pathname}?${query}` : url.pathname, {
          scroll: false,
        });
      }
    }
  }, [router]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        closeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, closeModal]);

  const priceSuggestion = useMemo<BookingPriceBreakdown | null>(() => {
    if (!selectedRoom || !checkInLocal || checkInLocal.length < 10) return null;
    const checkInDate = checkInLocal.slice(0, 10);
    const checkInTime =
      checkInLocal.length >= 16 ? checkInLocal.slice(11, 16) : '14:00';
    const checkOutDate =
      checkOutLocal && checkOutLocal.length >= 10
        ? checkOutLocal.slice(0, 10)
        : undefined;
    try {
      const window = resolveBookingWindow({
        checkIn: checkInDate,
        checkOut: bookingType === 'DAILY' ? checkOutDate : undefined,
        bookingType,
        checkInTime,
        allowPast: true,
      });
      return calculateBookingPrice(selectedRoom, window);
    } catch {
      return null;
    }
  }, [selectedRoom, bookingType, checkInLocal, checkOutLocal]);

  const totalPrice =
    manualPrice !== null
      ? manualPrice
      : priceSuggestion
        ? String(priceSuggestion.totalPrice)
        : '';

  const handleRoomChange = (nextRoomId: string) => {
    setRoomId(nextRoomId);
    setManualPrice(null);
  };

  const handleBookingTypeChange = (nextType: BookingType) => {
    setBookingType(nextType);
    setManualPrice(null);

    const baseDate =
      checkInLocal.length >= 10 ? checkInLocal.slice(0, 10) : getVietnamTodayStr();
    const baseTime =
      checkInLocal.length >= 16 ? checkInLocal.slice(11, 16) : '14:00';
    const existingOutDate =
      checkOutLocal.length >= 10 ? checkOutLocal.slice(0, 10) : '';
    const dailyOutDate =
      existingOutDate > baseDate
        ? existingOutDate
        : addDaysToDateStr(baseDate, 1);

    try {
      const window = resolveBookingWindow({
        checkIn: baseDate,
        checkOut: nextType === 'DAILY' ? dailyOutDate : undefined,
        bookingType: nextType,
        checkInTime: baseTime,
        allowPast: true,
      });
      setCheckInLocal(window.displayCheckIn.replace(' ', 'T'));
      setCheckOutLocal(window.displayCheckOut.replace(' ', 'T'));
    } catch {
      // Keep current inputs if date is partially edited
    }
  };

  const handleCheckInChange = (nextCheckIn: string) => {
    setCheckInLocal(nextCheckIn);
    if (nextCheckIn.length < 16) return;

    const dateStr = nextCheckIn.slice(0, 10);
    const timeStr = nextCheckIn.slice(11, 16);

    if (bookingType !== 'DAILY') {
      try {
        const window = resolveBookingWindow({
          checkIn: dateStr,
          bookingType,
          checkInTime: timeStr,
          allowPast: true,
        });
        setCheckOutLocal(window.displayCheckOut.replace(' ', 'T'));
      } catch {
        // Ignore invalid intermediate input
      }
    } else if (!checkOutLocal || checkOutLocal.slice(0, 10) <= dateStr) {
      setCheckOutLocal(`${addDaysToDateStr(dateStr, 1)}T11:00`);
    }
  };

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const checkInDate = parseLocalDateTimeToDate(checkInLocal);
    const checkOutDate = parseLocalDateTimeToDate(checkOutLocal);

    if (!checkInDate || !checkOutDate) {
      setError('Thời gian nhận/trả phòng không hợp lệ');
      setIsLoading(false);
      return;
    }

    if (checkOutDate.getTime() <= checkInDate.getTime()) {
      setError('Thời gian trả phòng phải sau thời gian nhận phòng');
      setIsLoading(false);
      return;
    }

    const formData = new FormData(e.currentTarget);
    formData.set('bookingType', bookingType);
    formData.set('source', source);
    formData.set('checkIn', checkInDate.toISOString());
    formData.set('checkOut', checkOutDate.toISOString());
    formData.set('totalPrice', totalPrice);

    try {
      await createManualBooking(formData);
      router.refresh();
      closeModal();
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
        onClick={openModal}
        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#171310] text-[#e3c882] border border-[#cba858]/50 rounded-xl text-sm font-semibold hover:bg-[#2C261F] transition-colors cursor-pointer shadow-xs"
      >
        <Plus className="h-4 w-4 text-[#cba858]" />
        <span>Đặt phòng thủ công</span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171310]/60 backdrop-blur-xs"
          onClick={() => !isLoading && closeModal()}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#171310] text-[#FDFBF7] flex justify-between items-center shrink-0">
              <h2 className="text-lg font-heading font-semibold text-[#FDFBF7]">
                Tạo đơn Đặt phòng thủ công
              </h2>
              <button
                type="button"
                disabled={isLoading}
                onClick={closeModal}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-[#FDFBF7]/70 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto bg-[#FDFBF7]">
              <form
                id="add-booking-form"
                onSubmit={handleSubmit}
                className="space-y-5"
              >
                {error && (
                  <div className="p-3 bg-rose-50 text-rose-700 text-sm rounded-xl border border-rose-200">
                    {error}
                  </div>
                )}

                <div className="bg-white p-4 rounded-xl border border-stone-200/80 space-y-3.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                    1. Thông tin Khách hàng
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="lastName"
                        className="block text-xs font-medium text-stone-600 mb-1"
                      >
                        Họ <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        id="lastName"
                        name="lastName"
                        required
                        className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm text-[#171310] focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="firstName"
                        className="block text-xs font-medium text-stone-600 mb-1"
                      >
                        Tên <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        id="firstName"
                        name="firstName"
                        required
                        className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm text-[#171310] focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none bg-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="phone"
                        className="block text-xs font-medium text-stone-600 mb-1"
                      >
                        Số điện thoại <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="tel"
                        id="phone"
                        name="phone"
                        required
                        className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm text-[#171310] focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="email"
                        className="block text-xs font-medium text-stone-600 mb-1"
                      >
                        Email (nếu có)
                      </label>
                      <input
                        type="email"
                        id="email"
                        name="email"
                        className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm text-[#171310] focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none bg-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-stone-200/80 space-y-3.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                    2. Chi tiết Đặt phòng
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="roomId"
                        className="block text-xs font-medium text-stone-600 mb-1"
                      >
                        Phòng <span className="text-rose-500">*</span>
                      </label>
                      <select
                        id="roomId"
                        name="roomId"
                        required
                        value={roomId}
                        onChange={(e) => handleRoomChange(e.target.value)}
                        className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm text-[#171310] focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none bg-white"
                      >
                        <option value="">-- Chọn phòng --</option>
                        {rooms.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.property.name}) —{' '}
                            {r.price.toLocaleString('vi-VN')} ₫
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="bookingType"
                        className="block text-xs font-medium text-stone-600 mb-1"
                      >
                        Gói lưu trú <span className="text-rose-500">*</span>
                      </label>
                      <select
                        id="bookingType"
                        name="bookingType"
                        value={bookingType}
                        onChange={(e) =>
                          handleBookingTypeChange(e.target.value as BookingType)
                        }
                        className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm text-[#171310] focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none bg-white"
                      >
                        {BOOKING_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {getPackageLabel(type, 'vi')}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="checkIn"
                        className="block text-xs font-medium text-stone-600 mb-1"
                      >
                        Ngày nhận phòng <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="datetime-local"
                        id="checkIn"
                        name="checkIn"
                        required
                        value={checkInLocal}
                        onChange={(e) => handleCheckInChange(e.target.value)}
                        className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm text-[#171310] focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="checkOut"
                        className="block text-xs font-medium text-stone-600 mb-1"
                      >
                        Ngày trả phòng <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="datetime-local"
                        id="checkOut"
                        name="checkOut"
                        required
                        value={checkOutLocal}
                        onChange={(e) => setCheckOutLocal(e.target.value)}
                        className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm text-[#171310] focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none bg-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label
                        htmlFor="source"
                        className="block text-xs font-medium text-stone-600 mb-1"
                      >
                        Nguồn đặt phòng
                      </label>
                      <select
                        id="source"
                        name="source"
                        value={source}
                        onChange={(e) => setSource(e.target.value)}
                        className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm text-[#171310] focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none bg-white"
                      >
                        {SOURCES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="paymentStatus"
                        className="block text-xs font-medium text-stone-600 mb-1"
                      >
                        Trạng thái thanh toán
                      </label>
                      <select
                        id="paymentStatus"
                        name="paymentStatus"
                        defaultValue="UNPAID"
                        className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm text-[#171310] focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none bg-white"
                      >
                        <option value="UNPAID">Chưa thanh toán</option>
                        <option value="PARTIAL">Đã cọc</option>
                        <option value="PAID">Đã thanh toán đủ</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="totalPrice"
                        className="block text-xs font-medium text-stone-600 mb-1"
                      >
                        Tổng tiền (VNĐ) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        id="totalPrice"
                        name="totalPrice"
                        required
                        min="0"
                        step="1000"
                        value={totalPrice}
                        onChange={(e) => setManualPrice(e.target.value)}
                        className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm font-semibold text-emerald-700 focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none bg-white"
                      />
                      {priceSuggestion && (
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-stone-500">
                          <span>
                            Gợi ý:{' '}
                            <strong className="text-[#171310]">
                              {priceSuggestion.totalPrice.toLocaleString('vi-VN')} ₫
                            </strong>
                            {priceSuggestion.weekendMultiplier > 1 && (
                              <span className="text-amber-700">
                                {' '}
                                (×{priceSuggestion.weekendMultiplier})
                              </span>
                            )}
                          </span>
                          {manualPrice !== null &&
                            String(priceSuggestion.totalPrice) !== totalPrice && (
                              <button
                                type="button"
                                onClick={() => setManualPrice(null)}
                                className="text-[#9c7827] hover:underline font-semibold shrink-0 cursor-pointer"
                              >
                                Áp dụng
                              </button>
                            )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="specialReq"
                      className="block text-xs font-medium text-stone-600 mb-1"
                    >
                      Ghi chú
                    </label>
                    <textarea
                      id="specialReq"
                      name="specialReq"
                      rows={2}
                      className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-sm text-[#171310] focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25 outline-none resize-none bg-white"
                      placeholder="Ví dụ: Cần dọn phòng sớm, extra bed..."
                    />
                  </div>
                </div>
              </form>
            </div>

            <div className="px-5 py-3.5 border-t border-stone-200 bg-white flex justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={closeModal}
                className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                disabled={isLoading}
              >
                Hủy
              </button>
              <button
                type="submit"
                form="add-booking-form"
                disabled={isLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-[#cba858] px-5 py-2 text-sm font-semibold text-[#171310] hover:bg-[#d8b86a] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-xs"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang xử lý...</span>
                  </>
                ) : (
                  'Tạo Booking'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
