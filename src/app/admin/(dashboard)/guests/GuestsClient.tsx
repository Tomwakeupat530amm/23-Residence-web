'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Mail,
  MessageCircle,
  Phone,
  Search,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  buildZaloUrl,
  formatVietnamDate,
  formatVietnamDateTime,
  getPackageLabel,
} from '@/lib/booking';

export type GuestBookingItem = {
  id: string;
  bookingType: string;
  checkIn: string;
  checkOut: string;
  totalPrice: number;
  status: string;
  paymentStatus: string;
  source: string;
  specialReq: string | null;
  createdAt: string;
  roomName: string;
  propertyName: string;
};

export type GuestCRMItem = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  country: string | null;
  totalStays: number;
  totalBookings: number;
  totalSpent: number;
  createdAt: string;
  bookings: GuestBookingItem[];
};

type Props = {
  guests: GuestCRMItem[];
};

const renderBookingStatus = (status: string) => {
  switch (status) {
    case 'PENDING':
      return (
        <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-amber-100 text-amber-800">
          Chờ xác nhận
        </span>
      );
    case 'CONFIRMED':
      return (
        <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-blue-100 text-blue-800">
          Đã xác nhận
        </span>
      );
    case 'CHECKED_IN':
      return (
        <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-green-100 text-green-800">
          Đã check-in
        </span>
      );
    case 'CHECKED_OUT':
      return (
        <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-gray-100 text-gray-800">
          Đã check-out
        </span>
      );
    case 'CANCELLED':
      return (
        <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-red-100 text-red-800">
          Đã hủy
        </span>
      );
    case 'NO_SHOW':
      return (
        <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-purple-100 text-purple-800">
          No-show
        </span>
      );
    default:
      return (
        <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-gray-100 text-gray-800">
          {status}
        </span>
      );
  }
};

const renderPaymentBadge = (status: string) => {
  switch (status) {
    case 'UNPAID':
      return (
        <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-red-50 text-red-700 border border-red-200">
          Chưa thanh toán
        </span>
      );
    case 'PARTIAL':
      return (
        <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-blue-50 text-blue-700 border border-blue-200">
          Đã cọc
        </span>
      );
    case 'PAID':
      return (
        <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-green-50 text-green-700 border border-green-200">
          Đã thanh toán đủ
        </span>
      );
    default:
      return (
        <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-gray-50 text-gray-700 border border-gray-200">
          {status}
        </span>
      );
  }
};

export default function GuestsClient({ guests }: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGuest, setSelectedGuest] = useState<GuestCRMItem | null>(null);

  useEffect(() => {
    if (!selectedGuest) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedGuest(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedGuest]);

  const summary = useMemo(() => {
    const totalGuests = guests.length;
    const returningGuests = guests.filter((g) => g.totalBookings >= 2).length;
    const totalRevenue = guests.reduce((sum, g) => sum + g.totalSpent, 0);
    return { totalGuests, returningGuests, totalRevenue };
  }, [guests]);

  const filteredGuests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return guests;
    const digitsOnly = q.replace(/\D/g, '');
    return guests.filter((g) => {
      const fullName = `${g.lastName} ${g.firstName}`.toLowerCase();
      const reverseName = `${g.firstName} ${g.lastName}`.toLowerCase();
      const email = g.email.toLowerCase();
      const phone = g.phone.toLowerCase();
      const phoneDigits = g.phone.replace(/\D/g, '');

      return (
        fullName.includes(q) ||
        reverseName.includes(q) ||
        email.includes(q) ||
        phone.includes(q) ||
        (digitsOnly.length > 0 && phoneDigits.includes(digitsOnly))
      );
    });
  }, [guests, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Compact Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white px-5 py-4 rounded-lg shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-2.5 rounded-lg bg-amber-50 text-primary-gold shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
              Tổng khách hàng
            </p>
            <p className="text-2xl font-bold text-gray-900">
              {summary.totalGuests.toLocaleString('vi-VN')}
            </p>
          </div>
        </div>

        <div className="bg-white px-5 py-4 rounded-lg shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
              Khách quay lại (&ge; 2 đơn)
            </p>
            <p className="text-2xl font-bold text-gray-900">
              {summary.returningGuests.toLocaleString('vi-VN')}
            </p>
          </div>
        </div>

        <div className="bg-white px-5 py-4 rounded-lg shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-2.5 rounded-lg bg-green-50 text-green-600 shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
              Tổng doanh thu
            </p>
            <p className="text-2xl font-bold text-primary-gold">
              {summary.totalRevenue.toLocaleString('vi-VN')} ₫
            </p>
          </div>
        </div>
      </div>

      {/* Search + Table Card */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-200 bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo họ tên, số điện thoại hoặc email..."
              className="w-full pl-9 pr-9 py-2 bg-white border border-gray-300 rounded-md text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-gold/40 focus:border-primary-gold"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <p className="text-xs text-gray-500">
            Hiển thị{' '}
            <span className="font-semibold text-gray-800">
              {filteredGuests.length}
            </span>{' '}
            / {guests.length} khách hàng
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 font-medium">Họ Tên</th>
                <th className="px-6 py-3 font-medium">Liên hệ</th>
                <th className="px-6 py-3 font-medium">Quốc tịch</th>
                <th className="px-6 py-3 font-medium">Đơn đặt &amp; Lưu trú</th>
                <th className="px-6 py-3 font-medium">Tổng chi tiêu</th>
                <th className="px-6 py-3 font-medium">Ngày tạo</th>
                <th className="px-6 py-3 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredGuests.map((g) => {
                const cleanPhone = g.phone.replace(/\s+/g, '');
                return (
                  <tr
                    key={g.id}
                    onClick={() => setSelectedGuest(g)}
                    className="hover:bg-gray-50 cursor-pointer transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900">
                        {g.lastName} {g.firstName}
                      </div>
                      {g.totalBookings >= 2 && (
                        <span className="inline-block mt-1 px-2 py-0.5 text-[11px] rounded-full font-medium bg-amber-50 text-amber-800 border border-amber-200">
                          Khách quen
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-gray-600">
                      <div className="text-gray-900">{g.email}</div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="text-xs text-gray-500 font-mono">
                          {g.phone}
                        </span>
                        {cleanPhone && (
                          <span
                            className="inline-flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <a
                              href={`tel:${cleanPhone}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                            >
                              <Phone className="w-3 h-3" />
                              Gọi
                            </a>
                            <a
                              href={buildZaloUrl(g.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 transition-colors"
                            >
                              <MessageCircle className="w-3 h-3" />
                              Zalo
                            </a>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-gray-500">
                      {g.country || '-'}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900">
                        {g.totalBookings} đơn đặt
                      </div>
                      <div className="text-xs text-gray-500">
                        {g.totalStays} lần lưu trú
                      </div>
                    </td>
                    <td className="px-6 py-4 font-semibold text-primary-gold whitespace-nowrap">
                      {g.totalSpent.toLocaleString('vi-VN')} ₫
                    </td>
                    <td className="px-6 py-4 text-gray-500 whitespace-nowrap">
                      {formatVietnamDate(new Date(g.createdAt), 'vi')}
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedGuest(g);
                        }}
                        className="text-primary-gold hover:underline text-sm font-medium"
                      >
                        Xem lịch sử
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredGuests.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-10 text-center text-gray-500"
                  >
                    {guests.length === 0
                      ? 'Chưa có dữ liệu khách hàng.'
                      : 'Không tìm thấy khách hàng phù hợp với từ khóa tìm kiếm.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right-Side Guest History Drawer */}
      {selectedGuest && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
          onClick={() => setSelectedGuest(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Lịch sử đặt phòng của khách hàng"
        >
          <div
            className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="px-6 py-4 border-b border-gray-200 bg-gray-50 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold text-gray-900">
                    {selectedGuest.lastName} {selectedGuest.firstName}
                  </h2>
                  {selectedGuest.totalBookings >= 2 && (
                    <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-amber-100 text-amber-800">
                      Khách quay lại
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Tạo hồ sơ:{' '}
                  {formatVietnamDate(new Date(selectedGuest.createdAt), 'vi')}
                  {selectedGuest.country
                    ? ` • Quốc tịch: ${selectedGuest.country}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGuest(null)}
                aria-label="Đóng bảng chi tiết"
                className="p-1.5 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-200/70 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Guest Contact & Quick Actions */}
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-100 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center gap-2 text-gray-700">
                      <Phone className="w-4 h-4 text-gray-400 shrink-0" />
                      <span className="font-mono font-medium text-gray-900">
                        {selectedGuest.phone}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-gray-700">
                      <Mail className="w-4 h-4 text-gray-400 shrink-0" />
                      <span className="break-all">{selectedGuest.email}</span>
                    </div>
                  </div>
                  {selectedGuest.phone.replace(/\s+/g, '') && (
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={`tel:${selectedGuest.phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Gọi ngay
                      </a>
                      <a
                        href={buildZaloUrl(selectedGuest.phone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-sky-600 text-white hover:bg-sky-700 transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Nhắn Zalo
                      </a>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-gray-200 text-center">
                  <div className="bg-white rounded-md py-2 px-2 border border-gray-100">
                    <p className="text-[11px] uppercase text-gray-500 font-medium">
                      Tổng đơn
                    </p>
                    <p className="text-base font-bold text-gray-900">
                      {selectedGuest.totalBookings}
                    </p>
                  </div>
                  <div className="bg-white rounded-md py-2 px-2 border border-gray-100">
                    <p className="text-[11px] uppercase text-gray-500 font-medium">
                      Lần lưu trú
                    </p>
                    <p className="text-base font-bold text-gray-900">
                      {selectedGuest.totalStays}
                    </p>
                  </div>
                  <div className="bg-white rounded-md py-2 px-2 border border-gray-100">
                    <p className="text-[11px] uppercase text-gray-500 font-medium">
                      Tổng chi tiêu
                    </p>
                    <p className="text-base font-bold text-primary-gold">
                      {selectedGuest.totalSpent.toLocaleString('vi-VN')} ₫
                    </p>
                  </div>
                </div>
              </div>

              {/* Bookings List */}
              <div>
                <h3 className="text-sm font-semibold text-gray-800 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-primary-gold" />
                  Lịch sử đặt phòng ({selectedGuest.bookings.length})
                </h3>

                {selectedGuest.bookings.length === 0 ? (
                  <div className="text-center py-10 bg-gray-50 rounded-lg border border-dashed border-gray-200 text-sm text-gray-500">
                    Khách hàng chưa có đơn đặt phòng nào.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedGuest.bookings.map((b) => (
                      <div
                        key={b.id}
                        className="rounded-lg border border-gray-200 p-4 hover:border-primary-gold/50 transition-colors bg-white space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-semibold text-gray-900 bg-gray-100 px-2 py-0.5 rounded">
                                #{b.id.slice(0, 8)}
                              </span>
                              <span className="inline-block px-2 py-0.5 text-[11px] rounded bg-amber-50 text-amber-900 border border-amber-200/70 font-medium">
                                {getPackageLabel(b.bookingType || 'DAILY', 'vi')}
                              </span>
                            </div>
                            <p className="font-semibold text-gray-900 mt-1.5">
                              {b.roomName}
                            </p>
                            <p className="text-xs text-gray-500">
                              {b.propertyName}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-bold text-primary-gold">
                              {b.totalPrice.toLocaleString('vi-VN')} ₫
                            </p>
                            <p className="text-[11px] text-gray-400 mt-0.5">
                              Đặt ngày{' '}
                              {formatVietnamDate(new Date(b.createdAt), 'vi')}
                            </p>
                          </div>
                        </div>

                        <div className="text-xs text-gray-700 bg-gray-50 rounded px-3 py-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-medium text-gray-900">
                            {formatVietnamDateTime(new Date(b.checkIn), 'vi')}
                          </span>
                          <span className="text-gray-400">➔</span>
                          <span className="font-medium text-gray-900">
                            {formatVietnamDateTime(new Date(b.checkOut), 'vi')}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {renderBookingStatus(b.status)}
                            {renderPaymentBadge(b.paymentStatus)}
                          </div>
                          <span className="text-[11px] text-gray-400 uppercase">
                            Nguồn: {b.source}
                          </span>
                        </div>

                        {b.specialReq && (
                          <p className="text-xs text-gray-600 bg-amber-50/50 border border-amber-100 rounded px-2.5 py-1.5">
                            <span className="font-medium text-gray-700">
                              Ghi chú:
                            </span>{' '}
                            {b.specialReq}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
