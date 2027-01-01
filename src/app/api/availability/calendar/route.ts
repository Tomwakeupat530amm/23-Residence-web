import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSiteSettings } from '@/lib/settings';
import {
  buildActiveBookingOverlapWhere,
  getVietnamTodayStr,
  parseVietnamDateTime,
} from '@/lib/booking';
import { ensureDayladauFresh } from '@/lib/dayladau';
import {
  buildCalendarMonthDates,
  computeCalendarAvailability,
  MONTH_PARAM_REGEX,
} from '@/lib/calendar-availability';
import { DEFAULT_WEEKEND_DAYS } from '@/lib/combo-engine';
import type { CalendarAvailabilityResponse } from '@/lib/search-ui-types';

export const dynamic = 'force-dynamic';

const MAX_BUFFER_LOOKBACK_MINUTES = 240;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const now = new Date();
    const todayStr = getVietnamTodayStr(now);

    const rawMonth = (searchParams.get('month') || '').trim();
    const startMonth = rawMonth || todayStr.slice(0, 7);
    if (!MONTH_PARAM_REGEX.test(startMonth)) {
      return NextResponse.json(
        { error: 'Invalid month parameter. Expected YYYY-MM.' },
        { status: 400 }
      );
    }

    const rawMonths = (searchParams.get('months') || '').trim();
    let months = 2;
    if (rawMonths) {
      const parsed = Number(rawMonths);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        return NextResponse.json(
          { error: 'Invalid months parameter. Expected an integer between 1 and 3.' },
          { status: 400 }
        );
      }
      months = Math.min(3, Math.max(1, Math.round(parsed)));
    }

    const rawProperty = (
      searchParams.get('propertyId') ||
      searchParams.get('property') ||
      'ALL'
    ).trim();
    const filterByProperty =
      Boolean(rawProperty) && rawProperty.toLowerCase() !== 'all';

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

    await ensureDayladauFresh();
    const settings = await getSiteSettings();

    const { firstDateStr, endExclusiveDateStr } = buildCalendarMonthDates(
      startMonth,
      months
    );
    const lookbackMinutes = Math.max(
      MAX_BUFFER_LOOKBACK_MINUTES,
      settings.cleaningBufferMinutes ?? 60
    );
    const queryStart = new Date(
      parseVietnamDateTime(firstDateStr, '00:00').getTime() -
        lookbackMinutes * 60_000
    );
    const queryEnd = new Date(
      parseVietnamDateTime(endExclusiveDateStr, '11:00').getTime() +
        lookbackMinutes * 60_000
    );

    const [dailyCombo, specialDateRules, rooms] = await Promise.all([
      prisma.pricingCombo.findFirst({
        where: { isActive: true, code: 'DAILY' },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.specialDateRule.findMany({
        where: {
          isActive: true,
          startDate: { lte: queryEnd },
          endDate: { gte: queryStart },
        },
        orderBy: [{ startDate: 'asc' }],
      }),
      prisma.room.findMany({
        where: {
          allowOnlineBooking: true,
          status: { not: 'MAINTENANCE' },
          ...(guests !== null ? { capacity: { gte: guests } } : {}),
          property: {
            status: 'ACTIVE',
            ...(filterByProperty
              ? {
                  OR: [{ id: rawProperty }, { slug: rawProperty }],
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
              cleaningBufferMinutes: true,
            },
          },
          comboOverrides: {
            select: {
              roomId: true,
              comboId: true,
              weekdayPrice: true,
              weekendPrice: true,
            },
          },
          bookings: {
            where: buildActiveBookingOverlapWhere(queryStart, queryEnd, now),
            select: {
              checkIn: true,
              checkOut: true,
              status: true,
              expiresAt: true,
            },
          },
          blocks: {
            where: {
              startAt: { lt: queryEnd },
              endAt: { gt: queryStart },
            },
            select: {
              startAt: true,
              endAt: true,
            },
          },
        },
      }),
    ]);

    const weekendDays =
      settings.weekendDays && settings.weekendDays.length > 0
        ? settings.weekendDays
        : DEFAULT_WEEKEND_DAYS;

    const { dates, branchCounts } = computeCalendarAvailability({
      startMonth,
      months,
      todayStr,
      now,
      weekendDays,
      defaultCleaningBufferMinutes: settings.cleaningBufferMinutes ?? 60,
      dailyCombo,
      specialDateRules,
      rooms: rooms.map((room) => ({
        id: room.id,
        propertyId: room.propertyId,
        propertyName: room.property.name,
        roomType: room.roomType,
        price: room.price,
        price2h: room.price2h,
        price4h: room.price4h,
        priceDaytime: room.priceDaytime,
        priceOvernight: room.priceOvernight,
        weekendMultiplier: room.weekendMultiplier,
        hourlyRate: room.hourlyRate,
        weekendHourlyRate: room.weekendHourlyRate,
        cleaningBufferMinutes:
          room.cleaningBufferMinutes ??
          room.property.cleaningBufferMinutes ??
          settings.cleaningBufferMinutes ??
          60,
        overrides: room.comboOverrides,
        bookings: room.bookings,
        blocks: room.blocks,
      })),
    });

    const payload: CalendarAvailabilityResponse = {
      startMonth,
      months,
      weekendDays,
      losDiscount3NightsPct: settings.losDiscount3NightsPct,
      losDiscount7NightsPct: settings.losDiscount7NightsPct,
      dates,
      branchCounts,
    };

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      },
    });
  } catch (error) {
    console.error('Error fetching calendar availability:', error);
    return NextResponse.json(
      { error: 'Failed to load calendar availability' },
      { status: 500 }
    );
  }
}
