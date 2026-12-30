import React from 'react';
import Link from 'next/link';
import {
  Wallet,
  TrendingUp,
  BedDouble,
  LogIn,
  LogOut,
  CalendarPlus,
  Clock,
  Sparkles,
  Mail,
  ArrowRight,
  ChevronRight,
} from 'lucide-react';
import { prisma } from '@/lib/prisma';
import {
  formatVietnamDate,
  getPackageLabel,
  getVietnamDateParts,
  getVietnamTodayStr,
  parseVietnamDateTime,
} from '@/lib/booking';
import DashboardQuickActions from '@/components/admin/DashboardQuickActions';

export const dynamic = 'force-dynamic';

function formatVietnamTime(date: Date): string {
  const { hour, minute } = getVietnamDateParts(date);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))}₫`;
}

function renderStatus(status: string) {
  switch (status) {
    case 'PENDING':
      return (
        <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
          Chờ xác nhận
        </span>
      );
    case 'CONFIRMED':
      return (
        <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">
          Đã xác nhận
        </span>
      );
    case 'CHECKED_IN':
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
          Đang ở
        </span>
      );
    case 'CHECKED_OUT':
      return (
        <span className="inline-flex items-center rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
          Đã check-out
        </span>
      );
    case 'CANCELLED':
      return (
        <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-800">
          Đã hủy
        </span>
      );
    case 'NO_SHOW':
      return (
        <span className="inline-flex items-center rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-medium text-purple-800">
          No-show
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
          {status}
        </span>
      );
  }
}

export default async function AdminDashboard() {
  const now = new Date();
  const todayStr = getVietnamTodayStr(now);
  const todayStart = parseVietnamDateTime(todayStr, '00:00');
  const todayEnd = new Date(
    parseVietnamDateTime(todayStr, '23:59').getTime() + 59_999
  );

  const [yearStr, monthStr] = todayStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthStart = parseVietnamDateTime(`${yearStr}-${monthStr}-01`, '00:00');
  const monthEnd = new Date(
    parseVietnamDateTime(
      `${yearStr}-${monthStr}-${String(lastDayOfMonth).padStart(2, '0')}`,
      '23:59'
    ).getTime() + 59_999
  );

  // Exclude CANCELLED, NO_SHOW, and expired PENDING holds
  const activeOperationalBookingWhere = {
    OR: [
      { status: { in: ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT'] } },
      {
        status: 'PENDING',
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    ],
  };

  const [
    monthlyPaidAgg,
    monthlyProjectedAgg,
    occupiedRooms,
    activeRooms,
    bookingsToday,
    pendingBookingsCount,
    cleaningRoomsCount,
    unreadMessagesCount,
    todayCheckInList,
    todayCheckOutList,
  ] = await Promise.all([
    // 1. Doanh thu tháng (đã thu) - theo ngày nhận phòng (VN time)
    prisma.booking.aggregate({
      _sum: { totalPrice: true },
      where: {
        paymentStatus: 'PAID',
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        checkIn: { gte: monthStart, lte: monthEnd },
      },
    }),
    // 2. Dự kiến tháng (non-cancelled, non-no-show, non-expired) - theo ngày nhận phòng (VN time)
    prisma.booking.aggregate({
      _sum: { totalPrice: true },
      where: {
        ...activeOperationalBookingWhere,
        checkIn: { gte: monthStart, lte: monthEnd },
      },
    }),
    // 3a. Phòng đang ở
    prisma.room.count({
      where: { status: 'OCCUPIED' },
    }),
    // 3b. Tổng phòng đang hoạt động (không bảo trì)
    prisma.room.count({
      where: { status: { not: 'MAINTENANCE' } },
    }),
    // 4. Booking mới hôm nay (VN time)
    prisma.booking.count({
      where: {
        ...activeOperationalBookingWhere,
        createdAt: { gte: todayStart, lte: todayEnd },
      },
    }),
    // 5a. Chờ xác nhận (chưa hết hạn)
    prisma.booking.count({
      where: {
        status: 'PENDING',
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    }),
    // 5b. Buồng phòng cần dọn
    prisma.room.count({
      where: { status: 'CLEANING' },
    }),
    // 5c. Tin nhắn chưa đọc
    prisma.contactMessage.count({
      where: { status: 'UNREAD' },
    }),
    // Danh sách Check-in hôm nay (VN time, loại bỏ hủy / no-show / hết hạn)
    prisma.booking.findMany({
      where: {
        checkIn: { gte: todayStart, lte: todayEnd },
        ...activeOperationalBookingWhere,
      },
      orderBy: { checkIn: 'asc' },
      include: { room: { include: { property: true } }, guest: true },
    }),
    // Danh sách Check-out hôm nay (VN time, loại bỏ hủy / no-show / hết hạn)
    prisma.booking.findMany({
      where: {
        checkOut: { gte: todayStart, lte: todayEnd },
        ...activeOperationalBookingWhere,
      },
      orderBy: { checkOut: 'asc' },
      include: { room: { include: { property: true } }, guest: true },
    }),
  ]);

  const monthlyPaidRevenue = monthlyPaidAgg._sum.totalPrice ?? 0;
  const monthlyProjectedRevenue = monthlyProjectedAgg._sum.totalPrice ?? 0;
  const occupancyRate =
    activeRooms > 0 ? Math.round((occupiedRooms / activeRooms) * 100) : 0;
  const checkInsToday = todayCheckInList.length;
  const checkOutsToday = todayCheckOutList.length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#cba858]">
            Bảng điều khiển vận hành
          </p>
          <h1 className="mt-1 text-2xl font-heading font-semibold text-[#2C261F]">
            Tổng quan hôm nay
          </h1>
        </div>
        <div className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full border border-stone-200/80 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-600 shadow-2xs">
          <Clock className="h-3.5 w-3.5 text-[#cba858]" />
          <span>
            {formatVietnamDate(now)} · Tháng {month}/{year} (GMT+7)
          </span>
        </div>
      </div>

      {/* Primary KPI Grid: Financial & Occupancy */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {/* Doanh thu tháng (đã thu) */}
        <div className="rounded-xl border border-stone-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Doanh thu tháng (đã thu)
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#cba858]/15 text-[#9a7b2e]">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-[#2C261F] tabular-nums">
            {formatVnd(monthlyPaidRevenue)}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Đã thanh toán · Theo ngày nhận phòng tháng {month}/{year}
          </p>
        </div>

        {/* Dự kiến tháng */}
        <div className="rounded-xl border border-stone-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Dự kiến tháng
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-[#2C261F] tabular-nums">
            {formatVnd(monthlyProjectedRevenue)}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Đơn hợp lệ (trừ hủy / no-show) · Theo ngày nhận phòng tháng {month}/{year}
          </p>
        </div>

        {/* Tỷ lệ lấp đầy hôm nay */}
        <div className="rounded-xl border border-stone-200/80 bg-white p-5 shadow-2xs sm:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Tỷ lệ lấp đầy hôm nay
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-stone-100 text-[#2C261F]">
              <BedDouble className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <p className="text-2xl sm:text-3xl font-bold tracking-tight text-[#2C261F] tabular-nums">
              {occupancyRate}%
            </p>
            <span className="text-sm font-medium text-stone-500 tabular-nums">
              ({occupiedRooms}/{activeRooms} phòng)
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-[#cba858] transition-all"
              style={{ width: `${Math.min(100, occupancyRate)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Operational Today Counters */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-stone-200/80 bg-white px-5 py-4 shadow-2xs">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Check-in hôm nay
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
              {checkInsToday}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <LogIn className="h-5 w-5" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-stone-200/80 bg-white px-5 py-4 shadow-2xs">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Check-out hôm nay
            </p>
            <p className="mt-1 text-2xl font-bold text-blue-700 tabular-nums">
              {checkOutsToday}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <LogOut className="h-5 w-5" />
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-stone-200/80 bg-white px-5 py-4 shadow-2xs">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Booking mới hôm nay
            </p>
            <p className="mt-1 text-2xl font-bold text-[#2C261F] tabular-nums">
              {bookingsToday}
            </p>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#cba858]/15 text-[#9a7b2e]">
            <CalendarPlus className="h-5 w-5" />
          </span>
        </div>
      </div>

      {/* Actionable Quick Row */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Link
          href="/admin/bookings?status=PENDING"
          className="group flex items-center justify-between rounded-xl border border-amber-200/80 bg-amber-50/50 px-4 py-3.5 hover:border-amber-300 hover:bg-amber-50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Clock className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-medium text-amber-800/80">
                Chờ xác nhận
              </p>
              <p className="text-lg font-bold text-amber-900 tabular-nums leading-tight">
                {pendingBookingsCount}{' '}
                <span className="text-xs font-normal text-amber-800/80">
                  đơn
                </span>
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-amber-600 transition-transform group-hover:translate-x-0.5" />
        </Link>

        <Link
          href="/admin/housekeeping"
          className="group flex items-center justify-between rounded-xl border border-rose-200/80 bg-rose-50/50 px-4 py-3.5 hover:border-rose-300 hover:bg-rose-50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-medium text-rose-800/80">Cần dọn</p>
              <p className="text-lg font-bold text-rose-900 tabular-nums leading-tight">
                {cleaningRoomsCount}{' '}
                <span className="text-xs font-normal text-rose-800/80">
                  phòng
                </span>
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-rose-600 transition-transform group-hover:translate-x-0.5" />
        </Link>

        <Link
          href="/admin/messages"
          className="group flex items-center justify-between rounded-xl border border-blue-200/80 bg-blue-50/50 px-4 py-3.5 hover:border-blue-300 hover:bg-blue-50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
              <Mail className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-medium text-blue-800/80">
                Tin chưa đọc
              </p>
              <p className="text-lg font-bold text-blue-900 tabular-nums leading-tight">
                {unreadMessagesCount}{' '}
                <span className="text-xs font-normal text-blue-800/80">
                  tin nhắn
                </span>
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-blue-600 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>

      {/* Operational Tables: Check-in & Check-out Today */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Check-in Today */}
        <section className="overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-stone-200/80 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-[#2C261F]">
                Khách Check-in hôm nay
              </h2>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums">
                {checkInsToday}
              </span>
            </div>
            <Link
              href="/admin/bookings"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#9a7b2e] hover:text-[#2C261F] transition-colors"
            >
              <span>Xem tất cả</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FDFBF7] text-[11px] font-semibold uppercase tracking-wider text-stone-500 border-b border-stone-200/70">
                <tr>
                  <th className="px-5 py-3">Khách hàng</th>
                  <th className="px-4 py-3">Phòng / Cơ sở</th>
                  <th className="px-4 py-3">Giờ &amp; Gói</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {todayCheckInList.map((b) => (
                  <tr
                    key={b.id}
                    className="hover:bg-[#FDFBF7]/80 transition-colors"
                  >
                    <td className="px-5 py-3.5 align-middle">
                      <div className="font-medium text-[#2C261F]">
                        {b.guest.lastName} {b.guest.firstName}
                      </div>
                      <div className="text-xs text-stone-500 tabular-nums">
                        {b.guest.phone}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <div className="font-medium text-[#2C261F]">
                        {b.room.name}
                      </div>
                      <div className="text-xs text-stone-500">
                        {b.room.property.name}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                      <div className="font-semibold text-[#2C261F] tabular-nums">
                        {formatVietnamTime(b.checkIn)}
                      </div>
                      <span className="mt-0.5 inline-flex items-center rounded-md border border-[#cba858]/30 bg-[#FDFBF7] px-1.5 py-0.5 text-[11px] font-medium text-[#8c6f2b]">
                        {getPackageLabel(b.bookingType)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                      {renderStatus(b.status)}
                    </td>
                    <td className="px-5 py-3.5 align-middle text-right whitespace-nowrap">
                      <DashboardQuickActions
                        bookingId={b.id}
                        status={b.status}
                        phone={b.guest.phone}
                      />
                    </td>
                  </tr>
                ))}
                {todayCheckInList.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-sm text-stone-400"
                    >
                      Không có khách check-in hôm nay.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Check-out Today */}
        <section className="overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-stone-200/80 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-[#2C261F]">
                Khách Check-out hôm nay
              </h2>
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 tabular-nums">
                {checkOutsToday}
              </span>
            </div>
            <Link
              href="/admin/bookings"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#9a7b2e] hover:text-[#2C261F] transition-colors"
            >
              <span>Xem tất cả</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FDFBF7] text-[11px] font-semibold uppercase tracking-wider text-stone-500 border-b border-stone-200/70">
                <tr>
                  <th className="px-5 py-3">Khách hàng</th>
                  <th className="px-4 py-3">Phòng / Cơ sở</th>
                  <th className="px-4 py-3">Giờ &amp; Gói</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {todayCheckOutList.map((b) => (
                  <tr
                    key={b.id}
                    className="hover:bg-[#FDFBF7]/80 transition-colors"
                  >
                    <td className="px-5 py-3.5 align-middle">
                      <div className="font-medium text-[#2C261F]">
                        {b.guest.lastName} {b.guest.firstName}
                      </div>
                      <div className="text-xs text-stone-500 tabular-nums">
                        {b.guest.phone}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <div className="font-medium text-[#2C261F]">
                        {b.room.name}
                      </div>
                      <div className="text-xs text-stone-500">
                        {b.room.property.name}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                      <div className="font-semibold text-[#2C261F] tabular-nums">
                        {formatVietnamTime(b.checkOut)}
                      </div>
                      <span className="mt-0.5 inline-flex items-center rounded-md border border-[#cba858]/30 bg-[#FDFBF7] px-1.5 py-0.5 text-[11px] font-medium text-[#8c6f2b]">
                        {getPackageLabel(b.bookingType)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                      {renderStatus(b.status)}
                    </td>
                    <td className="px-5 py-3.5 align-middle text-right whitespace-nowrap">
                      <DashboardQuickActions
                        bookingId={b.id}
                        status={b.status}
                        phone={b.guest.phone}
                      />
                    </td>
                  </tr>
                ))}
                {todayCheckOutList.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-sm text-stone-400"
                    >
                      Không có khách check-out hôm nay.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
