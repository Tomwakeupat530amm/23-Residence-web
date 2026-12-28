'use client';

import React from 'react';
import { differenceInDays, startOfDay } from 'date-fns';
import { X, Calendar, User, CreditCard, Activity, CheckCircle, Info, Clock } from 'lucide-react';
import {
  formatVietnamDateTime,
  getPackageLabel,
  getVietnamDateParts,
  isHoldExpired,
  normalizeBookingType,
} from '@/lib/booking';

type Guest = {
  firstName: string;
  lastName: string;
};

type Room = {
  id: string;
  name: string;
  price: number;
};

type Booking = {
  id: string;
  checkIn: Date | string;
  checkOut: Date | string;
  status: string;
  paymentStatus: string;
  source: string;
  totalPrice: number;
  bookingType?: string | null;
  expiresAt?: Date | string | null;
  guest: Guest;
  createdAt?: Date | string;
  updatedAt?: Date | string;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  booking: Booking | null;
  room: Room | null;
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  CHECKED_IN: 'Đã check-in',
  CHECKED_OUT: 'Đã check-out',
  CANCELLED: 'Đã hủy',
  NO_SHOW: 'No-show'
};

const PAYMENT_LABELS: Record<string, string> = {
  UNPAID: 'Chưa thanh toán',
  PARTIAL: 'Thanh toán 1 phần',
  PAID: 'Đã tất toán'
};

const STATUS_COLORS: Record<string, string> = {
  CONFIRMED: 'bg-green-100 text-green-700',
  CHECKED_IN: 'bg-green-100 text-green-700',
  PENDING: 'bg-amber-100 text-amber-700',
  CANCELLED: 'bg-gray-100 text-gray-700',
  CHECKED_OUT: 'bg-gray-100 text-gray-700',
  NO_SHOW: 'bg-gray-100 text-gray-700',
};

const PAYMENT_COLORS: Record<string, string> = {
  PAID: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  PARTIAL: 'bg-orange-100 text-orange-800 border-orange-200',
  UNPAID: 'bg-red-100 text-red-800 border-red-200',
};

function formatHoldTime(expiresAt: Date | string): string {
  const parts = getVietnamDateParts(new Date(expiresAt));
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

export default function BookingDetailsModal({ isOpen, onClose, booking, room }: Props) {
  if (!isOpen || !booking || !room) return null;

  const checkIn = new Date(booking.checkIn);
  const checkOut = new Date(booking.checkOut);
  const bookingType = normalizeBookingType(booking.bookingType);
  const packageLabel = getPackageLabel(bookingType, 'vi');
  const nights = Math.max(1, differenceInDays(startOfDay(checkOut), startOfDay(checkIn)));
  const expired = isHoldExpired(booking);

  const statusText = STATUS_LABELS[booking.status] || booking.status;
  const paymentText = PAYMENT_LABELS[booking.paymentStatus] || booking.paymentStatus;

  const statusColor = STATUS_COLORS[booking.status] || 'bg-gray-100 text-gray-700';
  const paymentColor = PAYMENT_COLORS[booking.paymentStatus] || 'bg-gray-100 text-gray-800 border-gray-200';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50">
          <h2 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
            <Info className="w-5 h-5 text-indigo-500" />
            Chi tiết đơn
          </h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-200 text-gray-500 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-6">
          {/* Status Header */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center flex-wrap gap-2">
              <span className={`px-2.5 py-1 text-xs font-semibold rounded-full flex items-center gap-1 ${statusColor}`}>
                <CheckCircle className="w-3.5 h-3.5" />
                {statusText}
              </span>
              {booking.status === 'PENDING' && expired && (
                <span className="px-2.5 py-1 text-xs font-semibold rounded-full flex items-center gap-1 bg-red-50 text-red-700 border border-red-200">
                  <Clock className="w-3.5 h-3.5" />
                  Hết hạn giữ chỗ
                </span>
              )}
              {booking.status === 'PENDING' && !expired && booking.expiresAt && (
                <span className="px-2.5 py-1 text-xs font-semibold rounded-full flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200">
                  <Clock className="w-3.5 h-3.5" />
                  Giữ đến {formatHoldTime(booking.expiresAt)}
                </span>
              )}
              <span className="px-2 py-0.5 text-xs font-medium rounded bg-amber-50 text-amber-900 border border-amber-200/70">
                {packageLabel}
              </span>
              <span className="text-xs font-medium text-gray-500 uppercase">
                #{booking.id.slice(-8)}
              </span>
            </div>
            <h3 className="text-xl font-bold text-gray-900">{room.name}</h3>
          </div>

          {/* Stay Time */}
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
            <h4 className="text-xs font-bold text-gray-500 uppercase mb-3 flex items-center gap-1.5">
              <Calendar className="w-4 h-4" /> THỜI GIAN LƯU TRÚ (GIỜ VN)
            </h4>
            <div className="grid grid-cols-2 gap-4 relative">
              <div>
                <p className="text-sm text-gray-500">Check-in</p>
                <p className="font-semibold text-gray-900 text-sm">{formatVietnamDateTime(checkIn, 'vi')}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Check-out</p>
                <p className="font-semibold text-gray-900 text-sm">{formatVietnamDateTime(checkOut, 'vi')}</p>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-gray-200 flex items-center justify-between gap-2 text-sm">
              <p className="font-medium text-gray-700">
                Gói: <span className="text-gray-900 font-semibold">{packageLabel}</span>
              </p>
              {bookingType === 'DAILY' && (
                <p className="font-medium text-gray-700">
                  <span className="text-indigo-600 font-bold">{nights} đêm</span>
                </p>
              )}
            </div>
          </div>

          {/* Customer Info */}
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
            <h4 className="text-xs font-bold text-gray-500 uppercase mb-3 flex items-center gap-1.5">
              <User className="w-4 h-4" /> THÔNG TIN KHÁCH HÀNG
            </h4>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-500">Tên khách</span>
                <span className="font-medium text-gray-900">{booking.guest.lastName} {booking.guest.firstName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-500">Kênh bán (Source)</span>
                <span className="text-sm font-semibold bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                  {booking.source}
                </span>
              </div>
            </div>
          </div>

          {/* Financial Summary */}
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
            <h4 className="text-xs font-bold text-gray-500 uppercase mb-3 flex items-center gap-1.5">
              <CreditCard className="w-4 h-4" /> TÓM TẮT TÀI CHÍNH
            </h4>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-500">Phải thanh toán</span>
                <span className="font-bold text-lg text-gray-900">
                  {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(booking.totalPrice)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-500">Trạng thái</span>
                <span className={`px-2 py-1 text-xs font-semibold rounded border ${paymentColor}`}>
                  {paymentText}
                </span>
              </div>
            </div>
          </div>

          {/* Logs */}
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
            <h4 className="text-xs font-bold text-gray-500 uppercase mb-3 flex items-center gap-1.5">
              <Activity className="w-4 h-4" /> LỊCH SỬ CẬP NHẬT
            </h4>
            <div className="space-y-1.5 text-xs text-gray-500">
              <p>Khởi tạo: {booking.createdAt ? formatVietnamDateTime(new Date(booking.createdAt), 'vi') : 'N/A'}</p>
              <p>Lần cuối: {booking.updatedAt ? formatVietnamDateTime(new Date(booking.updatedAt), 'vi') : 'N/A'}</p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100 bg-white">
          <button
            onClick={onClose}
            className="w-full py-2.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded-lg transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
