import React from 'react';
import { prisma } from '@/lib/prisma';
import GuestsClient, { type GuestCRMItem } from './GuestsClient';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;
const MAX_RECENT_BOOKINGS_PER_GUEST = 20;

export default async function GuestsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const resolvedParams = await searchParams;
  const parsedPage = Number.parseInt(resolvedParams?.page ?? '1', 10);
  const requestedPage =
    Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const totalCount = await prisma.guest.count();
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const [revenueAggregate, guests] = await Promise.all([
    prisma.booking.aggregate({
      where: {
        status: {
          notIn: ['CANCELLED', 'NO_SHOW'],
        },
      },
      _sum: {
        totalPrice: true,
      },
    }),
    prisma.guest.findMany({
      orderBy: { createdAt: 'desc' },
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        country: true,
        totalStays: true,
        createdAt: true,
        _count: {
          select: {
            bookings: true,
          },
        },
        bookings: {
          orderBy: { checkIn: 'desc' },
          take: MAX_RECENT_BOOKINGS_PER_GUEST,
          select: {
            id: true,
            bookingType: true,
            checkIn: true,
            checkOut: true,
            totalPrice: true,
            status: true,
            paymentStatus: true,
            source: true,
            specialReq: true,
            createdAt: true,
            room: {
              select: {
                name: true,
                property: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  const guestIds = guests.map((g) => g.id);
  const spentByGuest =
    guestIds.length > 0
      ? await prisma.booking.groupBy({
          by: ['guestId'],
          where: {
            guestId: { in: guestIds },
            status: {
              notIn: ['CANCELLED', 'NO_SHOW'],
            },
          },
          _sum: {
            totalPrice: true,
          },
        })
      : [];

  const spentMap = new Map(
    spentByGuest.map((row) => [row.guestId, row._sum.totalPrice ?? 0])
  );

  const serializedGuests: GuestCRMItem[] = guests.map((g) => {
    const totalBookings = g._count.bookings;
    const totalSpent = spentMap.get(g.id) ?? 0;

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

  const totalRevenue = revenueAggregate._sum.totalPrice ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#a68536]">
            Quan hệ khách hàng (CRM)
          </p>
          <h1 className="mt-0.5 font-heading text-2xl font-bold text-[#171310]">
            Khách Hàng
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Quản lý hồ sơ khách hàng, liên hệ nhanh và tra cứu lịch sử đặt
            phòng.
          </p>
        </div>
      </div>

      <GuestsClient
        guests={serializedGuests}
        totalCount={totalCount}
        currentPage={currentPage}
        pageSize={PAGE_SIZE}
        totalRevenue={totalRevenue}
      />
    </div>
  );
}
