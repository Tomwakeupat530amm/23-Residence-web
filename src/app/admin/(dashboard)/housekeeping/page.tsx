import React from 'react';
import { prisma } from '@/lib/prisma';
import { getVietnamDateParts, parseVietnamDateTime } from '@/lib/booking';
import HousekeepingClient, {
  type ActiveBookingOption,
  type CleaningTicketItem,
  type HousekeepingRoomItem,
  type ScheduleBookingEntry,
  type ScheduleEntryKind,
} from './HousekeepingClient';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

function diffDateStrDays(fromDateStr: string, toDateStr: string): number {
  const fromMs = Date.parse(`${fromDateStr}T00:00:00Z`);
  const toMs = Date.parse(`${toDateStr}T00:00:00Z`);
  return Math.round((toMs - fromMs) / (24 * 60 * 60 * 1000));
}

function resolveSelectedDate(
  rawDateParam: string | string[] | undefined,
  fallbackDateStr: string
): string {
  const candidate = Array.isArray(rawDateParam)
    ? rawDateParam[0]
    : rawDateParam;
  if (!candidate || !/^\d{4}-\d{2}-\d{2}$/.test(candidate)) {
    return fallbackDateStr;
  }
  try {
    parseVietnamDateTime(candidate, '00:00');
    return candidate;
  } catch {
    return fallbackDateStr;
  }
}

export default async function HousekeepingPage({ searchParams }: PageProps) {
  const resolvedParams = await searchParams;
  const now = new Date();
  const cutoff180Days = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
  const vnParts = getVietnamDateParts(now);
  const todayVnStr = vnParts.dateStr;
  const initialMonth = `${String(vnParts.year).padStart(4, '0')}-${String(vnParts.month).padStart(2, '0')}`;

  const selectedDate = resolveSelectedDate(resolvedParams.date, todayVnStr);
  const dayStart = parseVietnamDateTime(selectedDate, '00:00');
  const dayEnd = new Date(
    parseVietnamDateTime(selectedDate, '23:59').getTime() + 59_999
  );

  const [
    rooms,
    properties,
    activeBookingsRaw,
    scheduleBookingsRaw,
    recentTicketsRaw,
    selectedDateTicketsRaw,
  ] = await Promise.all([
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
          take: 3,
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
    prisma.booking.findMany({
      where: {
        checkOut: { gt: now },
        status: { in: ['CHECKED_IN', 'CONFIRMED'] },
      },
      orderBy: [{ checkIn: 'asc' }],
      select: {
        id: true,
        roomId: true,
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
        room: {
          select: {
            id: true,
            name: true,
            property: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    }),
    prisma.booking.findMany({
      where: {
        checkIn: { lte: dayEnd },
        checkOut: { gt: dayStart },
        status: { in: ['CHECKED_IN', 'CONFIRMED', 'CHECKED_OUT'] },
      },
      orderBy: [{ room: { name: 'asc' } }, { checkIn: 'asc' }],
      select: {
        id: true,
        roomId: true,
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
        room: {
          select: {
            id: true,
            name: true,
            status: true,
            property: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    }),
    prisma.cleaningTicket.findMany({
      where: {
        OR: [
          { createdAt: { gte: cutoff180Days } },
          { status: { in: ['PENDING', 'IN_PROGRESS'] } },
          { scheduledAt: { gte: dayStart, lte: dayEnd } },
        ],
      },
      include: {
        room: {
          select: {
            id: true,
            name: true,
            status: true,
            property: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 300,
    }),
    prisma.cleaningTicket.findMany({
      where: {
        OR: [
          { scheduledAt: { gte: dayStart, lte: dayEnd } },
          {
            scheduledAt: null,
            createdAt: { gte: dayStart, lte: dayEnd },
          },
        ],
      },
      include: {
        room: {
          select: {
            id: true,
            name: true,
            status: true,
            property: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    }),
  ]);

  // Merge recentTicketsRaw and selectedDateTicketsRaw (deduplicated) so past/future scheduled tickets on selectedDate are never clipped
  const ticketMapById = new Map<string, (typeof recentTicketsRaw)[number]>();
  for (const t of recentTicketsRaw) {
    ticketMapById.set(t.id, t);
  }
  for (const t of selectedDateTicketsRaw) {
    if (!ticketMapById.has(t.id)) {
      ticketMapById.set(t.id, t);
    }
  }
  const ticketsRaw = Array.from(ticketMapById.values()).sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  );

  const ticketBookingIds = Array.from(
    new Set(
      ticketsRaw
        .map((t) => t.bookingId)
        .filter((id): id is string => Boolean(id))
    )
  );

  const ticketBookings =
    ticketBookingIds.length > 0
      ? await prisma.booking.findMany({
          where: { id: { in: ticketBookingIds } },
          select: {
            id: true,
            checkIn: true,
            checkOut: true,
            status: true,
            guest: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
        })
      : [];

  const bookingMap = new Map(
    ticketBookings.map((b) => [
      b.id,
      {
        guestName: `${b.guest.lastName} ${b.guest.firstName}`.trim(),
        checkIn: b.checkIn.toISOString(),
        checkOut: b.checkOut.toISOString(),
        status: b.status,
      },
    ])
  );

  const roomItems: HousekeepingRoomItem[] = rooms.map((room) => {
    const nextBooking = room.bookings[0];
    const stayingBooking =
      room.bookings.find(
        (b) =>
          b.status === 'CHECKED_IN' ||
          (b.status === 'CONFIRMED' && b.checkIn <= now && b.checkOut > now)
      ) ?? null;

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
      currentBooking: stayingBooking
        ? {
            id: stayingBooking.id,
            checkIn: stayingBooking.checkIn.toISOString(),
            checkOut: stayingBooking.checkOut.toISOString(),
            status: stayingBooking.status,
            bookingType: stayingBooking.bookingType,
            guestName:
              `${stayingBooking.guest.lastName} ${stayingBooking.guest.firstName}`.trim(),
          }
        : null,
    };
  });

  const activeBookings: ActiveBookingOption[] = activeBookingsRaw.map((b) => ({
    id: b.id,
    roomId: b.roomId,
    roomName: b.room.name,
    propertyName: b.room.property.name,
    checkIn: b.checkIn.toISOString(),
    checkOut: b.checkOut.toISOString(),
    status: b.status,
    bookingType: b.bookingType,
    guestName: `${b.guest.lastName} ${b.guest.firstName}`.trim(),
    isCurrentlyStaying:
      b.status === 'CHECKED_IN' ||
      (b.status === 'CONFIRMED' && b.checkIn <= now && b.checkOut > now),
  }));

  const scheduleEntries: ScheduleBookingEntry[] = scheduleBookingsRaw.map(
    (b) => {
      const checkInDateStr = getVietnamDateParts(b.checkIn).dateStr;
      const checkOutDateStr = getVietnamDateParts(b.checkOut).dateStr;

      let kind: ScheduleEntryKind;
      let stayNightIndex: number | null = null;
      let totalNights: number | null = null;

      if (checkInDateStr < selectedDate && checkOutDateStr > selectedDate) {
        kind = 'STAYOVER';
        stayNightIndex = Math.max(
          1,
          diffDateStrDays(checkInDateStr, selectedDate) + 1
        );
        totalNights = Math.max(
          1,
          diffDateStrDays(checkInDateStr, checkOutDateStr)
        );
      } else if (
        checkInDateStr === selectedDate &&
        checkOutDateStr === selectedDate
      ) {
        kind = 'DAYUSE';
      } else if (checkOutDateStr === selectedDate) {
        kind = 'CHECKOUT';
        totalNights = Math.max(
          1,
          diffDateStrDays(checkInDateStr, checkOutDateStr)
        );
      } else if (
        checkInDateStr === selectedDate &&
        checkOutDateStr > selectedDate
      ) {
        kind = 'CHECKIN';
        totalNights = Math.max(
          1,
          diffDateStrDays(checkInDateStr, checkOutDateStr)
        );
      } else {
        kind = 'STAYOVER';
        stayNightIndex = Math.max(
          1,
          diffDateStrDays(checkInDateStr, selectedDate) + 1
        );
        totalNights = Math.max(
          1,
          diffDateStrDays(checkInDateStr, checkOutDateStr)
        );
      }

      return {
        bookingId: b.id,
        roomId: b.roomId,
        roomName: b.room.name,
        roomStatus: b.room.status,
        propertyId: b.room.property.id,
        propertyName: b.room.property.name,
        guestName: `${b.guest.lastName} ${b.guest.firstName}`.trim(),
        bookingStatus: b.status,
        bookingType: b.bookingType,
        checkIn: b.checkIn.toISOString(),
        checkOut: b.checkOut.toISOString(),
        checkInDateStr,
        checkOutDateStr,
        kind,
        stayNightIndex,
        totalNights,
      };
    }
  );

  const tickets: CleaningTicketItem[] = ticketsRaw.map((t) => {
    const linked = t.bookingId ? bookingMap.get(t.bookingId) : undefined;
    return {
      id: t.id,
      roomId: t.roomId,
      roomName: t.room.name,
      roomStatus: t.room.status,
      propertyId: t.room.property.id,
      propertyName: t.room.property.name,
      bookingId: t.bookingId,
      bookingGuestName: linked?.guestName ?? null,
      type: t.type,
      status: t.status,
      assignee: t.assignee,
      fee: t.fee,
      scheduledAt: t.scheduledAt ? t.scheduledAt.toISOString() : null,
      completedAt: t.completedAt ? t.completedAt.toISOString() : null,
      note: t.note,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-heading text-[#171310] uppercase tracking-wider">
            Phân hệ Buồng phòng
          </h2>
          <p className="text-sm text-[#171310]/60 mt-0.5">
            Quản lý lịch dọn lưu theo ngày, tình trạng phòng, ticket dọn phòng và bảng tính công
          </p>
        </div>
      </div>

      <HousekeepingClient
        rooms={roomItems}
        properties={properties}
        activeBookings={activeBookings}
        tickets={tickets}
        initialMonth={initialMonth}
        todayVnStr={todayVnStr}
        selectedDate={selectedDate}
        scheduleEntries={scheduleEntries}
      />
    </div>
  );
}
