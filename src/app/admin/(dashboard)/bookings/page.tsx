import React from 'react';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import BookingTable, {
  type BookingListItem,
  type BookingSummaryMetrics,
} from './BookingTable';
import AddBookingModal from './AddBookingModal';
import type { CalendarMoveRoomOption } from '../calendar/CalendarGrid';
import {
  getVietnamMonthBounds,
  getVietnamTodayStr,
  parseVietnamDateTime,
} from '@/lib/booking';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;
const DATE_PARAM_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parseValidDateParam(value: unknown): string {
  if (typeof value !== 'string' || !DATE_PARAM_REGEX.test(value)) {
    return '';
  }
  try {
    parseVietnamDateTime(value, '00:00');
    return value;
  } catch {
    return '';
  }
}

function asRecordOrNull(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default async function BookingsPage({ searchParams }: Props) {
  const params = await searchParams;
  const statusFilter =
    typeof params.status === 'string' ? params.status : undefined;
  const propertyFilter =
    typeof params.property === 'string' ? params.property : undefined;
  const timeFilter = typeof params.time === 'string' ? params.time : undefined; // Legacy: 'THIS_MONTH', 'LAST_MONTH', 'ALL'
  const searchQuery = typeof params.q === 'string' ? params.q : '';
  const autoOpenNew = params.new === '1';

  const rawPage = Array.isArray(params.page) ? params.page[0] : params.page;
  const parsedPage = rawPage ? Number.parseInt(rawPage, 10) : 1;
  const requestedPage =
    Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const rawFrom = parseValidDateParam(params.from);
  const rawTo = parseValidDateParam(params.to);

  const todayStr = getVietnamTodayStr();

  // Build prisma query
  const whereClause: Prisma.BookingWhereInput = {};

  if (statusFilter && statusFilter !== 'ALL') {
    whereClause.status = statusFilter;
  }
  if (propertyFilter && propertyFilter !== 'ALL') {
    whereClause.room = { propertyId: propertyFilter };
  }

  let resolvedFromDate = '';
  let resolvedToDate = '';

  if (rawFrom || rawTo) {
    if (rawFrom && rawTo && rawFrom > rawTo) {
      resolvedFromDate = rawTo;
      resolvedToDate = rawFrom;
    } else {
      resolvedFromDate = rawFrom;
      resolvedToDate = rawTo;
    }

    const checkInFilter: Prisma.DateTimeFilter = {};
    if (resolvedFromDate) {
      checkInFilter.gte = parseVietnamDateTime(resolvedFromDate, '00:00');
    }
    if (resolvedToDate) {
      checkInFilter.lte = new Date(
        parseVietnamDateTime(resolvedToDate, '23:59').getTime() + 59_999
      );
    }
    whereClause.checkIn = checkInFilter;
  } else if (timeFilter === 'THIS_MONTH' || timeFilter === 'LAST_MONTH') {
    const [yearStr, monthStr] = todayStr.split('-');
    const currentYear = Number(yearStr);
    const currentMonth = Number(monthStr);

    const targetYear =
      timeFilter === 'LAST_MONTH' && currentMonth === 1
        ? currentYear - 1
        : currentYear;
    const targetMonth =
      timeFilter === 'LAST_MONTH'
        ? currentMonth === 1
          ? 12
          : currentMonth - 1
        : currentMonth;

    const { start, end, startStr, endStr } = getVietnamMonthBounds(
      targetYear,
      targetMonth
    );
    resolvedFromDate = startStr;
    resolvedToDate = endStr;
    whereClause.checkIn = { gte: start, lte: end };
  }

  const trimmedSearch = searchQuery.trim();
  if (trimmedSearch) {
    whereClause.OR = [
      { id: { contains: trimmedSearch, mode: 'insensitive' } },
      { guest: { firstName: { contains: trimmedSearch, mode: 'insensitive' } } },
      { guest: { lastName: { contains: trimmedSearch, mode: 'insensitive' } } },
      { guest: { phone: { contains: trimmedSearch, mode: 'insensitive' } } },
      { guest: { email: { contains: trimmedSearch, mode: 'insensitive' } } },
      { room: { name: { contains: trimmedSearch, mode: 'insensitive' } } },
      {
        room: {
          property: { name: { contains: trimmedSearch, mode: 'insensitive' } },
        },
      },
    ];
  }

  // Fetch paginated bookings + full-range summary metrics + metadata in parallel
  const [totalCount, summaryGroups, initialPageBookings, properties, rooms] =
    await Promise.all([
      prisma.booking.count({ where: whereClause }),
      prisma.booking.groupBy({
        by: ['status', 'paymentStatus'],
        where: whereClause,
        _count: { _all: true },
        _sum: { totalPrice: true },
      }),
      prisma.booking.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
        skip: (requestedPage - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: {
          room: {
            include: { property: true },
          },
          guest: true,
        },
      }),
      prisma.property.findMany({
        orderBy: { name: 'asc' },
      }),
      prisma.room.findMany({
        select: {
          id: true,
          name: true,
          status: true,
          propertyId: true,
          price: true,
          price2h: true,
          price4h: true,
          priceDaytime: true,
          priceOvernight: true,
          weekendMultiplier: true,
          property: {
            select: { id: true, name: true },
          },
        },
        orderBy: [
          { property: { name: 'asc' } },
          { sortOrder: 'asc' },
          { name: 'asc' },
        ],
      }),
    ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const bookingsRaw =
    requestedPage > totalPages && totalCount > 0
      ? await prisma.booking.findMany({
          where: whereClause,
          orderBy: { createdAt: 'desc' },
          skip: (currentPage - 1) * PAGE_SIZE,
          take: PAGE_SIZE,
          include: {
            room: {
              include: { property: true },
            },
            guest: true,
          },
        })
      : initialPageBookings;

  let activeCount = 0;
  let excludedCount = 0;
  let totalValue = 0;
  let paidValue = 0;
  let paidCount = 0;

  for (const grp of summaryGroups) {
    const grpCount = grp._count._all;
    const grpSum = grp._sum.totalPrice ?? 0;
    if (grp.status === 'CANCELLED' || grp.status === 'NO_SHOW') {
      excludedCount += grpCount;
      continue;
    }
    activeCount += grpCount;
    totalValue += grpSum;
    if (grp.paymentStatus === 'PAID') {
      paidCount += grpCount;
      paidValue += grpSum;
    }
  }

  const serverSummary: BookingSummaryMetrics = {
    count: totalCount,
    activeCount,
    excludedCount,
    totalValue,
    paidValue,
    paidCount,
  };

  const serializedBookings: BookingListItem[] = bookingsRaw.map((b) => ({
    id: b.id,
    roomId: b.roomId,
    createdAt: b.createdAt.toISOString(),
    status: b.status,
    paymentStatus: b.paymentStatus,
    bookingType: b.bookingType,
    source: b.source,
    expiresAt: b.expiresAt ? b.expiresAt.toISOString() : null,
    totalPrice: b.totalPrice,
    checkIn: b.checkIn.toISOString(),
    checkOut: b.checkOut.toISOString(),
    specialReq: b.specialReq,
    note: b.note,
    externalSource: b.externalSource,
    externalId: b.externalId,
    externalMeta: asRecordOrNull(b.externalMeta),
    guest: {
      id: b.guest.id,
      firstName: b.guest.firstName,
      lastName: b.guest.lastName,
      phone: b.guest.phone,
      email: b.guest.email,
    },
    room: {
      id: b.room.id,
      name: b.room.name,
      property: {
        id: b.room.property.id,
        name: b.room.property.name,
      },
    },
  }));

  const allRoomsForMove: CalendarMoveRoomOption[] = rooms.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    propertyId: r.property.id,
    propertyName: r.property.name,
  }));

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-heading font-bold text-[#171310]">
            Quản lý Đặt phòng
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Theo dõi, lọc và xử lý đơn đặt phòng trên toàn bộ cơ sở
          </p>
        </div>
        <AddBookingModal
          rooms={rooms}
          initialOpen={autoOpenNew}
          todayDateStr={todayStr}
        />
      </div>

      <BookingTable
        initialBookings={serializedBookings}
        properties={properties}
        allRooms={allRoomsForMove}
        currentStatus={statusFilter || 'ALL'}
        currentProperty={propertyFilter || 'ALL'}
        initialFromDate={resolvedFromDate}
        initialToDate={resolvedToDate}
        initialSearch={searchQuery}
        currentPage={currentPage}
        totalPages={totalPages}
        totalCount={totalCount}
        pageSize={PAGE_SIZE}
        serverSummary={serverSummary}
      />
    </div>
  );
}
