import React from 'react';
import Link from 'next/link';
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

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getSingleParam(
  value: string | string[] | undefined
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || raw === 'undefined' || raw === 'null') return undefined;
  return raw;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export default async function SearchPage({ searchParams }: Props) {
  const locale = await getLocale();
  const isEn = locale === 'en';
  const t = await getTranslations('Search');
  const params = await searchParams;

  const now = new Date();
  const todayVN = getVietnamTodayStr(now);

  const locationParam =
    getSingleParam(params.location) ||
    getSingleParam(params.property) ||
    'all';
  const roomIdParam = getSingleParam(params.roomId);
  const startAtParam = getSingleParam(params.startAt);
  const endAtParam = getSingleParam(params.endAt);
  const dateParam = getSingleParam(params.date) || getSingleParam(params.checkIn);
  const checkOutParam = getSingleParam(params.checkOut);
  const checkInTimeParam = getSingleParam(params.checkInTime);
  const bookingTypeParam = getSingleParam(params.bookingType);

  const guestsRaw = getSingleParam(params.guests);
  const adultsRaw = getSingleParam(params.adults) || '2';
  const childrenRaw = getSingleParam(params.children) || '0';

  const adultsNum = Math.max(1, parseInt(adultsRaw, 10) || 2);
  const childrenNum = Math.max(0, parseInt(childrenRaw, 10) || 0);
  const totalGuests = guestsRaw
    ? Math.max(1, parseInt(guestsRaw, 10) || 2)
    : adultsNum + childrenNum;

  // Resolve initial date + optional preselected startAt/endAt
  let initialStartAtIso: string | undefined;
  let initialEndAtIso: string | undefined;
  let initialPresetCode: string | undefined;
  let initialDate = todayVN;

  if (startAtParam && endAtParam) {
    const s = new Date(startAtParam);
    const e = new Date(endAtParam);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e > s) {
      initialStartAtIso = s.toISOString();
      initialEndAtIso = e.toISOString();
      const sDate = getVietnamDateParts(s).dateStr;
      initialDate = sDate >= todayVN ? sDate : todayVN;
    }
  } else if (dateParam && DATE_RE.test(dateParam)) {
    initialDate = dateParam >= todayVN ? dateParam : todayVN;
    if (bookingTypeParam) {
      const normalizedType = normalizeBookingType(bookingTypeParam);
      initialPresetCode = normalizedType;
      try {
        const win = resolveBookingWindow({
          checkIn: initialDate,
          checkOut: checkOutParam || undefined,
          bookingType: normalizedType,
          checkInTime: checkInTimeParam || undefined,
          now,
          allowPast: true,
        });
        initialStartAtIso = win.checkIn.toISOString();
        initialEndAtIso = win.checkOut.toISOString();
      } catch {
        // fallback to timeline defaults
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
  const windowEnd = new Date(windowStart.getTime() + 36 * 60 * 60_000);
  // Lookback for bookings that ended just before windowStart but cast a trailing cleaning buffer into windowStart
  const maxBufferMinutes = Math.max(settings.cleaningBufferMinutes || 60, 180);
  const bookingLookbackStart = new Date(
    windowStart.getTime() - maxBufferMinutes * 60_000
  );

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
            ...(locationParam !== 'all' ? { slug: locationParam } : {}),
          },
        },
        include: {
          property: {
            select: {
              id: true,
              slug: true,
              name: true,
              nameEn: true,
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

  const serializedRooms: TimelineRoom[] = dbRooms.map((r) => ({
    id: r.id,
    propertyId: r.propertyId,
    name: r.name,
    nameEn: r.nameEn,
    description: r.description,
    descriptionEn: r.descriptionEn,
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
    <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16">
      <BookingProgress currentStep={1} />

      <div className="container mx-auto px-4 md:px-8">
        {/* Clean Boutique Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-6 gap-4 pb-5 border-b border-[#cba858]/30">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#8a6d29] font-semibold mb-1.5">
              ◆ 23 RESIDENCE •{' '}
              {isEn ? 'LIVE TIME-SLOT BOOKING' : 'CHỌN PHÒNG & KHUNG GIỜ TRỰC QUAN'}
            </p>
            <h1 className="text-2xl md:text-4xl font-heading text-[#171310] uppercase tracking-wider">
              {t('title')}
            </h1>
            <p className="text-xs md:text-sm text-[#6b5e50] mt-1.5 max-w-2xl">
              {isEn
                ? 'Tap any available time slot like booking cinema seats, or choose a quick combo preset — our system automatically calculates the lowest optimal combo price.'
                : 'Chọn trực tiếp khung giờ trống như đặt vé rạp hoặc chọn nhanh gói combo — hệ thống tự động ghép gói có mức giá tiết kiệm nhất cho bạn.'}
            </p>
          </div>
          <Link
            href="/"
            className="px-5 py-2.5 border border-[#cba858] text-[#8a6d29] hover:bg-[#171310] hover:text-[#e6c88a] hover:border-[#171310] transition-colors duration-300 text-xs uppercase tracking-widest font-semibold rounded-sm shrink-0"
          >
            {t('backToHome')}
          </Link>
        </div>

        {/* Interactive Movie-Seat Timeline Experience */}
        <CinemaRoomTimeline
          properties={properties}
          initialRooms={serializedRooms}
          combos={serializedCombos}
          overrides={serializedOverrides}
          specialDateRules={serializedRules}
          settings={settings}
          initialDate={initialDate}
          initialLocation={locationParam}
          initialGuests={totalGuests}
          initialStartAt={initialStartAtIso}
          initialEndAt={initialEndAtIso}
          initialPresetCode={initialPresetCode}
          initialRoomId={roomIdParam}
          serverNowIso={now.toISOString()}
          locale={locale}
        />
      </div>
    </div>
  );
}
