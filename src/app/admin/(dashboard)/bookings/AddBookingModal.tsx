'use client';

import React, { useState, useMemo } from 'react';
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

export default function AddBookingModal({ rooms }: { rooms: RoomOption[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [roomId, setRoomId] = useState('');
  const [bookingType, setBookingType] = useState<BookingType>('DAILY');
  const [checkInLocal, setCheckInLocal] = useState('');
  const [checkOutLocal, setCheckOutLocal] = useState('');
  const [manualPrice, setManualPrice] = useState<string | null>(null);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === roomId) ?? null,
    [rooms, roomId]
  );

  const openModal = () => {
    const today = getVietnamTodayStr();
    const tomorrow = addDaysToDateStr(today, 1);
    setRoomId('');
    setBookingType('DAILY');
    setCheckInLocal(`${today}T14:00`);
    setCheckOutLocal(`${tomorrow}T11:00`);
    setManualPrice(null);
    setError(null);
    setIsOpen(true);
  };

  const priceSuggestion = useMemo<BookingPriceBreakdown | null>(() => {
    if (!selectedRoom || !checkInLocal || checkInLocal.length < 10) return null;
    const checkInDate = checkInLocal.slice(0, 10);
    const checkInTime = checkInLocal.length >= 16 ? checkInLocal.slice(11, 16) : '14:00';
    const checkOutDate =
      checkOutLocal && checkOutLocal.length >= 10 ? checkOutLocal.slice(0, 10) : undefined;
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

    const baseDate = checkInLocal.length >= 10 ? checkInLocal.slice(0, 10) : getVietnamTodayStr();
    const baseTime = checkInLocal.length >= 16 ? checkInLocal.slice(11, 16) : '14:00';
    const existingOutDate = checkOutLocal.length >= 10 ? checkOutLocal.slice(0, 10) : '';
    const dailyOutDate =
      existingOutDate > baseDate ? existingOutDate : addDaysToDateStr(baseDate, 1);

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
    formData.set('checkIn', checkInDate.toISOString());
    formData.set('checkOut', checkOutDate.toISOString());
    formData.set('totalPrice', totalPrice);

    try {
      await createManualBooking(formData);
      setIsOpen(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Đã có lỗi xảy ra');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <>
      <button
        onClick={openModal}
        className="px-4 py-2 bg-text-dark text-white rounded text-sm font-semibold hover:bg-primary-gold transition-colors"
      >
        + Đặt phòng thủ công
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h2 className="text-xl font-bold text-gray-900 font-playfair">Tạo đơn Đặt phòng thủ công</h2>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto">
              <form id="add-booking-form" onSubmit={handleSubmit} className="space-y-6">
                {error && (
                  <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-100">
                    {error}
                  </div>
                )}

                <div className="bg-gray-50 p-4 rounded-lg border border-gray-100 space-y-4">
                  <h3 className="font-semibold text-gray-900">1. Thông tin Khách hàng</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="lastName" className="block text-sm font-medium text-gray-700 mb-1">
                        Họ <span className="text-red-500">*</span>
                      </label>
                      <input type="text" id="lastName" name="lastName" required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none bg-white" />
                    </div>
                    <div>
                      <label htmlFor="firstName" className="block text-sm font-medium text-gray-700 mb-1">
                        Tên <span className="text-red-500">*</span>
                      </label>
                      <input type="text" id="firstName" name="firstName" required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none bg-white" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
                        Số điện thoại <span className="text-red-500">*</span>
                      </label>
                      <input type="tel" id="phone" name="phone" required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none bg-white" />
                    </div>
                    <div>
                      <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                        Email (nếu có)
                      </label>
                      <input type="email" id="email" name="email" className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none bg-white" />
                    </div>
                  </div>
                </div>

                <div className="bg-gray-50 p-4 rounded-lg border border-gray-100 space-y-4">
                  <h3 className="font-semibold text-gray-900">2. Chi tiết Đặt phòng</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="roomId" className="block text-sm font-medium text-gray-700 mb-1">
                        Phòng <span className="text-red-500">*</span>
                      </label>
                      <select
                        id="roomId"
                        name="roomId"
                        required
                        value={roomId}
                        onChange={(e) => handleRoomChange(e.target.value)}
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none bg-white"
                      >
                        <option value="">-- Chọn phòng --</option>
                        {rooms.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.property.name}) — {r.price.toLocaleString('vi-VN')} ₫
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="bookingType" className="block text-sm font-medium text-gray-700 mb-1">
                        Gói lưu trú <span className="text-red-500">*</span>
                      </label>
                      <select
                        id="bookingType"
                        name="bookingType"
                        value={bookingType}
                        onChange={(e) => handleBookingTypeChange(e.target.value as BookingType)}
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none bg-white"
                      >
                        {BOOKING_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {getPackageLabel(type, 'vi')}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="checkIn" className="block text-sm font-medium text-gray-700 mb-1">
                        Ngày nhận phòng <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="datetime-local"
                        id="checkIn"
                        name="checkIn"
                        required
                        value={checkInLocal}
                        onChange={(e) => handleCheckInChange(e.target.value)}
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="checkOut" className="block text-sm font-medium text-gray-700 mb-1">
                        Ngày trả phòng <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="datetime-local"
                        id="checkOut"
                        name="checkOut"
                        required
                        value={checkOutLocal}
                        onChange={(e) => setCheckOutLocal(e.target.value)}
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none bg-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="totalPrice" className="block text-sm font-medium text-gray-700 mb-1">
                        Tổng tiền (VNĐ) <span className="text-red-500">*</span>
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
                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none bg-white"
                      />
                      {priceSuggestion && (
                        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-gray-500">
                          <span>
                            Gợi ý: <strong className="text-gray-700">{priceSuggestion.totalPrice.toLocaleString('vi-VN')} ₫</strong>
                            {priceSuggestion.weekendMultiplier > 1 && (
                              <span className="text-amber-700"> (Cuối tuần ×{priceSuggestion.weekendMultiplier})</span>
                            )}
                          </span>
                          {manualPrice !== null && String(priceSuggestion.totalPrice) !== totalPrice && (
                            <button
                              type="button"
                              onClick={() => setManualPrice(null)}
                              className="text-primary-gold hover:underline font-medium shrink-0"
                            >
                              Áp dụng
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <div>
                      <label htmlFor="paymentStatus" className="block text-sm font-medium text-gray-700 mb-1">
                        Trạng thái thanh toán
                      </label>
                      <select id="paymentStatus" name="paymentStatus" className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none bg-white">
                        <option value="UNPAID">Chưa thanh toán</option>
                        <option value="PARTIAL">Đã cọc</option>
                        <option value="PAID">Đã thanh toán đủ</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="specialReq" className="block text-sm font-medium text-gray-700 mb-1">
                      Ghi chú
                    </label>
                    <textarea id="specialReq" name="specialReq" rows={2} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none resize-none bg-white" placeholder="Ví dụ: Cần dọn phòng sớm, extra bed..." />
                  </div>
                </div>
              </form>
            </div>

            <div className="p-6 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 text-gray-600 hover:text-gray-900 font-medium transition-colors"
                disabled={isLoading}
              >
                Hủy
              </button>
              <button
                type="submit"
                form="add-booking-form"
                disabled={isLoading}
                className="px-6 py-2 bg-text-dark text-white rounded font-medium hover:bg-primary-gold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isLoading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></span>
                    Đang xử lý...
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
