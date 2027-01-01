import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSiteSettings } from '@/lib/settings';
import {
  buildActiveBookingOverlapWhere,
  getVietnamTodayStr,
  parseVietnamDateTime,
} from '@/lib/booking';
import { ensureDayladauFresh } from '@/lib/dayladau';

export const dynamic = 'force-dynamic';

type BusyIntervalKind = 'BOOKING' | 'PENDING' | 'BLOCK' | 'BUFFER';

interface BusyInterval {
  startAt: string;
  endAt: string;
  kind: BusyIntervalKind;
}

const DATE_PARAM_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BUFFER_LOOKBACK_MINUTES = 240;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const now = new Date();

    const rawDate = (searchParams.get('date') || '').trim();
    const dateStr = rawDate || getVietnamTodayStr(now);

    if (!DATE_PARAM_REGEX.test(dateStr)) {
      return NextResponse.json(
        { error: 'Invalid date parameter. Expected YYYY-MM-DD.' },
        { status: 400 }
      );
    }

    let windowStart: Date;
    try {
      windowStart = parseVietnamDateTime(dateStr, '00:00');
    } catch {
      return NextResponse.json(
        { error: 'Invalid calendar date.' },
        { status: 400 }
      );
    }

    const rawHours = (searchParams.get('hours') || '').trim();
    let hours = 24;
    if (rawHours) {
      const parsedHours = Number(rawHours);
      if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
        return NextResponse.json(
          { error: 'Invalid hours parameter. Expected a positive number up to 48.' },
          { status: 400 }
        );
      }
      hours = Math.min(48, Math.max(1, Math.round(parsedHours)));
    }

    const propertyParam = (searchParams.get('property') || 'all').trim();
    const rawGuests = (searchParams.get('guests') || '').trim();
    let guests: number | null = null;
    if (rawGuests) {
      const parsedGuests = parseInt(rawGuests, 10);
      if (!Number.isFinite(parsedGuests) || parsedGuests <= 0) {
        return NextResponse.json(
          { error: 'Invalid guests parameter. Expected a positive integer.' },
          { status: 400 }
        );
      }
      guests = parsedGuests;
    }

    const windowEnd = new Date(windowStart.getTime() + hours * 60 * 60 * 1000);
    await ensureDayladauFresh();
    const settings = await getSiteSettings();

    // Look back by the maximum possible cleaning buffer so trailing BUFFER intervals
    // from bookings/blocks ending right before windowStart are still included.
    const lookbackMinutes = Math.max(
      MAX_BUFFER_LOOKBACK_MINUTES,
      settings.cleaningBufferMinutes ?? 60
    );
    const queryStart = new Date(
      windowStart.getTime() - lookbackMinutes * 60 * 1000
    );

    const [combos, specialDateRules, overrides, rooms] = await Promise.all([
      prisma.pricingCombo.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.specialDateRule.findMany({
        where: { isActive: true },
        orderBy: [{ startDate: 'asc' }],
      }),
      prisma.roomPricingOverride.findMany(),
      prisma.room.findMany({
        where: {
          allowOnlineBooking: true,
          status: { not: 'MAINTENANCE' },
          ...(guests !== null ? { capacity: { gte: guests } } : {}),
          property: {
            status: 'ACTIVE',
            ...(propertyParam && propertyParam !== 'all'
              ? {
                  OR: [{ slug: propertyParam }, { id: propertyParam }],
                }
              : {}),
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: {
          property: {
            select: {
              id: true,
              name: true,
              nameEn: true,
              slug: true,
              address: true,
              cleaningBufferMinutes: true,
            },
          },
          bookings: {
            where: buildActiveBookingOverlapWhere(queryStart, windowEnd, now),
            select: {
              id: true,
              checkIn: true,
              checkOut: true,
              status: true,
            },
            orderBy: { checkIn: 'asc' },
          },
          blocks: {
            where: {
              startAt: { lt: windowEnd },
              endAt: { gt: queryStart },
            },
            select: {
              id: true,
              startAt: true,
              endAt: true,
            },
            orderBy: { startAt: 'asc' },
          },
        },
      }),
    ]);

    const windowStartMs = windowStart.getTime();
    const windowEndMs = windowEnd.getTime();
    const comboCodeById = new Map(combos.map((c) => [c.id, c.code]));
    const overridesByRoomId = new Map<
      string,
      {
        comboId: string;
        comboCode?: string;
        weekdayPrice: number;
        weekendPrice: number;
      }[]
    >();
    for (const ov of overrides) {
      const list = overridesByRoomId.get(ov.roomId) ?? [];
      list.push({
        comboId: ov.comboId,
        comboCode: comboCodeById.get(ov.comboId),
        weekdayPrice: ov.weekdayPrice,
        weekendPrice: ov.weekendPrice,
      });
      overridesByRoomId.set(ov.roomId, list);
    }

    const formattedRooms = rooms.map((room) => {
      const bufferMinutes =
        room.cleaningBufferMinutes ??
        room.property.cleaningBufferMinutes ??
        settings.cleaningBufferMinutes ??
        60;
      const bufferMs = Math.max(0, bufferMinutes) * 60 * 1000;

      const busyIntervals: BusyInterval[] = [];

      const pushWithBuffer = (
        start: Date,
        end: Date,
        kind: 'BOOKING' | 'PENDING' | 'BLOCK'
      ) => {
        const startMs = start.getTime();
        const endMs = end.getTime();
        const overlapsWindow = endMs > windowStartMs && startMs < windowEndMs;

        if (overlapsWindow) {
          busyIntervals.push({
            startAt: start.toISOString(),
            endAt: end.toISOString(),
            kind,
          });
        }

        if (bufferMs > 0) {
          const bufferEnd = new Date(endMs + bufferMs);
          const bufferOverlapsWindow =
            bufferEnd.getTime() > windowStartMs && endMs < windowEndMs;
          if (overlapsWindow || bufferOverlapsWindow) {
            busyIntervals.push({
              startAt: end.toISOString(),
              endAt: bufferEnd.toISOString(),
              kind: 'BUFFER',
            });
          }
        }
      };

      for (const booking of room.bookings) {
        const kind: 'BOOKING' | 'PENDING' =
          booking.status === 'PENDING' ? 'PENDING' : 'BOOKING';
        pushWithBuffer(booking.checkIn, booking.checkOut, kind);
      }

      for (const block of room.blocks) {
        pushWithBuffer(block.startAt, block.endAt, 'BLOCK');
      }

      busyIntervals.sort(
        (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
      );

      return {
        id: room.id,
        propertyId: room.propertyId,
        propertyName: room.property.name,
        propertyNameEn: room.property.nameEn,
        propertySlug: room.property.slug,
        propertyAddress: room.property.address,
        name: room.name,
        nameEn: room.nameEn,
        description: room.description,
        descriptionEn: room.descriptionEn,
        amenities: room.amenities,
        roomType: room.roomType,
        capacity: room.capacity,
        area: room.area,
        bedType: room.bedType,
        bedTypeEn: room.bedTypeEn,
        images: room.images,
        price: room.price,
        price2h: room.price2h,
        price4h: room.price4h,
        priceDaytime: room.priceDaytime,
        priceOvernight: room.priceOvernight,
        hourlyRate: room.hourlyRate,
        weekendHourlyRate: room.weekendHourlyRate,
        weekendMultiplier: room.weekendMultiplier,
        cleaningBufferMinutes: bufferMinutes,
        roomPricingOverrides: overridesByRoomId.get(room.id) ?? [],
        busyIntervals,
      };
    });

    return NextResponse.json({
      settings: {
        slotStepMinutes: settings.slotStepMinutes,
        cleaningBufferMinutes: settings.cleaningBufferMinutes,
        weekendDays: settings.weekendDays,
        holdMinutes: settings.holdMinutes,
        openHour: settings.openHour,
        closeHour: settings.closeHour,
        zaloPhone: settings.zaloPhone,
        hotline: settings.hotline,
        hourlyOvertimeRate: settings.hourlyOvertimeRate,
        extraHourPrice: settings.extraHourPrice,
        losDiscount3NightsPct: settings.losDiscount3NightsPct,
        losDiscount7NightsPct: settings.losDiscount7NightsPct,
        cancellationPolicy: settings.cancellationPolicy,
        cancellationPolicyEn: settings.cancellationPolicyEn,
      },
      windowStart: windowStart.toISOString(),
      windowEnd: windowEnd.toISOString(),
      combos,
      specialDateRules,
      overrides,
      rooms: formattedRooms,
    });
  } catch (error) {
    console.error('Error fetching availability:', error);
    return NextResponse.json(
      { error: 'Failed to load availability' },
      { status: 500 }
    );
  }
}
