'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Loader2,
  Phone,
  Save,
  StickyNote,
  User,
  X,
} from 'lucide-react';
import {
  moveBookingRoom,
  quickUpdateBooking,
  updateBookingTimes,
} from '../../dayladau.actions';
import {
  VIETNAM_OFFSET,
  formatVietnamDateTime,
  getPackageLabel,
  getVietnamDateParts,
  isHoldExpired,
  normalizeBookingType,
} from '@/lib/booking';
import {
  getSourceStyle,
  type CalendarMoveRoomOption,
} from './CalendarGrid';

export type BookingDetailsGuest = {
  id?: string;
  firstName: string;
  lastName: string;
  phone: string;
  email?: string | null;
};

export type BookingDetailsItem = {
  id: string;
  roomId: string;
  bookingType?: string;
  checkIn: string | Date;
  checkOut: string | Date;
  totalPrice: number;
  specialReq?: string | null;
  paymentStatus: string;
  status: string;
  source?: string | null;
  expiresAt?: string | Date | null;
  note?: string | null;
  externalSource?: string | null;
  externalId?: string | null;
  externalMeta?: Record<string, unknown> | null;
  createdAt: string | Date;
  guest: BookingDetailsGuest;
};

export type BookingDetailsRoom = {
  id?: string;
  name: string;
  propertyName?: string;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  booking: BookingDetailsItem | null;
  room: BookingDetailsRoom | null;
  allRooms?: CalendarMoveRoomOption[];
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  CHECKED_IN: 'Đã check-in',
  CHECKED_OUT: 'Đã check-out',
  CANCELLED: 'Đã hủy',
  NO_SHOW: 'Khách không đến',
};

const STATUS_BADGE_CLASSES: Record<string, string> = {
  CONFIRMED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  CHECKED_IN: 'bg-sky-100 text-sky-800 border-sky-200',
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  CHECKED_OUT: 'bg-stone-200 text-stone-700 border-stone-300',
  CANCELLED: 'bg-rose-100 text-rose-800 border-rose-200',
  NO_SHOW: 'bg-purple-100 text-purple-800 border-purple-200',
};

const PAYMENT_OPTIONS: Array<{ value: string; label: string; activeCls: string }> = [
  {
    value: 'UNPAID',
    label: 'Chưa TT',
    activeCls: 'bg-rose-600 text-white border-rose-600',
  },
  {
    value: 'PARTIAL',
    label: '1 phần',
    activeCls: 'bg-amber-500 text-[#171310] border-amber-500',
  },
  {
    value: 'PAID',
    label: 'Đã TT',
    activeCls: 'bg-emerald-600 text-white border-emerald-600',
  },
];

const QUICK_STATUS_BUTTONS: Array<{
  value: string;
  label: string;
  tone: 'default' | 'muted' | 'danger';
}> = [
  { value: 'CONFIRMED', label: 'Xác nhận', tone: 'default' },
  { value: 'CHECKED_IN', label: 'Check-in', tone: 'default' },
  { value: 'CHECKED_OUT', label: 'Check-out', tone: 'default' },
  { value: 'NO_SHOW', label: 'Khách không đến', tone: 'muted' },
  { value: 'CANCELLED', label: 'Hủy đơn', tone: 'danger' },
];

function toVnDateTimeLocalValue(value: string | Date): string {
  const parts = getVietnamDateParts(new Date(value));
  return `${parts.dateStr}T${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

function formatHoldTime(expiresAt: string | Date): string {
  const parts = getVietnamDateParts(new Date(expiresAt));
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

function computeVnNights(
  checkInValue: string | Date,
  checkOutValue: string | Date
): number {
  const inDate = getVietnamDateParts(new Date(checkInValue)).dateStr;
  const outDate = getVietnamDateParts(new Date(checkOutValue)).dateStr;
  const inUtc = Date.parse(`${inDate}T00:00:00Z`);
  const outUtc = Date.parse(`${outDate}T00:00:00Z`);
  return Math.max(1, Math.round((outUtc - inUtc) / 86_400_000));
}

function BookingDetailsModalContent({
  onClose,
  booking,
  room,
  allRooms,
}: {
  onClose: () => void;
  booking: BookingDetailsItem;
  room: BookingDetailsRoom;
  allRooms: CalendarMoveRoomOption[];
}) {
  const router = useRouter();

  const [targetRoomId, setTargetRoomId] = useState<string>(booking.roomId);
  const [showTimeEditor, setShowTimeEditor] = useState<boolean>(false);
  const [startLocal, setStartLocal] = useState<string>(() =>
    toVnDateTimeLocalValue(booking.checkIn)
  );
  const [endLocal, setEndLocal] = useState<string>(() =>
    toVnDateTimeLocalValue(booking.checkOut)
  );
  const [noteDraft, setNoteDraft] = useState<string>(
    booking.note ?? booking.specialReq ?? ''
  );
  const [confirmCancel, setConfirmCancel] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const groupedRooms = useMemo(() => {
    const map = new Map<string, { propertyName: string; rooms: CalendarMoveRoomOption[] }>();
    for (const r of allRooms) {
      const entry = map.get(r.propertyId);
      if (entry) {
        entry.rooms.push(r);
      } else {
        map.set(r.propertyId, { propertyName: r.propertyName, rooms: [r] });
      }
    }
    return Array.from(map.entries()).map(([propertyId, value]) => ({
      propertyId,
      propertyName: value.propertyName,
      rooms: value.rooms,
    }));
  }, [allRooms]);

  const checkInDate = new Date(booking.checkIn);
  const checkOutDate = new Date(booking.checkOut);
  const bookingType = normalizeBookingType(booking.bookingType ?? 'DAILY');
  const packageLabel = getPackageLabel(bookingType, 'vi');
  const nights = computeVnNights(booking.checkIn, booking.checkOut);
  const expired = isHoldExpired(booking);
  const sourceStyle = getSourceStyle(booking.source || 'WEBSITE');

  const meta = booking.externalMeta ?? {};
  const confirmationCode =
    typeof meta.confirmationCode === 'string' && meta.confirmationCode.trim()
      ? meta.confirmationCode.trim()
      : null;
  const saleName =
    typeof meta.saleName === 'string' && meta.saleName.trim()
      ? meta.saleName.trim()
      : null;
  const numberOfGuests =
    typeof meta.numberOfGuests === 'number' && meta.numberOfGuests > 0
      ? meta.numberOfGuests
      : null;

  const isDummyPhone =
    !booking.guest.phone ||
    booking.guest.phone.trim().toLowerCase().startsWith('dld_');
  const displayPhone = isDummyPhone ? 'Chưa có SĐT' : booking.guest.phone;
  const rawEmail = booking.guest.email?.trim() ?? '';
  const displayEmail =
    rawEmail &&
    !rawEmail.toLowerCase().endsWith('@noemail.com') &&
    !rawEmail.toLowerCase().startsWith('dld_')
      ? rawEmail
      : null;
  const guestName =
    `${booking.guest.lastName} ${booking.guest.firstName}`.trim();

  async function handleMoveRoom() {
    if (!targetRoomId || targetRoomId === booking.roomId) return;
    setBusyAction('move');
    setFeedback(null);
    try {
      const res = await moveBookingRoom(booking.id, targetRoomId);
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: res.error || 'Không thể đổi phòng.',
        });
        return;
      }
      setFeedback({ type: 'success', message: 'Đã đổi phòng thành công.' });
      router.refresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Lỗi khi đổi phòng.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUpdateTimes(e: React.FormEvent) {
    e.preventDefault();
    if (!startLocal || !endLocal) {
      setFeedback({
        type: 'error',
        message: 'Vui lòng nhập đầy đủ giờ nhận và giờ trả phòng.',
      });
      return;
    }

    const startDt = new Date(`${startLocal}:00${VIETNAM_OFFSET}`);
    const endDt = new Date(`${endLocal}:00${VIETNAM_OFFSET}`);
    if (
      Number.isNaN(startDt.getTime()) ||
      Number.isNaN(endDt.getTime()) ||
      endDt.getTime() <= startDt.getTime()
    ) {
      setFeedback({
        type: 'error',
        message: 'Thời điểm trả phòng phải sau thời điểm nhận phòng.',
      });
      return;
    }

    setBusyAction('times');
    setFeedback(null);
    try {
      const res = await updateBookingTimes(
        booking.id,
        startDt.toISOString(),
        endDt.toISOString()
      );
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: res.error || 'Không thể cập nhật thời gian lưu trú.',
        });
        return;
      }
      setShowTimeEditor(false);
      setFeedback({
        type: 'success',
        message: 'Đã cập nhật giờ nhận/trả phòng.',
      });
      router.refresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Lỗi khi cập nhật thời gian.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleQuickStatus(nextStatus: string) {
    if (nextStatus === booking.status) return;
    if (nextStatus === 'CANCELLED' && !confirmCancel) {
      setConfirmCancel(true);
      return;
    }
    setConfirmCancel(false);
    setBusyAction(`status:${nextStatus}`);
    setFeedback(null);
    try {
      const res = await quickUpdateBooking(booking.id, { status: nextStatus });
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: res.error || 'Không thể cập nhật trạng thái đơn.',
        });
        return;
      }
      setFeedback({
        type: 'success',
        message: `Đã chuyển trạng thái sang "${STATUS_LABELS[nextStatus] || nextStatus}".`,
      });
      router.refresh();
      if (nextStatus === 'CANCELLED') {
        onClose();
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Lỗi khi cập nhật trạng thái.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleQuickPayment(nextPayment: string) {
    if (nextPayment === booking.paymentStatus) return;
    setBusyAction(`payment:${nextPayment}`);
    setFeedback(null);
    try {
      const res = await quickUpdateBooking(booking.id, {
        paymentStatus: nextPayment,
      });
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: res.error || 'Không thể cập nhật thanh toán.',
        });
        return;
      }
      const label =
        PAYMENT_OPTIONS.find((p) => p.value === nextPayment)?.label ?? nextPayment;
      setFeedback({
        type: 'success',
        message: `Đã cập nhật thanh toán: ${label}.`,
      });
      router.refresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Lỗi khi cập nhật thanh toán.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveNote() {
    setBusyAction('note');
    setFeedback(null);
    try {
      const res = await quickUpdateBooking(booking.id, {
        note: noteDraft.trim() ? noteDraft.trim() : null,
      });
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: res.error || 'Không thể lưu ghi chú.',
        });
        return;
      }
      setFeedback({ type: 'success', message: 'Đã lưu ghi chú đơn.' });
      router.refresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Lỗi khi lưu ghi chú.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  const isBusy = busyAction !== null;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isBusy, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171310]/60 backdrop-blur-xs p-4"
      onClick={() => !isBusy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-xl max-h-[92vh] rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Warm Luxury Espresso Header */}
        <div className="bg-[#171310] text-[#FDFBF7] px-5 py-4 flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  STATUS_BADGE_CLASSES[booking.status] ??
                  'bg-stone-100 text-stone-700 border-stone-200'
                }`}
              >
                {STATUS_LABELS[booking.status] || booking.status}
              </span>

              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: sourceStyle.bg,
                  color: sourceStyle.text,
                }}
              >
                {sourceStyle.label}
              </span>

              {booking.externalSource === 'DAYLADAU' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#2f9792]/25 border border-[#2f9792]/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#9be7e3]">
                  Dayladau Sync
                </span>
              )}

              {confirmationCode && (
                <span className="rounded-full bg-[#cba858]/20 border border-[#cba858]/40 px-2 py-0.5 text-[11px] font-mono font-semibold text-[#e3c882]">
                  {confirmationCode}
                </span>
              )}

              {booking.status === 'PENDING' && expired && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-400/50 px-2 py-0.5 text-[11px] font-semibold text-rose-200">
                  <Clock className="h-3 w-3" />
                  Hết hạn giữ chỗ
                </span>
              )}
              {booking.status === 'PENDING' && !expired && booking.expiresAt && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/25 border border-amber-300/60 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                  <Clock className="h-3 w-3" />
                  Giữ đến {formatHoldTime(booking.expiresAt)}
                </span>
              )}
            </div>

            <div className="flex items-baseline gap-2 min-w-0">
              <h2 className="text-lg font-heading font-semibold text-[#FDFBF7] truncate">
                {room.name}
                {room.propertyName ? (
                  <span className="text-sm font-sans font-normal text-[#FDFBF7]/70">
                    {' '}
                    · {room.propertyName}
                  </span>
                ) : null}
              </h2>
              <span className="text-xs font-mono text-[#FDFBF7]/55 shrink-0">
                #{booking.id.slice(-8)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#FDFBF7]/70 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1 p-5 space-y-4 bg-[#FDFBF7]">
          {/* Inline Mutation Feedback */}
          {feedback && (
            <div
              role="status"
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Guest & Financial Card */}
          <div className="rounded-xl border border-stone-200/80 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-[#cba858]" />
                Khách hàng
              </div>
              <p className="text-sm font-bold text-[#171310]">{guestName}</p>
              <div className="flex items-center gap-1.5 text-xs">
                <Phone className="h-3.5 w-3.5 text-stone-400" />
                {isDummyPhone ? (
                  <span className="text-stone-400 italic">{displayPhone}</span>
                ) : (
                  <a
                    href={`tel:${displayPhone}`}
                    className="font-mono font-medium text-[#171310] hover:text-[#9c7827] underline decoration-stone-300"
                  >
                    {displayPhone}
                  </a>
                )}
              </div>
              {displayEmail && (
                <p className="text-xs text-stone-500 truncate">{displayEmail}</p>
              )}
              {(numberOfGuests || saleName) && (
                <p className="text-[11px] text-stone-500">
                  {numberOfGuests ? `${numberOfGuests} khách` : ''}
                  {numberOfGuests && saleName ? ' · ' : ''}
                  {saleName ? `Sale: ${saleName}` : ''}
                </p>
              )}
            </div>

            <div className="space-y-1.5 sm:border-l sm:border-stone-100 sm:pl-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                <CreditCard className="h-3.5 w-3.5 text-[#cba858]" />
                Tổng tiền & Thanh toán
              </div>
              <p className="text-lg font-bold text-[#171310] tabular-nums">
                {new Intl.NumberFormat('vi-VN', {
                  style: 'currency',
                  currency: 'VND',
                }).format(booking.totalPrice)}
              </p>
              {/* Payment Quick Pills */}
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {PAYMENT_OPTIONS.map((opt) => {
                  const isActive = booking.paymentStatus === opt.value;
                  const loadingThis = busyAction === `payment:${opt.value}`;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickPayment(opt.value)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-60 ${
                        isActive
                          ? opt.activeCls
                          : 'border-stone-200 bg-[#FDFBF7] text-stone-600 hover:border-[#cba858]'
                      }`}
                    >
                      {loadingThis && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Stay Time + Collapsible Inline Time Editor */}
          <div className="rounded-xl border border-stone-200/80 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#cba858]" />
                Thời gian lưu trú (Giờ VN)
              </div>
              <button
                type="button"
                onClick={() => setShowTimeEditor((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-[#FDFBF7] px-2.5 py-1 text-xs font-semibold text-[#171310] hover:border-[#cba858] transition-colors cursor-pointer"
              >
                <Clock className="h-3.5 w-3.5 text-[#cba858]" />
                <span>Sửa giờ nhận/trả</span>
                {showTimeEditor ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-[#FDFBF7] border border-stone-100 p-2.5">
                <span className="text-stone-500 block">Nhận phòng</span>
                <span className="font-mono font-semibold text-[#171310] text-sm">
                  {formatVietnamDateTime(checkInDate, 'vi')}
                </span>
              </div>
              <div className="rounded-lg bg-[#FDFBF7] border border-stone-100 p-2.5">
                <span className="text-stone-500 block">Trả phòng</span>
                <span className="font-mono font-semibold text-[#171310] text-sm">
                  {formatVietnamDateTime(checkOutDate, 'vi')}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-stone-600">
              <span>
                Gói: <strong className="text-[#171310]">{packageLabel}</strong>
              </span>
              {bookingType === 'DAILY' && (
                <span className="rounded-full bg-[#cba858]/20 px-2.5 py-0.5 font-semibold text-[#7d5e1c]">
                  {nights} đêm
                </span>
              )}
            </div>

            {/* Collapsible Inline VN Time Form */}
            {showTimeEditor && (
              <form
                onSubmit={handleUpdateTimes}
                className="pt-3 border-t border-stone-100 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      Nhận phòng mới (Giờ VN)
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={startLocal}
                      onChange={(e) => setStartLocal(e.target.value)}
                      className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      Trả phòng mới (Giờ VN)
                    </label>
                    <input
                      type="datetime-local"
                      required
                      min={startLocal}
                      value={endLocal}
                      onChange={(e) => setEndLocal(e.target.value)}
                      className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setShowTimeEditor(false)}
                    className="rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#cba858] px-3.5 py-1.5 text-xs font-semibold text-[#171310] hover:bg-[#d8b86a] disabled:opacity-60 cursor-pointer"
                  >
                    {busyAction === 'times' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>Lưu giờ mới</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Quick Move Room */}
          {allRooms.length > 0 && (
            <div className="rounded-xl border border-stone-200/80 bg-white p-4 space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                <ArrowRightLeft className="h-3.5 w-3.5 text-[#cba858]" />
                Đổi phòng
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={targetRoomId}
                  onChange={(e) => setTargetRoomId(e.target.value)}
                  disabled={isBusy}
                  className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs sm:text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                >
                  {groupedRooms.map((group) => (
                    <optgroup key={group.propertyId} label={group.propertyName}>
                      {group.rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                          {r.id === booking.roomId ? ' (Hiện tại)' : ''}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isBusy || targetRoomId === booking.roomId}
                  onClick={handleMoveRoom}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#171310] px-3.5 py-2 text-xs font-semibold text-[#e3c882] hover:bg-[#2C261F] transition-colors disabled:opacity-45 cursor-pointer"
                >
                  {busyAction === 'move' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ArrowRightLeft className="h-3.5 w-3.5 text-[#cba858]" />
                  )}
                  <span>Đổi phòng</span>
                </button>
              </div>
            </div>
          )}

          {/* Quick Status Actions */}
          <div className="rounded-xl border border-stone-200/80 bg-white p-4 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Trạng thái đơn
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {QUICK_STATUS_BUTTONS.map((btn) => {
                const isCurrent = booking.status === btn.value;
                const loadingThis = busyAction === `status:${btn.value}`;
                const isCancelConfirm =
                  btn.value === 'CANCELLED' && confirmCancel;

                return (
                  <button
                    key={btn.value}
                    type="button"
                    disabled={isBusy || isCurrent}
                    onClick={() => handleQuickStatus(btn.value)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer disabled:cursor-default ${
                      isCurrent
                        ? 'border-[#171310] bg-[#171310] text-[#e3c882]'
                        : isCancelConfirm
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : btn.tone === 'danger'
                            ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : btn.tone === 'muted'
                              ? 'border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100'
                              : 'border-stone-200 bg-[#FDFBF7] text-[#171310] hover:border-[#cba858] hover:bg-[#cba858]/15'
                    }`}
                  >
                    {loadingThis && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{isCancelConfirm ? 'Xác nhận hủy?' : btn.label}</span>
                  </button>
                );
              })}
            </div>
            {booking.status === 'CHECKED_IN' && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded-lg px-3 py-1.5">
                Lưu ý: Check-out sẽ tự động chuyển phòng sang trạng thái{' '}
                <strong>Đang dọn dẹp (Housekeeping)</strong>.
              </p>
            )}
            {confirmCancel && (
              <div className="flex items-center justify-between rounded-lg bg-rose-50 border border-rose-200 px-3 py-1.5 text-[11px] text-rose-800">
                <span>Bấm lại &quot;Xác nhận hủy?&quot; để hủy đơn này.</span>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="font-semibold underline cursor-pointer"
                >
                  Thôi
                </button>
              </div>
            )}
          </div>

          {/* Editable Note */}
          <div className="rounded-xl border border-stone-200/80 bg-white p-4 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
              <StickyNote className="h-3.5 w-3.5 text-[#cba858]" />
              Ghi chú nội bộ
            </div>
            <textarea
              rows={2}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Thêm ghi chú nhận phòng, công nợ, yêu cầu khách..."
              className="w-full rounded-xl border border-stone-200 bg-[#FDFBF7] px-3 py-2 text-xs sm:text-sm text-[#171310] focus:border-[#cba858] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-stone-400">
                Tạo lúc: {formatVietnamDateTime(new Date(booking.createdAt), 'vi')}
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleSaveNote}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#cba858] px-3.5 py-1.5 text-xs font-semibold text-[#171310] hover:bg-[#d8b86a] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busyAction === 'note' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>Lưu ghi chú</span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-stone-200 bg-white flex justify-end shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="rounded-xl border border-stone-200 bg-stone-50 px-5 py-2 text-xs sm:text-sm font-semibold text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BookingDetailsModal({
  isOpen,
  onClose,
  booking,
  room,
  allRooms = [],
}: Props) {
  if (!isOpen || !booking || !room) return null;

  return (
    <BookingDetailsModalContent
      key={booking.id}
      onClose={onClose}
      booking={booking}
      room={room}
      allRooms={allRooms}
    />
  );
}
