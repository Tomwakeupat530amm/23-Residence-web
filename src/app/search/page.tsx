import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { prisma } from '@/lib/prisma';
import { ensureDayladauFresh } from '@/lib/dayladau';
import { getSiteSettings } from '@/lib/settings';
import { BookingProgress } from '@/components/ui/BookingProgress';
import {
  CinemaRoomTimeline,
  type TimelineRoom,
} from '@/components/booking/CinemaRoomTimeline';
import {
  addDaysToDateStr,
  buildActiveBookingOverlapWhere,
  getVietnamDateParts,
  getVietnamTodayStr,
  normalizeBookingType,
  parseVietnamDateTime,
  resolveBookingWindow,
} from '@/lib/booking';
import type {
  ComboDefinition,
  RoomComboOverride,
  SpecialDateRuleInput,
} from '@/lib/combo-engine';

export const dynamic = 'force-dynamic';

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

type InitialSearchMode = 'hourly' | 'overnight' | 'daily';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getSingleParam(
  value: string | string[] | undefined
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || raw === 'undefined' || raw === 'null') return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseModeParam(raw?: string): InitialSearchMode | undefined {
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower === 'hourly' || lower === 'overnight' || lower === 'daily') {
    return lower;
  }
  return undefined;
}

function diffDays(fromDateStr: string, toDateStr: string): number {
  try {
    const a = parseVietnamDateTime(fromDateStr, '12:00').getTime();
    const b = parseVietnamDateTime(toDateStr, '12:00').getTime();
    return Math.round((b - a) / (24 * 60 * 60_000));
  } catch {
    return 0;
  }
}

export default async function SearchPage({ searchParams }: Props) {
  const locale = await getLocale();
  const isEn = locale === 'en';
  const t = await getTranslations('Search');
  const params = await searchParams;

  const now = new Date();
  const todayVN = getVietnamTodayStr(now);

  const locationParam =
    getSingleParam(params.property) ||
    getSingleParam(params.location) ||
    'all';
  const modeParam = parseModeParam(getSingleParam(params.mode));
  const roomIdParam = getSingleParam(params.roomId);
  const startAtParam = getSingleParam(params.startAt);
  const endAtParam = getSingleParam(params.endAt);
  const checkInParam = getSingleParam(params.checkIn);
  const dateParam = checkInParam || getSingleParam(params.date);
  const checkOutParam = getSingleParam(params.checkOut);
  const checkInTimeParam = getSingleParam(params.checkInTime);
  const comboParam =
    getSingleParam(params.combo) || getSingleParam(params.bookingType);

  const guestsRaw = getSingleParam(params.guests);
  const adultsRaw = getSingleParam(params.adults) || '2';
  const childrenRaw = getSingleParam(params.children) || '0';

  const adultsNum = Math.max(1, parseInt(adultsRaw, 10) || 2);
  const childrenNum = Math.max(0, parseInt(childrenRaw, 10) || 0);
  const totalGuests = guestsRaw
    ? Math.max(1, parseInt(guestsRaw, 10) || 2)
    : adultsNum + childrenNum;

  const hasExplicitQuery = Boolean(
    modeParam ||
      dateParam ||
      checkOutParam ||
      startAtParam ||
      endAtParam ||
      comboParam ||
      roomIdParam ||
      guestsRaw ||
      getSingleParam(params.adults) ||
      getSingleParam(params.property) ||
      getSingleParam(params.location)
  );

  // Resolve initial mode, date range, and optional preselected startAt/endAt
  let initialStartAtIso: string | undefined;
  let initialEndAtIso: string | undefined;
  let initialPresetCode: string | undefined;
  let initialDate = todayVN;
  let initialCheckOutDate: string | undefined;
  let initialMode: InitialSearchMode = modeParam ?? 'hourly';

  if (dateParam && DATE_RE.test(dateParam)) {
    initialDate = dateParam >= todayVN ? dateParam : todayVN;
  }

  if (checkOutParam && DATE_RE.test(checkOutParam) && checkOutParam > initialDate) {
    initialCheckOutDate = checkOutParam;
  }

  if (startAtParam && endAtParam) {
    const s = new Date(startAtParam);
    const e = new Date(endAtParam);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e > s) {
      initialStartAtIso = s.toISOString();
      initialEndAtIso = e.toISOString();
      const sParts = getVietnamDateParts(s);
      const eParts = getVietnamDateParts(e);
      initialDate = sParts.dateStr >= todayVN ? sParts.dateStr : todayVN;
      const dayGap = diffDays(sParts.dateStr, eParts.dateStr);
      if (dayGap >= 1) {
        initialCheckOutDate = eParts.dateStr;
      }
      if (!modeParam) {
        const sHm = `${pad2(sParts.hour)}:${pad2(sParts.minute)}`;
        const eHm = `${pad2(eParts.hour)}:${pad2(eParts.minute)}`;
        if (dayGap === 1 && sHm === '22:00' && eHm === '10:00') {
          initialMode = 'overnight';
          initialPresetCode = 'OVERNIGHT';
        } else if (
          dayGap >= 2 ||
          (dayGap === 1 && sHm === '14:00' && eParts.hour >= 11 && eParts.hour <= 17)
        ) {
          initialMode = 'daily';
          initialPresetCode = 'DAILY';
        } else {
          initialMode = 'hourly';
        }
      }
    }
  } else {
    const upperCombo = comboParam?.toUpperCase();
    if (!modeParam) {
      if (upperCombo === 'OVERNIGHT') {
        initialMode = 'overnight';
      } else if (upperCombo === 'DAILY' || Boolean(initialCheckOutDate)) {
        initialMode = 'daily';
      } else if (
        upperCombo === '2_HOURS' ||
        upperCombo === '4_HOURS' ||
        upperCombo === 'DAYTIME'
      ) {
        initialMode = 'hourly';
      }
    }

    if (upperCombo) {
      const normalizedType = normalizeBookingType(upperCombo);
      initialPresetCode = normalizedType;
      try {
        const win = resolveBookingWindow({
          checkIn: initialDate,
          checkOut: initialCheckOutDate || undefined,
          bookingType: normalizedType,
          checkInTime: checkInTimeParam || undefined,
          now,
          allowPast: true,
        });
        initialStartAtIso = win.checkIn.toISOString();
        initialEndAtIso = win.checkOut.toISOString();
        if (normalizedType === 'DAILY') {
          initialCheckOutDate = win.checkOutDateStr;
        }
      } catch {
        // fallback to client defaults
      }
    } else if (initialMode === 'daily') {
      initialPresetCode = 'DAILY';
      const co = initialCheckOutDate ?? addDaysToDateStr(initialDate, 1);
      initialCheckOutDate = co;
      try {
        const win = resolveBookingWindow({
          checkIn: initialDate,
          checkOut: co,
          bookingType: 'DAILY',
          now,
          allowPast: true,
        });
        initialStartAtIso = win.checkIn.toISOString();
        initialEndAtIso = win.checkOut.toISOString();
      } catch {
        // fallback to client defaults
      }
    } else if (initialMode === 'overnight') {
      initialPresetCode = 'OVERNIGHT';
      try {
        const win = resolveBookingWindow({
          checkIn: initialDate,
          bookingType: 'OVERNIGHT',
          now,
          allowPast: true,
        });
        initialStartAtIso = win.checkIn.toISOString();
        initialEndAtIso = win.checkOut.toISOString();
      } catch {
        // fallback to client defaults
      }
    }
  }

  await ensureDayladauFresh();
  const settings = await getSiteSettings();
  const openHour = Math.max(0, Math.min(23, settings.openHour ?? 0));
  const windowStart = parseVietnamDateTime(
    initialDate,
    `${pad2(openHour)}:00`
  );
  const defaultWindowEnd = new Date(windowStart.getTime() + 36 * 60 * 60_000);
  const maxSsrWindowEnd = new Date(windowStart.getTime() + 8 * 24 * 60 * 60_000);
  const desiredEndMs = initialEndAtIso
    ? Math.min(
        maxSsrWindowEnd.getTime(),
        Date.parse(initialEndAtIso) + 4 * 60 * 60_000
      )
    : defaultWindowEnd.getTime();
  const windowEnd = new Date(
    Math.max(defaultWindowEnd.getTime(), desiredEndMs)
  );

  // Lookback for bookings that ended just before windowStart but cast a trailing cleaning buffer into windowStart
  const maxBufferMinutes = Math.max(settings.cleaningBufferMinutes || 60, 180);
  const bookingLookbackStart = new Date(
    windowStart.getTime() - maxBufferMinutes * 60_000
  );

  const filterByProperty =
    Boolean(locationParam) && locationParam.toLowerCase() !== 'all';

  const [properties, dbCombos, dbOverrides, dbSpecialRules, dbRooms] =
    await Promise.all([
      prisma.property.findMany({
        where: { status: 'ACTIVE' },
        select: {
          id: true,
          slug: true,
          name: true,
          nameEn: true,
          address: true,
          cleaningBufferMinutes: true,
        },
        orderBy: { name: 'asc' },
      }),
      prisma.pricingCombo.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.roomPricingOverride.findMany({
        select: {
          roomId: true,
          comboId: true,
          weekdayPrice: true,
          weekendPrice: true,
        },
      }),
      prisma.specialDateRule.findMany({
        where: {
          isActive: true,
          endDate: { gte: windowStart },
        },
        orderBy: { startDate: 'asc' },
      }),
      prisma.room.findMany({
        where: {
          allowOnlineBooking: true,
          status: { not: 'MAINTENANCE' },
          capacity: { gte: totalGuests },
          property: {
            status: 'ACTIVE',
            ...(filterByProperty
              ? {
                  OR: [{ slug: locationParam }, { id: locationParam }],
                }
              : {}),
          },
        },
        include: {
          property: {
            select: {
              id: true,
              slug: true,
              name: true,
              nameEn: true,
              address: true,
              cleaningBufferMinutes: true,
            },
          },
          bookings: {
            where: buildActiveBookingOverlapWhere(
              bookingLookbackStart,
              windowEnd,
              now
            ),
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
              endAt: { gt: windowStart },
            },
            select: {
              id: true,
              startAt: true,
              endAt: true,
              reason: true,
            },
            orderBy: { startAt: 'asc' },
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { price: 'asc' }],
      }),
    ]);

  const matchedProp = filterByProperty
    ? properties.find(
        (p) => p.slug === locationParam || p.id === locationParam
      )
    : undefined;
  const resolvedLocationSlug = matchedProp ? matchedProp.slug : 'all';

  const serializedRooms: TimelineRoom[] = dbRooms.map((r) => ({
    id: r.id,
    propertyId: r.propertyId,
    name: r.name,
    nameEn: r.nameEn,
    description: r.description,
    descriptionEn: r.descriptionEn,
    amenities: r.amenities,
    roomType: r.roomType,
    capacity: r.capacity,
    area: r.area,
    bedType: r.bedType,
    bedTypeEn: r.bedTypeEn,
    images: r.images,
    status: r.status,
    price: r.price,
    price2h: r.price2h,
    price4h: r.price4h,
    priceDaytime: r.priceDaytime,
    priceOvernight: r.priceOvernight,
    weekendMultiplier: r.weekendMultiplier,
    hourlyRate: r.hourlyRate,
    weekendHourlyRate: r.weekendHourlyRate,
    cleaningBufferMinutes: r.cleaningBufferMinutes,
    sortOrder: r.sortOrder,
    property: {
      id: r.property.id,
      slug: r.property.slug,
      name: r.property.name,
      nameEn: r.property.nameEn,
      address: r.property.address,
      cleaningBufferMinutes: r.property.cleaningBufferMinutes,
    },
    bookings: r.bookings.map((b) => ({
      id: b.id,
      checkIn: b.checkIn.toISOString(),
      checkOut: b.checkOut.toISOString(),
      status: b.status,
    })),
    blocks: r.blocks.map((blk) => ({
      id: blk.id,
      startAt: blk.startAt.toISOString(),
      endAt: blk.endAt.toISOString(),
      reason: blk.reason,
    })),
  }));

  const serializedCombos: ComboDefinition[] = dbCombos.map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    nameEn: c.nameEn,
    kind: c.kind,
    durationMinutes: c.durationMinutes,
    startTime: c.startTime,
    endTime: c.endTime,
    crossDay: c.crossDay,
    weekdayMultiplier: c.weekdayMultiplier,
    weekendMultiplier: c.weekendMultiplier,
    defaultWeekdayPrice: c.defaultWeekdayPrice,
    defaultWeekendPrice: c.defaultWeekendPrice,
    propertyId: c.propertyId,
    roomType: c.roomType,
    roomId: c.roomId,
    dayMask: c.dayMask,
    allowCombine: c.allowCombine,
    isActive: c.isActive,
    sortOrder: c.sortOrder,
  }));

  const serializedOverrides: RoomComboOverride[] = dbOverrides.map((o) => ({
    roomId: o.roomId,
    comboId: o.comboId,
    weekdayPrice: o.weekdayPrice,
    weekendPrice: o.weekendPrice,
  }));

  const serializedRules: SpecialDateRuleInput[] = dbSpecialRules.map((r) => ({
    id: r.id,
    name: r.name,
    startDate: r.startDate.toISOString(),
    endDate: r.endDate.toISOString(),
    multiplier: r.multiplier,
    fixedOverridePrice: r.fixedOverridePrice,
    propertyId: r.propertyId,
    roomType: r.roomType,
    roomId: r.roomId,
    isActive: r.isActive,
  }));

  return (
    <div className="min-h-screen bg-[#FDFBF7] pt-20 md:pt-24 pb-16 overflow-x-clip">
      <div className="-mt-2 mb-1 sm:-mt-1 sm:mb-2">
        <BookingProgress currentStep={1} />
      </div>

      <div className="container mx-auto px-3 sm:px-6 md:px-8 max-w-6xl">
        {/* Clean Minimalist Header */}
        <div className="flex items-center justify-between gap-2.5 sm:gap-4 mb-4 sm:mb-5 pb-3 sm:pb-3.5 border-b border-[#cba858]/25">
          <h1 className="text-2xl sm:text-3xl font-heading text-[#171310] tracking-wide leading-tight min-w-0">
            {isEn ? 'Choose an Available Room' : 'Chọn phòng trống'}
          </h1>
          <Link
            href="/"
            aria-label={t('backToHome')}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-2.5 sm:px-3.5 py-2 border border-[#cba858]/50 text-[#8a6d29] hover:bg-[#171310] hover:text-[#e6c88a] hover:border-[#171310] active:scale-[0.98] touch-manipulation transition-all duration-200 text-[11px] sm:text-xs uppercase tracking-wider font-semibold rounded-lg shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">{isEn ? 'Home' : 'Trang chủ'}</span>
            <span className="hidden sm:inline">{t('backToHome')}</span>
          </Link>
        </div>

        {/* Room-First Mode-Adaptive Search & Timeline Experience */}
        <CinemaRoomTimeline
          properties={properties}
          initialRooms={serializedRooms}
          combos={serializedCombos}
          overrides={serializedOverrides}
          specialDateRules={serializedRules}
          settings={settings}
          initialDate={initialDate}
          initialCheckOutDate={initialCheckOutDate}
          initialMode={initialMode}
          initialLocation={resolvedLocationSlug}
          initialGuests={totalGuests}
          initialStartAt={initialStartAtIso}
          initialEndAt={initialEndAtIso}
          initialPresetCode={initialPresetCode}
          initialRoomId={roomIdParam}
          hasExplicitQuery={hasExplicitQuery}
          serverNowIso={now.toISOString()}
          locale={locale}
        />
      </div>
    </div>
  );
}
