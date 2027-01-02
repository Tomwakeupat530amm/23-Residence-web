'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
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
  totalCount: number;
  currentPage: number;
  pageSize: number;
  totalRevenue: number;
};

const renderBookingStatus = (status: string) => {
  switch (status) {
    case 'PENDING':
      return (
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
          Chờ xác nhận
        </span>
      );
    case 'CONFIRMED':
      return (
        <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800">
          Đã xác nhận
        </span>
      );
    case 'CHECKED_IN':
      return (
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
          Đã check-in
        </span>
      );
    case 'CHECKED_OUT':
      return (
        <span className="rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700">
          Đã check-out
        </span>
      );
    case 'CANCELLED':
      return (
        <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800">
          Đã hủy
        </span>
      );
    case 'NO_SHOW':
      return (
        <span className="rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-800">
          No-show
        </span>
      );
    default:
      return (
        <span className="rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700">
          {status}
        </span>
      );
  }
};

const renderPaymentBadge = (status: string) => {
  switch (status) {
    case 'UNPAID':
      return (
        <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
          Chưa thanh toán
        </span>
      );
    case 'PARTIAL':
      return (
        <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
          Đã cọc
        </span>
      );
    case 'PAID':
      return (
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
          Đã thanh toán đủ
        </span>
      );
    default:
      return (
        <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-xs font-medium text-stone-700">
          {status}
        </span>
      );
  }
};

export default function GuestsClient({
  guests,
  totalCount,
  currentPage,
  pageSize,
  totalRevenue,
}: Props) {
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

  const returningOnPage = useMemo(
    () => guests.filter((g) => g.totalBookings >= 2).length,
    [guests]
  );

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

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const rangeStart = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const rangeEnd = Math.min(currentPage * pageSize, totalCount);
  const hasPrev = currentPage > 1;
  const hasNext = currentPage < totalPages;

  return (
    <div className="space-y-5">
      {/* Compact Summary Bar */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-4 rounded-xl border border-[#e8dfd0] bg-white px-5 py-4 shadow-xs">
          <div className="shrink-0 rounded-lg border border-[#cba858]/30 bg-[#171310] p-2.5 text-[#cba858]">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">
              Tổng khách hàng
            </p>
            <p className="mt-0.5 text-2xl font-bold text-[#171310] tabular-nums">
              {totalCount.toLocaleString('vi-VN')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-xl border border-[#e8dfd0] bg-white px-5 py-4 shadow-xs">
          <div className="shrink-0 rounded-lg border border-[#cba858]/30 bg-[#FDFBF7] p-2.5 text-[#a68536]">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">
              Khách quen trang này (&ge; 2 đơn)
            </p>
            <p className="mt-0.5 text-2xl font-bold text-[#171310] tabular-nums">
              {returningOnPage.toLocaleString('vi-VN')}
              <span className="ml-1.5 text-xs font-normal text-stone-400">
                / {guests.length}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-xl border border-[#e8dfd0] bg-white px-5 py-4 shadow-xs">
          <div className="shrink-0 rounded-lg border border-[#cba858]/35 bg-[#cba858]/15 p-2.5 text-[#8c6f2b]">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">
              Tổng doanh thu
            </p>
            <p className="mt-0.5 text-2xl font-bold text-[#8c6f2b] tabular-nums">
              {totalRevenue.toLocaleString('vi-VN')} ₫
            </p>
          </div>
        </div>
      </div>

      {/* Search + Table Card */}
      <div className="overflow-hidden rounded-2xl border border-[#cba858]/30 bg-white shadow-xs">
        <div className="flex flex-col justify-between gap-3 border-b border-[#e8dfd0] bg-[#FDFBF7] p-4 sm:flex-row sm:items-center">
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm trên trang này theo tên, SĐT hoặc email..."
              className="w-full rounded-lg border border-[#e8dfd0] bg-white py-2 pl-9 pr-9 text-sm text-[#171310] placeholder:text-stone-400 outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#171310] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="text-xs text-stone-500 tabular-nums">
            {searchQuery ? (
              <>
                Khớp{' '}
                <span className="font-semibold text-[#171310]">
                  {filteredGuests.length}
                </span>{' '}
                / {guests.length} khách trên trang {currentPage}
              </>
            ) : (
              <>
                Hiển thị{' '}
                <span className="font-semibold text-[#171310]">
                  {rangeStart}–{rangeEnd}
                </span>{' '}
                / {totalCount.toLocaleString('vi-VN')} khách hàng
              </>
            )}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#cba858]/30 bg-[#171310] text-[11px] font-semibold uppercase tracking-[0.12em] text-[#e8cf8f]">
              <tr>
                <th className="px-6 py-3.5">Họ Tên</th>
                <th className="px-6 py-3.5">Liên hệ</th>
                <th className="px-6 py-3.5">Quốc tịch</th>
                <th className="px-6 py-3.5">Đơn đặt &amp; Lưu trú</th>
                <th className="px-6 py-3.5">Tổng chi tiêu</th>
                <th className="px-6 py-3.5">Ngày tạo</th>
                <th className="px-6 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200/80">
              {filteredGuests.map((g) => {
                const cleanPhone = g.phone.replace(/\s+/g, '');
                return (
                  <tr
                    key={g.id}
                    onClick={() => setSelectedGuest(g)}
                    className="cursor-pointer transition-colors hover:bg-[#FDFBF7]"
                  >
                    <td className="px-6 py-4">
                      <div className="font-semibold text-[#171310]">
                        {g.lastName} {g.firstName}
                      </div>
                      {g.totalBookings >= 2 && (
                        <span className="mt-1 inline-block rounded-full border border-[#cba858]/40 bg-[#cba858]/15 px-2 py-0.5 text-[11px] font-medium text-[#8c6f2b]">
                          Khách quen
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-stone-600">
                      <div className="text-[#171310]">{g.email}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-stone-500">
                          {g.phone}
                        </span>
                        {cleanPhone && (
                          <span
                            className="inline-flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <a
                              href={`tel:${cleanPhone}`}
                              className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
                            >
                              <Phone className="h-3 w-3" />
                              Gọi
                            </a>
                            <a
                              href={buildZaloUrl(g.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 transition-colors hover:bg-sky-100"
                            >
                              <MessageCircle className="h-3 w-3" />
                              Zalo
                            </a>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-stone-500">
                      {g.country || '-'}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-[#171310] tabular-nums">
                        {g.totalBookings} đơn đặt
                      </div>
                      <div className="text-xs text-stone-500 tabular-nums">
                        {g.totalStays} lần lưu trú
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 font-semibold text-[#8c6f2b] tabular-nums">
                      {g.totalSpent.toLocaleString('vi-VN')} ₫
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-stone-500">
                      {formatVietnamDate(new Date(g.createdAt), 'vi')}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedGuest(g);
                        }}
                        className="text-sm font-medium text-[#8c6f2b] hover:text-[#171310] hover:underline cursor-pointer"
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
                    className="px-6 py-10 text-center text-stone-500"
                  >
                    {guests.length === 0
                      ? 'Chưa có dữ liệu khách hàng ở trang này.'
                      : 'Không tìm thấy khách hàng phù hợp với từ khóa tìm kiếm.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e8dfd0] bg-[#FDFBF7] px-5 py-3.5 text-sm">
          <p className="text-xs text-stone-600 tabular-nums">
            Trang{' '}
            <strong className="text-[#171310]">{currentPage}</strong> /{' '}
            <strong className="text-[#171310]">{totalPages}</strong> · Tổng{' '}
            <strong className="text-[#171310]">
              {totalCount.toLocaleString('vi-VN')}
            </strong>{' '}
            khách hàng
          </p>

          <div className="flex items-center gap-2">
            {hasPrev ? (
              <Link
                href={`/admin/guests?page=${currentPage - 1}`}
                className="inline-flex items-center gap-1 rounded-lg border border-[#e8dfd0] bg-white px-3 py-1.5 text-xs font-semibold text-[#171310] transition-colors hover:border-[#cba858] hover:bg-[#171310] hover:text-[#cba858]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Trang trước
              </Link>
            ) : (
              <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-[#e8dfd0]/70 bg-stone-100/70 px-3 py-1.5 text-xs font-medium text-stone-400">
                <ChevronLeft className="h-3.5 w-3.5" />
                Trang trước
              </span>
            )}

            {hasNext ? (
              <Link
                href={`/admin/guests?page=${currentPage + 1}`}
                className="inline-flex items-center gap-1 rounded-lg border border-[#cba858]/60 bg-[#171310] px-3 py-1.5 text-xs font-semibold text-[#cba858] transition-colors hover:bg-[#cba858] hover:text-[#171310]"
              >
                Trang sau
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-[#e8dfd0]/70 bg-stone-100/70 px-3 py-1.5 text-xs font-medium text-stone-400">
                Trang sau
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right-Side Guest History Drawer */}
      {selectedGuest && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#171310]/55 backdrop-blur-[1px]"
          onClick={() => setSelectedGuest(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Lịch sử đặt phòng của khách hàng"
        >
          <div
            className="flex h-full w-full max-w-xl flex-col overflow-hidden border-l border-[#cba858]/35 bg-[#FDFBF7] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#cba858]/30 bg-[#171310] px-6 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-heading text-lg font-bold text-[#cba858]">
                    {selectedGuest.lastName} {selectedGuest.firstName}
                  </h2>
                  {selectedGuest.totalBookings >= 2 && (
                    <span className="rounded-full border border-[#cba858]/40 bg-[#cba858]/20 px-2 py-0.5 text-xs font-medium text-[#e8cf8f]">
                      Khách quay lại
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-stone-400">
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
                className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {/* Guest Contact & Quick Actions */}
              <div className="space-y-3 rounded-xl border border-[#e8dfd0] bg-white p-4 shadow-xs">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center gap-2 text-stone-700">
                      <Phone className="h-4 w-4 shrink-0 text-[#a68536]" />
                      <span className="font-mono font-medium text-[#171310]">
                        {selectedGuest.phone}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-stone-700">
                      <Mail className="h-4 w-4 shrink-0 text-[#a68536]" />
                      <span className="break-all">{selectedGuest.email}</span>
                    </div>
                  </div>
                  {selectedGuest.phone.replace(/\s+/g, '') && (
                    <div className="flex shrink-0 items-center gap-2">
                      <a
                        href={`tel:${selectedGuest.phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-700"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Gọi ngay
                      </a>
                      <a
                        href={buildZaloUrl(selectedGuest.phone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Nhắn Zalo
                      </a>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3 border-t border-[#e8dfd0] pt-3 text-center">
                  <div className="rounded-lg border border-[#e8dfd0] bg-[#FDFBF7] px-2 py-2">
                    <p className="text-[11px] font-medium uppercase text-stone-500">
                      Tổng đơn
                    </p>
                    <p className="text-base font-bold text-[#171310] tabular-nums">
                      {selectedGuest.totalBookings}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#e8dfd0] bg-[#FDFBF7] px-2 py-2">
                    <p className="text-[11px] font-medium uppercase text-stone-500">
                      Lần lưu trú
                    </p>
                    <p className="text-base font-bold text-[#171310] tabular-nums">
                      {selectedGuest.totalStays}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#e8dfd0] bg-[#FDFBF7] px-2 py-2">
                    <p className="text-[11px] font-medium uppercase text-stone-500">
                      Tổng chi tiêu
                    </p>
                    <p className="text-base font-bold text-[#8c6f2b] tabular-nums">
                      {selectedGuest.totalSpent.toLocaleString('vi-VN')} ₫
                    </p>
                  </div>
                </div>
              </div>

              {/* Bookings List */}
              <div>
                <h3 className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[#171310]">
                  <Calendar className="h-4 w-4 text-[#cba858]" />
                  <span>
                    Lịch sử đặt phòng (
                    {selectedGuest.totalBookings > selectedGuest.bookings.length
                      ? `${selectedGuest.bookings.length} gần nhất / ${selectedGuest.totalBookings} đơn`
                      : selectedGuest.bookings.length}
                    )
                  </span>
                </h3>

                {selectedGuest.bookings.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#e8dfd0] bg-white py-10 text-center text-sm text-stone-500">
                    Khách hàng chưa có đơn đặt phòng nào.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedGuest.bookings.map((b) => (
                      <div
                        key={b.id}
                        className="space-y-2.5 rounded-xl border border-[#e8dfd0] bg-white p-4 transition-colors hover:border-[#cba858]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-[#171310] px-2 py-0.5 font-mono text-xs font-semibold text-[#e8cf8f]">
                                #{b.id.slice(0, 8)}
                              </span>
                              <span className="inline-block rounded border border-[#cba858]/40 bg-[#FDFBF7] px-2 py-0.5 text-[11px] font-medium text-[#8c6f2b]">
                                {getPackageLabel(b.bookingType || 'DAILY', 'vi')}
                              </span>
                            </div>
                            <p className="mt-1.5 font-semibold text-[#171310]">
                              {b.roomName}
                            </p>
                            <p className="text-xs text-stone-500">
                              {b.propertyName}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-bold text-[#8c6f2b] tabular-nums">
                              {b.totalPrice.toLocaleString('vi-VN')} ₫
                            </p>
                            <p className="mt-0.5 text-[11px] text-stone-400">
                              Đặt ngày{' '}
                              {formatVietnamDate(new Date(b.createdAt), 'vi')}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-[#FDFBF7] px-3 py-2 text-xs text-stone-700">
                          <span className="font-medium text-[#171310]">
                            {formatVietnamDateTime(new Date(b.checkIn), 'vi')}
                          </span>
                          <span className="text-stone-400">➔</span>
                          <span className="font-medium text-[#171310]">
                            {formatVietnamDateTime(new Date(b.checkOut), 'vi')}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {renderBookingStatus(b.status)}
                            {renderPaymentBadge(b.paymentStatus)}
                          </div>
                          <span className="text-[11px] uppercase text-stone-400">
                            Nguồn: {b.source}
                          </span>
                        </div>

                        {b.specialReq && (
                          <p className="rounded-lg border border-[#cba858]/30 bg-[#FDFBF7] px-2.5 py-1.5 text-xs text-stone-600">
                            <span className="font-medium text-[#171310]">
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
