import React from 'react';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import BookingTable from './BookingTable';
import AddBookingModal from './AddBookingModal';
import { startOfMonth, endOfMonth, subMonths } from 'date-fns';

export const dynamic = 'force-dynamic';

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default async function BookingsPage({ searchParams }: Props) {
  const params = await searchParams;
  const statusFilter = typeof params.status === 'string' ? params.status : undefined;
  const propertyFilter = typeof params.property === 'string' ? params.property : undefined;
  const timeFilter = typeof params.time === 'string' ? params.time : undefined; // 'THIS_MONTH', 'LAST_MONTH', 'ALL'
  const searchQuery = typeof params.q === 'string' ? params.q : '';

  // Build prisma query
  const whereClause: Prisma.BookingWhereInput = {};

  if (statusFilter && statusFilter !== 'ALL') {
    whereClause.status = statusFilter;
  }
  if (propertyFilter && propertyFilter !== 'ALL') {
    whereClause.room = { propertyId: propertyFilter };
  }

  if (timeFilter === 'THIS_MONTH') {
    const today = new Date();
    whereClause.createdAt = { gte: startOfMonth(today), lte: endOfMonth(today) };
  } else if (timeFilter === 'LAST_MONTH') {
    const lastMonth = subMonths(new Date(), 1);
    whereClause.createdAt = {
      gte: startOfMonth(lastMonth),
      lte: endOfMonth(lastMonth),
    };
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
        currentTime={timeFilter || 'ALL'}
        initialSearch={searchQuery}
      />
    </div>
  );
}
