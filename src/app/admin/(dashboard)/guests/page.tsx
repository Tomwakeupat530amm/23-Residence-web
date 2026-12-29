import React from 'react';
import { prisma } from '@/lib/prisma';
import GuestsClient, { type GuestCRMItem } from './GuestsClient';

export const dynamic = 'force-dynamic';

export default async function GuestsPage() {
  const guests = await prisma.guest.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      bookings: {
        orderBy: { checkIn: 'desc' },
        include: {
          room: {
            include: {
              property: true,
            },
          },
        },
      },
    },
  });

  const serializedGuests: GuestCRMItem[] = guests.map((g) => {
    const totalBookings = g.bookings.length;
    const totalSpent = g.bookings.reduce((sum, b) => {
      if (b.status === 'CANCELLED' || b.status === 'NO_SHOW') {
        return sum;
      }
      return sum + b.totalPrice;
    }, 0);

    return {
      id: g.id,
      firstName: g.firstName,
      lastName: g.lastName,
      email: g.email,
      phone: g.phone,
      country: g.country,
      totalStays: g.totalStays,
      totalBookings,
      totalSpent,
      createdAt: g.createdAt.toISOString(),
      bookings: g.bookings.map((b) => ({
        id: b.id,
        bookingType: b.bookingType,
        checkIn: b.checkIn.toISOString(),
        checkOut: b.checkOut.toISOString(),
        totalPrice: b.totalPrice,
        status: b.status,
        paymentStatus: b.paymentStatus,
        source: b.source,
        specialReq: b.specialReq,
        createdAt: b.createdAt.toISOString(),
        roomName: b.room.name,
        propertyName: b.room.property.name,
      })),
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Khách Hàng</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Quản lý hồ sơ khách hàng, liên hệ nhanh và tra cứu lịch sử đặt phòng.
          </p>
        </div>
      </div>

      <GuestsClient guests={serializedGuests} />
    </div>
  );
}
