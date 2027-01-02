import React from 'react';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import BookingTable from './BookingTable';
import AddBookingModal from './AddBookingModal';
import {
  getVietnamMonthBounds,
  getVietnamTodayStr,
  parseVietnamDateTime,
} from '@/lib/booking';

export const dynamic = 'force-dynamic';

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

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default async function BookingsPage({ searchParams }: Props) {
  const params = await searchParams;
  const statusFilter = typeof params.status === 'string' ? params.status : undefined;
  const propertyFilter = typeof params.property === 'string' ? params.property : undefined;
  const timeFilter = typeof params.time === 'string' ? params.time : undefined; // Legacy: 'THIS_MONTH', 'LAST_MONTH', 'ALL'
  const searchQuery = typeof params.q === 'string' ? params.q : '';

  const rawFrom = parseValidDateParam(params.from);
  const rawTo = parseValidDateParam(params.to);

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
    const todayStr = getVietnamTodayStr();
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

  // Fetch data
  const [bookings, properties, rooms] = await Promise.all([
    prisma.booking.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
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
        price: true,
        price2h: true,
        price4h: true,
        priceDaytime: true,
        priceOvernight: true,
        weekendMultiplier: true,
        property: {
          select: { name: true },
        },
      },
      orderBy: [{ property: { name: 'asc' } }, { name: 'asc' }],
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center gap-4 flex-wrap">
        <h1 className="text-2xl font-bold text-gray-900">Quản lý Đặt phòng</h1>
        <AddBookingModal rooms={rooms} />
      </div>

      <BookingTable
        initialBookings={bookings}
        properties={properties}
        currentStatus={statusFilter || 'ALL'}
        currentProperty={propertyFilter || 'ALL'}
        initialFromDate={resolvedFromDate}
        initialToDate={resolvedToDate}
        initialSearch={searchQuery}
      />
    </div>
  );
}
