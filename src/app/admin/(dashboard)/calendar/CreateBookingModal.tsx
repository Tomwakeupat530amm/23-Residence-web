'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Calendar,
  CreditCard,
  Loader2,
  Lock,
  Mail,
  Phone,
  Plus,
  User,
  X,
} from 'lucide-react';
import { createManualBooking } from '../../actions';
import { createRoomBlock } from '@/app/admin/deep.actions';
import {
  addDaysToDateStr,
  calculateBookingPrice,
  formatVietnamDateTime,
  getPackageLabel,
  getVietnamDateParts,
  isHoldExpired,
  parseVietnamDateTime,
  resolveBookingWindow,
  type BookingPriceBreakdown,
  type BookingType,
  type BookingWindow,
} from '@/lib/booking';
import type { CalendarRoom } from './CalendarGrid';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  room: CalendarRoom | null;
  initialDateStr: string | null;
  initialHour?: number | null;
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

const BOOKING_TYPES: Array<{ value: BookingType; shortLabel: string }> = [
  { value: 'DAILY', shortLabel: 'Ngày đêm' },
  { value: '2_HOURS', shortLabel: '2 giờ (+1)' },
  { value: '4_HOURS', shortLabel: '4 giờ' },
  { value: 'DAYTIME', shortLabel: 'Trong ngày' },
  { value: 'OVERNIGHT', shortLabel: 'Qua đêm' },
];

const QUICK_BLOCK_REASONS = [
  'Bảo trì',
  'Dọn sâu',
  'Giữ nội bộ',
  'Chủ nhà sử dụng',
];

function computeInitialBlockRange(
  dateStr: string,
  hour: number | null | undefined
): { start: string; end: string } {
  if (hour != null && hour >= 0 && hour <= 23) {
    const startTime = `${String(hour).padStart(2, '0')}:00`;
    const startDt = parseVietnamDateTime(dateStr, startTime);
    const endDt = new Date(startDt.getTime() + 2 * 3_600_000);
    const endParts = getVietnamDateParts(endDt);
    return {
      start: `${dateStr}T${startTime}`,
      end: `${endParts.dateStr}T${String(endParts.hour).padStart(2, '0')}:${String(endParts.minute).padStart(2, '0')}`,
    };
  }
  return {
    start: `${dateStr}T14:00`,
    end: `${addDaysToDateStr(dateStr, 1)}T11:00`,
  };
}

function parseVnLocalToMs(localStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localStr)) return null;
  const ms = Date.parse(`${localStr}:00+07:00`);
  return Number.isNaN(ms) ? null : ms;
}

function CreateBookingModalContent({
  onClose,
  room,
  initialDateStr,
  initialHour,
}: {
  onClose: () => void;
  room: CalendarRoom;
  initialDateStr: string;
  initialHour?: number | null;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'booking' | 'block'>('booking');

  // Booking tab state
  const [bookingType, setBookingType] = useState<BookingType>(() =>
    initialHour != null ? '2_HOURS' : 'DAILY'
  );
  const [checkInDateStr, setCheckInDateStr] = useState<string>(initialDateStr);
  const [checkOutDateStr, setCheckOutDateStr] = useState<string>(() =>
    addDaysToDateStr(initialDateStr, 1)
  );
  const [checkInTime, setCheckInTime] = useState<string>(() =>
    initialHour != null ? `${String(initialHour).padStart(2, '0')}:00` : '14:00'
  );
  const [manualPrice, setManualPrice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // RoomBlock tab state
  const initialBlockRange = useMemo(
    () => computeInitialBlockRange(initialDateStr, initialHour),
    [initialDateStr, initialHour]
  );
  const [blockStartAt, setBlockStartAt] = useState<string>(
    initialBlockRange.start
  );
  const [blockEndAt, setBlockEndAt] = useState<string>(initialBlockRange.end);
  const [blockReason, setBlockReason] = useState<string>('');
  const [blockLoading, setBlockLoading] = useState(false);
  const [blockError, setBlockError] = useState('');

  const resolvedWindow = useMemo<BookingWindow | null>(() => {
    try {
      return resolveBookingWindow({
        checkIn: checkInDateStr,
        checkOut: bookingType === 'DAILY' ? checkOutDateStr : undefined,
        bookingType,
        checkInTime,
        allowPast: true,
      });
    } catch {
      return null;
    }
  }, [checkInDateStr, checkOutDateStr, bookingType, checkInTime]);

  const priceSuggestion = useMemo<BookingPriceBreakdown | null>(() => {
    if (!resolvedWindow) return null;
    return calculateBookingPrice(room, resolvedWindow);
  }, [room, resolvedWindow]);

  const totalPriceStr =
    manualPrice !== null
      ? manualPrice
      : priceSuggestion
        ? String(priceSuggestion.totalPrice)
        : '0';

  // Real-time overlap detection for Booking tab
  const bookingConflicts = useMemo(() => {
    if (!resolvedWindow) return [];
    const startMs = resolvedWindow.checkIn.getTime();
    const endMs = resolvedWindow.checkOut.getTime();
    const conflicts: Array<{ kind: 'booking' | 'block'; label: string; range: string }> =
      [];

    for (const b of room.bookings) {
      if (b.status === 'CANCELLED' || b.status === 'NO_SHOW') continue;
      if (isHoldExpired(b)) continue;
      const bStart = new Date(b.checkIn).getTime();
      const bEnd = new Date(b.checkOut).getTime();
      if (bStart < endMs && bEnd > startMs) {
        conflicts.push({
          kind: 'booking',
          label: `${b.guest.lastName} ${b.guest.firstName}`.trim(),
          range: `${formatVietnamDateTime(new Date(b.checkIn), 'vi')} → ${formatVietnamDateTime(new Date(b.checkOut), 'vi')}`,
        });
      }
    }

    for (const blk of room.blocks) {
      const bStart = new Date(blk.startAt).getTime();
      const bEnd = new Date(blk.endAt).getTime();
      if (bStart < endMs && bEnd > startMs) {
        conflicts.push({
          kind: 'block',
          label: blk.reason?.trim() || 'Khóa lịch phòng',
          range: `${formatVietnamDateTime(new Date(blk.startAt), 'vi')} → ${formatVietnamDateTime(new Date(blk.endAt), 'vi')}`,
        });
      }
    }

    return conflicts;
  }, [resolvedWindow, room.bookings, room.blocks]);

  // Real-time overlap detection for RoomBlock tab (informational)
  const blockConflicts = useMemo(() => {
    const startMs = parseVnLocalToMs(blockStartAt);
    const endMs = parseVnLocalToMs(blockEndAt);
    if (startMs === null || endMs === null || endMs <= startMs) return [];

    const conflicts: Array<{ label: string; range: string }> = [];
    for (const b of room.bookings) {
      if (b.status === 'CANCELLED' || b.status === 'NO_SHOW') continue;
      if (isHoldExpired(b)) continue;
      const bStart = new Date(b.checkIn).getTime();
      const bEnd = new Date(b.checkOut).getTime();
      if (bStart < endMs && bEnd > startMs) {
        conflicts.push({
          label: `${b.guest.lastName} ${b.guest.firstName}`.trim(),
          range: `${formatVietnamDateTime(new Date(b.checkIn), 'vi')} → ${formatVietnamDateTime(new Date(b.checkOut), 'vi')}`,
        });
      }
    }
    return conflicts;
  }, [blockStartAt, blockEndAt, room.bookings]);

  function handleCheckInDateChange(nextDate: string) {
    setCheckInDateStr(nextDate);
    if (nextDate && checkOutDateStr <= nextDate) {
      setCheckOutDateStr(addDaysToDateStr(nextDate, 1));
    }
  }

  async function handleBookingSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (!resolvedWindow) {
      setError('Khoảng thời gian đặt phòng không hợp lệ.');
      setLoading(false);
      return;
    }

    const formData = new FormData(e.currentTarget);
    formData.set('roomId', room.id);
    formData.set('bookingType', bookingType);
    formData.set('checkIn', resolvedWindow.checkIn.toISOString());
    formData.set('checkOut', resolvedWindow.checkOut.toISOString());
    formData.set('totalPrice', totalPriceStr);

    try {
      await createManualBooking(formData);
      router.refresh();
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Có lỗi xảy ra khi tạo đơn đặt phòng.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleBlockSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBlockError('');

    if (!blockStartAt || !blockEndAt) {
      setBlockError('Vui lòng chọn đầy đủ thời gian bắt đầu và kết thúc.');
      return;
    }

    const startMs = parseVnLocalToMs(blockStartAt);
    const endMs = parseVnLocalToMs(blockEndAt);
    if (startMs === null || endMs === null || endMs <= startMs) {
      setBlockError('Thời điểm kết thúc phải sau thời điểm bắt đầu.');
      return;
    }

    const fd = new FormData();
    fd.set('roomId', room.id);
    fd.set('startAt', blockStartAt);
    fd.set('endAt', blockEndAt);
    fd.set('reason', blockReason.trim());

    setBlockLoading(true);
    try {
      const res = await createRoomBlock(fd);
      if (!res.success) {
        setBlockError(res.error || 'Không thể khóa lịch phòng.');
        return;
      }
      router.refresh();
      onClose();
    } catch (err: unknown) {
      setBlockError(
        err instanceof Error ? err.message : 'Lỗi hệ thống khi khóa lịch phòng.'
      );
    } finally {
      setBlockLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171310]/60 backdrop-blur-xs p-4"
      onClick={() => !loading && !blockLoading && onClose()}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Warm Luxury Espresso Header + Tabs */}
        <div className="bg-[#171310] text-[#FDFBF7] px-5 pt-4 pb-3 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-heading font-semibold text-[#FDFBF7]">
                {activeTab === 'booking'
                  ? 'Tạo đặt phòng mới'
                  : 'Khóa lịch phòng nhanh'}
              </h2>
              <p className="text-xs text-[#FDFBF7]/70 mt-0.5">
                Phòng:{' '}
                <span className="font-semibold text-[#e3c882]">{room.name}</span>
                {initialHour != null && (
                  <span className="ml-2 text-[#FDFBF7]/60">
                    · Khung {String(initialHour).padStart(2, '0')}:00
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={loading || blockLoading}
              className="rounded-lg p-1.5 text-[#FDFBF7]/70 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              aria-label="Đóng"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* 2 Tabs */}
          <div className="mt-3.5 inline-flex rounded-xl bg-white/10 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('booking')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors cursor-pointer ${
                activeTab === 'booking'
                  ? 'bg-[#cba858] text-[#171310]'
                  : 'text-[#FDFBF7]/80 hover:text-white'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tạo đặt phòng</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('block')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors cursor-pointer ${
                activeTab === 'block'
                  ? 'bg-[#cba858] text-[#171310]'
                  : 'text-[#FDFBF7]/80 hover:text-white'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Khóa lịch phòng</span>
            </button>
          </div>
        </div>

        {/* ==================== TAB 1: TẠO ĐẶT PHÒNG ==================== */}
        {activeTab === 'booking' ? (
          <form
            onSubmit={handleBookingSubmit}
            className="overflow-y-auto flex-1 p-5 space-y-5 bg-[#FDFBF7]"
          >
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            {/* Real-time Overlap Warning */}
            {bookingConflicts.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    Cảnh báo trùng lịch ({bookingConflicts.length} xung đột)
                  </span>
                </div>
                <ul className="space-y-1 pl-6 list-disc text-amber-900/90">
                  {bookingConflicts.map((c, idx) => (
                    <li key={idx}>
                      <span className="font-semibold">
                        {c.kind === 'block' ? '[Khóa lịch] ' : ''}
                        {c.label}
                      </span>{' '}
                      <span className="font-mono text-[11px]">({c.range})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Stay Info */}
            <div className="rounded-xl border border-stone-200/80 bg-white p-4 space-y-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#cba858]" />
                Gói & Thời gian lưu trú (Giờ VN)
              </h3>

              {/* Package selector pills */}
              <div className="flex flex-wrap gap-1.5">
                {BOOKING_TYPES.map((t) => {
                  const selected = bookingType === t.value;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => {
                        setBookingType(t.value);
                        setManualPrice(null);
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#171310] bg-[#171310] text-[#e3c882]'
                          : 'border-stone-200 bg-[#FDFBF7] text-stone-700 hover:border-[#cba858]'
                      }`}
                    >
                      {t.shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Ngày nhận phòng
                  </label>
                  <input
                    type="date"
                    required
                    value={checkInDateStr}
                    onChange={(e) => handleCheckInDateChange(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>

                {bookingType === 'DAILY' ? (
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Ngày trả phòng
                    </label>
                    <input
                      type="date"
                      required
                      value={checkOutDateStr}
                      min={addDaysToDateStr(checkInDateStr, 1)}
                      onChange={(e) => setCheckOutDateStr(e.target.value)}
                      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                    />
                  </div>
                ) : bookingType === '2_HOURS' || bookingType === '4_HOURS' ? (
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Giờ nhận phòng (VN)
                    </label>
                    <input
                      type="time"
                      required
                      value={checkInTime}
                      onChange={(e) => setCheckInTime(e.target.value)}
                      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Khung giờ gói
                    </label>
                    <input
                      type="text"
                      disabled
                      value={getPackageLabel(bookingType, 'vi')}
                      className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-600"
                    />
                  </div>
                )}
              </div>

              {resolvedWindow && (
                <div className="rounded-lg bg-[#FDFBF7] border border-stone-200/70 px-3 py-2 text-xs text-stone-700 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Nhận:{' '}
                    <strong className="font-mono text-[#171310]">
                      {resolvedWindow.displayCheckIn}
                    </strong>
                  </span>
                  <span>
                    Trả:{' '}
                    <strong className="font-mono text-[#171310]">
                      {resolvedWindow.displayCheckOut}
                    </strong>
                  </span>
                </div>
              )}
            </div>

            {/* Guest Info */}
            <div className="rounded-xl border border-stone-200/80 bg-white p-4 space-y-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-[#cba858]" />
                Thông tin khách hàng
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Họ & Tên lót <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="lastName"
                    required
                    placeholder="VD: Nguyễn Văn"
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Tên <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="firstName"
                    required
                    placeholder="VD: An"
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Số điện thoại <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                    <input
                      type="tel"
                      name="phone"
                      required
                      placeholder="09xxxx"
                      className="w-full rounded-xl border border-stone-200 bg-white pl-9 pr-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Email (Tùy chọn)
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                    <input
                      type="email"
                      name="email"
                      placeholder="email@example.com"
                      className="w-full rounded-xl border border-stone-200 bg-white pl-9 pr-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Ghi chú / Yêu cầu đặc biệt
                  </label>
                  <textarea
                    name="specialReq"
                    rows={2}
                    placeholder="Ghi chú nhận phòng sớm, yêu cầu thêm..."
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>
              </div>
            </div>

            {/* Source & Payment */}
            <div className="rounded-xl border border-stone-200/80 bg-white p-4 space-y-3.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                <CreditCard className="h-3.5 w-3.5 text-[#cba858]" />
                Nguồn kênh & Thanh toán
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Nguồn đặt phòng
                  </label>
                  <select
                    name="source"
                    defaultValue="WALK_IN"
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  >
                    {SOURCES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Thanh toán
                  </label>
                  <select
                    name="paymentStatus"
                    defaultValue="UNPAID"
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  >
                    <option value="UNPAID">Chưa thanh toán</option>
                    <option value="PARTIAL">Thanh toán 1 phần</option>
                    <option value="PAID">Đã tất toán</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Tổng tiền (VNĐ)
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="1000"
                    value={totalPriceStr}
                    onChange={(e) => setManualPrice(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-emerald-700 focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                  {priceSuggestion && (
                    <div className="mt-1 flex items-center justify-between gap-1 text-[11px] text-stone-500">
                      <span>
                        Gợi ý: {priceSuggestion.totalPrice.toLocaleString('vi-VN')}₫
                        {priceSuggestion.weekendMultiplier > 1 &&
                          ` (×${priceSuggestion.weekendMultiplier})`}
                      </span>
                      {manualPrice !== null &&
                        String(priceSuggestion.totalPrice) !== totalPriceStr && (
                          <button
                            type="button"
                            onClick={() => setManualPrice(null)}
                            className="text-[#8f6c22] hover:underline font-semibold shrink-0 cursor-pointer"
                          >
                            Áp dụng
                          </button>
                        )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-[#cba858] px-5 py-2 text-sm font-semibold text-[#171310] hover:bg-[#d8b86a] transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{loading ? 'Đang tạo đơn...' : 'Tạo đặt phòng'}</span>
              </button>
            </div>
          </form>
        ) : (
          /* ==================== TAB 2: KHÓA LỊCH PHÒNG ==================== */
          <form
            onSubmit={handleBlockSubmit}
            className="overflow-y-auto flex-1 p-5 space-y-5 bg-[#FDFBF7]"
          >
            {blockError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {blockError}
              </div>
            )}

            {blockConflicts.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    Khung giờ này đang có {blockConflicts.length} đơn đặt phòng
                  </span>
                </div>
                <ul className="space-y-1 pl-6 list-disc text-amber-900/90">
                  {blockConflicts.map((c, idx) => (
                    <li key={idx}>
                      <span className="font-semibold">{c.label}</span>{' '}
                      <span className="font-mono text-[11px]">({c.range})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-xl border border-stone-200/80 bg-white p-4 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100">
                <span className="text-xs font-medium text-stone-500">
                  Phòng cần khóa
                </span>
                <span className="rounded-lg bg-[#171310] px-2.5 py-1 text-xs font-semibold text-[#e3c882]">
                  {room.name}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Bắt đầu khóa (Giờ VN) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={blockStartAt}
                    onChange={(e) => setBlockStartAt(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Kết thúc khóa (Giờ VN) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    min={blockStartAt}
                    value={blockEndAt}
                    onChange={(e) => setBlockEndAt(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-stone-600">
                  Lý do khóa nhanh
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_BLOCK_REASONS.map((preset) => {
                    const active = blockReason === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setBlockReason(active ? '' : preset)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[#171310] bg-[#171310] text-[#e3c882]'
                            : 'border-stone-200 bg-[#FDFBF7] text-stone-700 hover:border-[#cba858]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Ghi chú chi tiết
                </label>
                <input
                  type="text"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="VD: Sửa điều hòa, dọn sâu, giữ phòng nội bộ..."
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={blockLoading}
                className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={blockLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-[#171310] px-5 py-2 text-sm font-semibold text-[#e3c882] hover:bg-[#2C261F] transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
              >
                {blockLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4 text-[#cba858]" />
                )}
                <span>{blockLoading ? 'Đang khóa lịch...' : 'Xác nhận khóa lịch'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function CreateBookingModal({
  isOpen,
  onClose,
  room,
  initialDateStr,
  initialHour,
}: Props) {
  if (!isOpen || !room || !initialDateStr) return null;

  return (
    <CreateBookingModalContent
      key={`${room.id}-${initialDateStr}-${initialHour ?? 'day'}`}
      onClose={onClose}
      room={room}
      initialDateStr={initialDateStr}
      initialHour={initialHour}
    />
  );
}
