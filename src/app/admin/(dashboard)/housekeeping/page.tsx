import React from 'react';
import { prisma } from '@/lib/prisma';
import HousekeepingClient, {
  type HousekeepingRoomItem,
} from './HousekeepingClient';

export const dynamic = 'force-dynamic';

export default async function HousekeepingPage() {
  const now = new Date();

  const [rooms, properties] = await Promise.all([
    prisma.room.findMany({
      include: {
        property: {
          select: {
            id: true,
            name: true,
          },
        },
        bookings: {
          where: {
            checkOut: { gt: now },
            OR: [
              { status: { in: ['CONFIRMED', 'CHECKED_IN'] } },
              {
                status: 'PENDING',
                OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
              },
            ],
          },
          orderBy: { checkIn: 'asc' },
          take: 1,
          select: {
            id: true,
            checkIn: true,
            checkOut: true,
            status: true,
            bookingType: true,
            guest: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
      orderBy: [{ property: { name: 'asc' } }, { name: 'asc' }],
    }),
    prisma.property.findMany({
      select: {
        id: true,
        name: true,
      },
      orderBy: { name: 'asc' },
    }),
  ]);

  const roomItems: HousekeepingRoomItem[] = rooms.map((room) => {
    const nextBooking = room.bookings[0];
    return {
      id: room.id,
      name: room.name,
      status: room.status,
      roomType: room.roomType,
      bedType: room.bedType,
      area: room.area,
      property: room.property,
      nextBooking: nextBooking
        ? {
            id: nextBooking.id,
            checkIn: nextBooking.checkIn.toISOString(),
            checkOut: nextBooking.checkOut.toISOString(),
            status: nextBooking.status,
            bookingType: nextBooking.bookingType,
            guestName:
              `${nextBooking.guest.lastName} ${nextBooking.guest.firstName}`.trim(),
          }
        : null,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-heading text-text-dark uppercase tracking-wider">
          Phân hệ Buồng phòng
        </h2>
      </div>

      <HousekeepingClient rooms={roomItems} properties={properties} />
    </div>
  );
}
