'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  X,
} from 'lucide-react';
import AdminDateRangePicker from '@/components/admin/AdminDateRangePicker';
import BookingDetailsModal from '../calendar/BookingDetailsModal';
import {
  getSourceStyle,
  type CalendarMoveRoomOption,
} from '../calendar/CalendarGrid';
import {
  formatVietnamDateTime,
  getPackageLabel,
  getVietnamDateParts,
  getVietnamTodayStr,
  isHoldExpired,
} from '@/lib/booking';

export type BookingListItem = {
  id: string;
  roomId: string;
  createdAt: string;
  status: string;
  paymentStatus: string;
  bookingType: string;
  source: string;
  expiresAt: string | null;
  totalPrice: number;
  checkIn: string;
  checkOut: string;
  specialReq: string | null;
  note: string | null;
  externalSource: string | null;
  externalId: string | null;
  externalMeta: Record<string, unknown> | null;
  guest: {
    id: string;
    firstName: string;
    lastName: string;
    phone: string;
    email: string;
  };
  room: {
    id: string;
    name: string;
    property: {
      id: string;
      name: string;
    };
  };
};

export type BookingSummaryMetrics = {
  count: number;
  activeCount: number;
  excludedCount: number;
  totalValue: number;
  paidValue: number;
  paidCount: number;
};

function formatHoldTime(expiresAt: string): string {
  const parts = getVietnamDateParts(new Date(expiresAt));
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

function getStatusText(status: string): string {
  switch (status) {
    case 'PENDING':
      return 'Chờ xác nhận';
    case 'CONFIRMED':
      return 'Đã xác nhận';
    case 'CHECKED_IN':
      return 'Đã check-in';
    case 'CHECKED_OUT':
      return 'Đã check-out';
    case 'CANCELLED':
      return 'Đã hủy';
    case 'NO_SHOW':
      return 'Khách không đến';
    default:
      return status;
  }
}

function getPaymentStatusText(status: string): string {
  switch (status) {
    case 'UNPAID':
      return 'Chưa thanh toán';
    case 'PARTIAL':
      return 'Đã cọc';
    case 'PAID':
      return 'Đã thanh toán đủ';
    default:
      return status;
  }
}

const renderHoldBadge = (booking: {
  status: string;
  expiresAt?: string | null;
}) => {
  if (booking.status !== 'PENDING') return null;
  if (isHoldExpired(booking)) {
    return (
      <span className="inline-block px-2 py-0.5 text-[11px] rounded-full font-medium bg-rose-50 text-rose-700 border border-rose-200">
        Hết hạn giữ chỗ
      </span>
    );
  }
  if (booking.expiresAt) {
    return (
      <span className="inline-block px-2 py-0.5 text-[11px] rounded-full font-medium bg-amber-50 text-amber-800 border border-amber-200">
        Giữ đến {formatHoldTime(booking.expiresAt)}
      </span>
    );
  }
  return null;
};

function formatDisplayDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function formatSummaryRangeLabel(fromDate: string, toDate: string): string {
  if (fromDate && toDate) {
    if (fromDate === toDate) {
      return formatDisplayDate(fromDate);
    }
    return `${formatDisplayDate(fromDate)} – ${formatDisplayDate(toDate)}`;
  }
  if (fromDate) return `Từ ${formatDisplayDate(fromDate)}`;
  if (toDate) return `Đến ${formatDisplayDate(toDate)}`;
  return 'Tất cả thời gian';
}

function buildPaginationSlots(
  currentPage: number,
  totalPages: number
): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = new Set<number>([
    1,
    totalPages,
    currentPage,
    Math.max(1, currentPage - 1),
    Math.min(totalPages, currentPage + 1),
  ]);
  const sorted = Array.from(pages).sort((a, b) => a - b);
  const result: Array<number | 'ellipsis'> = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      result.push('ellipsis');
    }
    result.push(sorted[i]);
  }
  return result;
}

type Props = {
  initialBookings: BookingListItem[];
  properties: { id: string; name: string }[];
  allRooms?: CalendarMoveRoomOption[];
  currentStatus: string;
  currentProperty: string;
  initialFromDate: string;
  initialToDate: string;
  initialSearch?: string;
  currentPage: number;
  totalPages: number;
  totalCount: number;
  pageSize?: number;
  serverSummary?: BookingSummaryMetrics;
};

const renderStatus = (status: string) => {
  switch (status) {
    case 'PENDING':
      return (
        <span className="px-2.5 py-0.5 text-xs rounded-full font-semibold bg-amber-100 text-amber-800 border border-amber-200/80">
          Chờ xác nhận
        </span>
      );
    case 'CONFIRMED':
      return (
        <span className="px-2.5 py-0.5 text-xs rounded-full font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200/80">
          Đã xác nhận
        </span>
      );
    case 'CHECKED_IN':
      return (
        <span className="px-2.5 py-0.5 text-xs rounded-full font-semibold bg-sky-100 text-sky-800 border border-sky-200/80">
          Đã check-in
        </span>
      );
    case 'CHECKED_OUT':
      return (
        <span className="px-2.5 py-0.5 text-xs rounded-full font-semibold bg-stone-200 text-stone-700 border border-stone-300/80">
          Đã check-out
        </span>
      );
    case 'CANCELLED':
      return (
        <span className="px-2.5 py-0.5 text-xs rounded-full font-semibold bg-rose-100 text-rose-800 border border-rose-200/80">
          Đã hủy
        </span>
      );
    case 'NO_SHOW':
      return (
        <span className="px-2.5 py-0.5 text-xs rounded-full font-semibold bg-purple-100 text-purple-800 border border-purple-200/80">
          Khách không đến
        </span>
      );
    default:
      return (
        <span className="px-2.5 py-0.5 text-xs rounded-full font-semibold bg-stone-100 text-stone-700 border border-stone-200">
          {status}
        </span>
      );
  }
};

const renderPaymentStatus = (status: string) => {
  switch (status) {
    case 'UNPAID':
      return (
        <span className="px-2.5 py-0.5 text-xs rounded-full font-semibold bg-rose-100 text-rose-800 border border-rose-200/80">
          Chưa TT
        </span>
      );
    case 'PARTIAL':
      return (
        <span className="px-2.5 py-0.5 text-xs rounded-full font-semibold bg-amber-100 text-amber-800 border border-amber-200/80">
          Đã cọc
        </span>
      );
    case 'PAID':
      return (
        <span className="px-2.5 py-0.5 text-xs rounded-full font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200/80">
          Đã TT đủ
        </span>
      );
    default:
      return (
        <span className="px-2.5 py-0.5 text-xs rounded-full font-semibold bg-stone-100 text-stone-700 border border-stone-200">
          {status}
        </span>
      );
  }
};

export default function BookingTable({
  initialBookings,
  properties,
  allRooms = [],
  currentStatus,
  currentProperty,
  initialFromDate,
  initialToDate,
  initialSearch = '',
  currentPage,
  totalPages,
  totalCount,
  pageSize = 50,
  serverSummary,
}: Props) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    null
  );

  const selectedBooking = useMemo(
    () =>
      selectedBookingId
        ? initialBookings.find((b) => b.id === selectedBookingId) ?? null
        : null,
    [initialBookings, selectedBookingId]
  );

  const hasLocalDraftSearch =
    searchQuery.trim() !== initialSearch.trim() && searchQuery.trim().length > 0;

  const filteredBookings = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return initialBookings;

    const lowerQuery = trimmed.toLowerCase();
    const normQuery = normalizeSearchText(trimmed);
    const digitsQuery = trimmed.replace(/\D/g, '');

    return initialBookings.filter((b) => {
      const fullNameVi = `${b.guest.lastName} ${b.guest.firstName}`;
      const fullNameEn = `${b.guest.firstName} ${b.guest.lastName}`;
      const rawHaystack = [
        b.id,
        fullNameVi,
        fullNameEn,
        b.guest.phone,
        b.guest.email,
        b.room.name,
        b.room.property.name,
        b.source,
      ]
        .join(' ')
        .toLowerCase();

      if (rawHaystack.includes(lowerQuery)) return true;

      if (normQuery && normalizeSearchText(rawHaystack).includes(normQuery)) {
        return true;
      }

      if (
        digitsQuery.length >= 3 &&
        b.guest.phone.replace(/\D/g, '').includes(digitsQuery)
      ) {
        return true;
      }

      return false;
    });
  }, [initialBookings, searchQuery]);

  const localSummary = useMemo<BookingSummaryMetrics>(() => {
    let activeCount = 0;
    let excludedCount = 0;
    let totalValue = 0;
    let paidValue = 0;
    let paidCount = 0;

    for (const b of filteredBookings) {
      if (b.status === 'CANCELLED' || b.status === 'NO_SHOW') {
        excludedCount += 1;
        continue;
      }

      activeCount += 1;
      totalValue += b.totalPrice;

      if (b.paymentStatus === 'PAID') {
        paidValue += b.totalPrice;
        paidCount += 1;
      }
    }

    return {
      count: filteredBookings.length,
      activeCount,
      excludedCount,
      totalValue,
      paidValue,
      paidCount,
    };
  }, [filteredBookings]);

  const summary =
    serverSummary && !hasLocalDraftSearch ? serverSummary : localSummary;

  const pushUrlParams = (updater: (params: URLSearchParams) => void) => {
    const params = new URLSearchParams(window.location.search);
    params.delete('new');
    updater(params);
    const query = params.toString();
    router.push(query ? `/admin/bookings?${query}` : '/admin/bookings');
  };

  const handleFilterChange = (key: string, value: string) => {
    pushUrlParams((params) => {
      params.delete('page');
      if (value === 'ALL') {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    });
  };

  const handleDateRangeApply = (from: string, to: string) => {
    pushUrlParams((params) => {
      params.delete('time');
      params.delete('page');

      let nextFrom = from;
      let nextTo = to;
      if (nextFrom && nextTo && nextFrom > nextTo) {
        [nextFrom, nextTo] = [nextTo, nextFrom];
      }

      if (nextFrom) {
        params.set('from', nextFrom);
      } else {
        params.delete('from');
      }

      if (nextTo) {
        params.set('to', nextTo);
      } else {
        params.delete('to');
      }
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    pushUrlParams((params) => {
      params.delete('page');
      if (trimmed) {
        params.set('q', trimmed);
      } else {
        params.delete('q');
      }
    });
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    if (initialSearch.trim()) {
      pushUrlParams((params) => {
        params.delete('q');
        params.delete('page');
      });
    }
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === currentPage) {
      return;
    }
    pushUrlParams((params) => {
      if (nextPage === 1) {
        params.delete('page');
      } else {
        params.set('page', String(nextPage));
      }
    });
  };

  const handleExportCsv = () => {
    if (filteredBookings.length === 0) return;

    const headers = [
      'Mã đơn',
      'Khách hàng',
      'SĐT',
      'Email',
      'Cơ sở',
      'Phòng',
      'Gói',
      'Nhận phòng (VN)',
      'Trả phòng (VN)',
      'Tổng tiền',
      'Thanh toán',
      'Trạng thái',
      'Nguồn',
    ];

    const rows = filteredBookings.map((b) => [
      b.id,
      `${b.guest.lastName} ${b.guest.firstName}`.trim(),
      b.guest.phone,
      b.guest.email,
      b.room.property.name,
      b.room.name,
      getPackageLabel(b.bookingType || 'DAILY', 'vi'),
      formatVietnamDateTime(new Date(b.checkIn), 'vi'),
      formatVietnamDateTime(new Date(b.checkOut), 'vi'),
      Math.round(b.totalPrice),
      getPaymentStatusText(b.paymentStatus),
      getStatusText(b.status),
      b.source || 'WEBSITE',
    ]);

    const csvLines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((row) => row.map(escapeCsvCell).join(',')),
    ];
    const csvContent = `\uFEFF${csvLines.join('\r\n')}`;

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    if (initialFromDate && initialToDate) {
      link.download = `bookings-${initialFromDate}_${initialToDate}.csv`;
    } else if (initialFromDate) {
      link.download = `bookings-from-${initialFromDate}.csv`;
    } else if (initialToDate) {
      link.download = `bookings-to-${initialToDate}.csv`;
    } else {
      link.download = `bookings-${getVietnamTodayStr()}.csv`;
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const hasDateFilter = Boolean(initialFromDate || initialToDate);
  const summaryRangeLabel = formatSummaryRangeLabel(
    initialFromDate,
    initialToDate
  );

  const rangeStart =
    totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const rangeEnd = Math.min(totalCount, (currentPage - 1) * pageSize + initialBookings.length);
  const paginationSlots = buildPaginationSlots(currentPage, totalPages);

  return (
    <>
      {/* Summary Bar */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap rounded-xl border border-[#e8dfd0] bg-[#FDFBF7] px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm text-[#171310] flex-wrap">
            <Calendar className="h-4 w-4 shrink-0 text-[#cba858]" />
            <span>
              <span className="text-[#6f6255]">Thống kê ngày nhận phòng:</span>{' '}
              <strong className="font-semibold tabular-nums">
                {summaryRangeLabel}
              </strong>
            </span>
            {hasLocalDraftSearch && (
              <span className="rounded-full bg-[#cba858]/20 border border-[#cba858]/40 px-2 py-0.5 text-[11px] font-semibold text-[#7d5e1c]">
                Lọc nhanh trang hiện tại
              </span>
            )}
          </div>
          {hasDateFilter && (
            <button
              type="button"
              onClick={() => handleDateRangeApply('', '')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#e8dfd0] bg-white px-2.5 py-1 text-xs font-medium text-[#3d342c] hover:bg-[#f5efe4] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Xem tất cả</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl shadow-xs border border-[#e8dfd0] p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Số đơn
            </div>
            <div className="mt-1 text-2xl font-bold text-[#171310] tabular-nums">
              {summary.count.toLocaleString('vi-VN')}
            </div>
            <div className="mt-0.5 text-xs text-stone-500">
              {summary.excludedCount > 0
                ? `${summary.activeCount.toLocaleString('vi-VN')} hợp lệ · ${summary.excludedCount.toLocaleString('vi-VN')} hủy/no-show`
                : `${summary.activeCount.toLocaleString('vi-VN')} đơn hợp lệ`}
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-xs border border-[#e8dfd0] p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Tổng giá trị
            </div>
            <div className="mt-1 text-2xl font-bold text-[#9c7827] tabular-nums">
              {Math.round(summary.totalValue).toLocaleString('vi-VN')} ₫
            </div>
            <div className="mt-0.5 text-xs text-stone-500">
              Không tính đơn hủy / no-show
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-xs border border-emerald-200/80 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Đã thu (PAID)
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
              {Math.round(summary.paidValue).toLocaleString('vi-VN')} ₫
            </div>
            <div className="mt-0.5 text-xs text-stone-500">
              {summary.paidCount.toLocaleString('vi-VN')} đơn đã thanh toán đủ
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-xs border border-stone-200/90 overflow-visible">
        {/* Filters & Search & CSV Export */}
        <div className="p-4 border-b border-stone-200/80 bg-[#FDFBF7] space-y-3 rounded-t-2xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex gap-3.5 flex-wrap items-end w-full sm:w-auto">
              <AdminDateRangePicker
                fromDate={initialFromDate}
                toDate={initialToDate}
                onApply={handleDateRangeApply}
                label="Ngày nhận phòng"
                className="w-full sm:w-auto min-w-[230px]"
              />
              <div>
                <label className="block text-[11px] text-stone-500 uppercase font-bold tracking-wider mb-1">
                  Trạng thái
                </label>
                <select
                  className="border border-stone-200 bg-white rounded-xl px-3 py-2 min-h-[44px] text-base md:text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25 min-w-[155px]"
                  value={currentStatus}
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                >
                  <option value="ALL">Tất cả</option>
                  <option value="PENDING">Chờ xác nhận</option>
                  <option value="CONFIRMED">Đã xác nhận</option>
                  <option value="CHECKED_IN">Đã Check-in</option>
                  <option value="CHECKED_OUT">Đã Check-out</option>
                  <option value="CANCELLED">Đã Hủy</option>
                  <option value="NO_SHOW">Khách không đến</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-stone-500 uppercase font-bold tracking-wider mb-1">
                  Cơ sở
                </label>
                <select
                  className="border border-stone-200 bg-white rounded-xl px-3 py-2 min-h-[44px] text-base md:text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25 min-w-[155px]"
                  value={currentProperty}
                  onChange={(e) =>
                    handleFilterChange('property', e.target.value)
                  }
                >
                  <option value="ALL">Tất cả</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredBookings.length === 0}
              title={
                totalPages > 1
                  ? `Xuất CSV các đơn trên trang ${currentPage}/${totalPages}`
                  : 'Xuất CSV danh sách đơn đang hiển thị'
              }
              className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-semibold text-[#171310] shadow-2xs hover:border-[#cba858] hover:bg-[#FDFBF7] disabled:cursor-not-allowed disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4 text-[#cba858]" />
              <span>Xuất CSV</span>
            </button>
          </div>

          {/* Search Input */}
          <form onSubmit={handleSearchSubmit} className="relative flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo mã đơn, tên khách, SĐT, email, tên phòng, nguồn hoặc cơ sở..."
                className="w-full rounded-xl border border-stone-200 bg-white py-2 pl-9 pr-9 text-sm text-[#171310] placeholder:text-stone-400 focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-600 cursor-pointer"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            {searchQuery.trim() !== initialSearch.trim() && (
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-[#171310] px-3.5 py-2 text-xs font-semibold text-[#e3c882] hover:bg-[#2C261F] transition-colors cursor-pointer"
              >
                Tìm toàn bộ
              </button>
            )}
          </form>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#171310] text-[#e3c882] uppercase text-[11px] tracking-wider border-b border-stone-800">
              <tr>
                <th className="px-5 py-3 font-semibold">Mã / Ngày đặt</th>
                <th className="px-5 py-3 font-semibold">Khách hàng</th>
                <th className="px-5 py-3 font-semibold">Phòng / Cơ sở</th>
                <th className="px-5 py-3 font-semibold">Nguồn</th>
                <th className="px-5 py-3 font-semibold">Thời gian</th>
                <th className="px-5 py-3 font-semibold">Tổng tiền</th>
                <th className="px-5 py-3 font-semibold">Thanh toán</th>
                <th className="px-5 py-3 font-semibold">Trạng thái</th>
                <th className="px-5 py-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200/80">
              {filteredBookings.map((b) => {
                const sourceStyle = getSourceStyle(b.source || 'WEBSITE');
                const isDummyPhone =
                  !b.guest.phone ||
                  b.guest.phone.trim().toLowerCase().startsWith('dld_');

                return (
                  <tr
                    key={b.id}
                    className="hover:bg-[#FDFBF7] cursor-pointer transition-colors"
                    onClick={() => setSelectedBookingId(b.id)}
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-mono text-[#171310] font-semibold text-xs">
                        #{b.id.slice(-8)}
                      </div>
                      <div className="text-stone-500 text-xs mt-0.5">
                        {formatVietnamDateTime(new Date(b.createdAt), 'vi')}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[#171310]">
                        {b.guest.lastName} {b.guest.firstName}
                      </div>
                      <div className="text-stone-500 text-xs font-mono">
                        {isDummyPhone ? 'Chưa có SĐT' : b.guest.phone}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[#171310]">
                        {b.room.name}
                      </div>
                      <div className="text-stone-500 text-xs">
                        {b.room.property.name}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap"
                        style={{
                          backgroundColor: sourceStyle.bg,
                          color: sourceStyle.text,
                        }}
                      >
                        {sourceStyle.label}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="text-xs font-medium text-[#171310] font-mono">
                        {formatVietnamDateTime(new Date(b.checkIn), 'vi')}
                      </div>
                      <div className="text-xs text-stone-500 font-mono">
                        → {formatVietnamDateTime(new Date(b.checkOut), 'vi')}
                      </div>
                      <span className="inline-block mt-1 px-2 py-0.5 text-[11px] rounded-md bg-[#cba858]/15 text-[#7d5e1c] border border-[#cba858]/30 font-semibold">
                        {getPackageLabel(b.bookingType || 'DAILY', 'vi')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-bold text-[#9c7827] tabular-nums whitespace-nowrap">
                      {b.totalPrice.toLocaleString('vi-VN')} ₫
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {renderPaymentStatus(b.paymentStatus)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        {renderStatus(b.status)}
                        {renderHoldBadge(b)}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        className="inline-flex items-center rounded-lg border border-stone-200 bg-[#FDFBF7] px-2.5 py-1 text-xs font-semibold text-[#171310] hover:border-[#cba858] hover:bg-[#cba858]/15 transition-colors cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedBookingId(b.id);
                        }}
                      >
                        Chi tiết
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredBookings.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="px-6 py-12 text-center text-stone-500"
                  >
                    Không tìm thấy đơn đặt phòng nào phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-stone-200/80 bg-[#FDFBF7] rounded-b-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-stone-600">
          <div className="tabular-nums">
            {hasLocalDraftSearch ? (
              <span>
                Khớp{' '}
                <strong className="font-semibold text-[#171310]">
                  {filteredBookings.length.toLocaleString('vi-VN')}
                </strong>{' '}
                / {initialBookings.length.toLocaleString('vi-VN')} đơn trên
                trang {currentPage} (tổng{' '}
                {totalCount.toLocaleString('vi-VN')} đơn)
              </span>
            ) : totalCount > 0 ? (
              <span>
                Hiển thị{' '}
                <strong className="font-semibold text-[#171310]">
                  {rangeStart.toLocaleString('vi-VN')}–
                  {rangeEnd.toLocaleString('vi-VN')}
                </strong>{' '}
                trong tổng số{' '}
                <strong className="font-semibold text-[#171310]">
                  {totalCount.toLocaleString('vi-VN')}
                </strong>{' '}
                đơn
                {totalPages > 1 && ` · Trang ${currentPage}/${totalPages}`}
              </span>
            ) : (
              <span>0 đơn đặt phòng</span>
            )}
          </div>

          {totalPages > 1 && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => handlePageChange(currentPage - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-semibold text-[#171310] hover:border-[#cba858] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                aria-label="Trang trước"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Trước</span>
              </button>

              {paginationSlots.map((slot, idx) =>
                slot === 'ellipsis' ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="px-2 py-1 text-stone-400"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => handlePageChange(slot)}
                    className={`min-w-[32px] rounded-lg border px-2 py-1.5 font-semibold tabular-nums transition-colors cursor-pointer ${
                      slot === currentPage
                        ? 'border-[#171310] bg-[#171310] text-[#e3c882]'
                        : 'border-stone-200 bg-white text-[#171310] hover:border-[#cba858]'
                    }`}
                  >
                    {slot}
                  </button>
                )
              )}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => handlePageChange(currentPage + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-semibold text-[#171310] hover:border-[#cba858] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                aria-label="Trang sau"
              >
                <span className="hidden sm:inline">Sau</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Unified Booking Details Modal */}
      <BookingDetailsModal
        isOpen={!!selectedBooking}
        onClose={() => setSelectedBookingId(null)}
        booking={selectedBooking}
        room={
          selectedBooking
            ? {
                id: selectedBooking.room.id,
                name: selectedBooking.room.name,
                propertyName: selectedBooking.room.property.name,
              }
            : null
        }
        allRooms={allRooms}
      />
    </>
  );
}
