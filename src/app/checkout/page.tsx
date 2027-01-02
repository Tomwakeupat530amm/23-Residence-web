import { prisma } from '@/lib/prisma';
import Image from 'next/image';
import { createBooking } from './actions';
import { BookingProgress } from '@/components/ui/BookingProgress';
import { SubmitBookingButton } from '@/components/checkout/SubmitBookingButton';
import { getLocale, getTranslations } from 'next-intl/server';
import Link from 'next/link';
import {
  buildZaloUrl,
  formatVietnamDateTime,
  getPackageLabel,
  getVietnamDateParts,
  normalizeBookingType,
  resolveBookingWindow,
  type BookingType,
} from '@/lib/booking';
import {
  calculateOptimalComboQuote,
  DEFAULT_WEEKEND_DAYS,
  type ComboDefinition,
  type QuoteResult,
  type QuoteSettings,
  type RoomComboOverride,
  type SpecialDateRuleInput,
} from '@/lib/combo-engine';
import { getSiteSettings } from '@/lib/settings';
import {
  ChevronDown,
  Clock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

export const dynamic = 'force-dynamic';

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

const DEFAULT_FALLBACK_COMBOS: ComboDefinition[] = [
  {
    id: 'default-2h',
    code: '2_HOURS',
    name: '2 giờ tặng 1 giờ',
    nameEn: '2 Hours (+1 Free)',
    kind: 'FIXED_DURATION',
    durationMinutes: 180,
    crossDay: false,
    weekdayMultiplier: 0.44,
    weekendMultiplier: 0.5,
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'default-4h',
    code: '4_HOURS',
    name: 'Combo 4 giờ',
    nameEn: '4 Hours Combo',
    kind: 'FIXED_DURATION',
    durationMinutes: 240,
    crossDay: false,
    weekdayMultiplier: 0.52,
    weekendMultiplier: 0.58,
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'default-daytime',
    code: 'DAYTIME',
    name: 'Trong ngày (11h-20h)',
    nameEn: 'Daytime (11:00-20:00)',
    kind: 'FIXED_WINDOW',
    startTime: '11:00',
    endTime: '20:00',
    crossDay: false,
    weekdayMultiplier: 0.78,
    weekendMultiplier: 0.9,
    isActive: true,
    sortOrder: 3,
  },
  {
    id: 'default-overnight',
    code: 'OVERNIGHT',
    name: 'Qua đêm (22h-10h)',
    nameEn: 'Overnight (22:00-10:00)',
    kind: 'FIXED_WINDOW',
    startTime: '22:00',
    endTime: '10:00',
    crossDay: true,
    weekdayMultiplier: 0.75,
    weekendMultiplier: 0.88,
    isActive: true,
    sortOrder: 4,
  },
  {
    id: 'default-daily',
    code: 'DAILY',
    name: 'Ngày đêm (14h-11h)',
    nameEn: 'Daily (14:00-11:00)',
    kind: 'FIXED_WINDOW',
    startTime: '14:00',
    endTime: '11:00',
    crossDay: true,
    weekdayMultiplier: 1.0,
    weekendMultiplier: 1.1,
    isActive: true,
    sortOrder: 5,
  },
];

const LEGACY_BOOKING_TYPES: BookingType[] = [
  'DAILY',
  '2_HOURS',
  '4_HOURS',
  'DAYTIME',
  'OVERNIGHT',
];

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

function formatVnHm(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '--:--';
  const p = getVietnamDateParts(d);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

function formatVnHmDdMm(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '--:--';
  const p = getVietnamDateParts(d);
  return `${pad2(p.hour)}:${pad2(p.minute)} ${pad2(p.day)}/${pad2(p.month)}`;
}

function diffVietnamCalendarDays(
  startDateStr: string,
  endDateStr: string
): number {
  const inUtc = Date.parse(`${startDateStr}T00:00:00Z`);
  const outUtc = Date.parse(`${endDateStr}T00:00:00Z`);
  if (Number.isNaN(inUtc) || Number.isNaN(outUtc)) return 0;
  return Math.max(0, Math.round((outUtc - inUtc) / (24 * 3600 * 1000)));
}

function roundToThousand(amount: number): number {
  if (amount >= 1000) {
    return Math.round(amount / 1000) * 1000;
  }
  return Math.round(amount);
}

interface LosDiscountInfo {
  minNights: number;
  pct: number;
  amount: number;
  label: string | null;
}

interface NightlyBreakdownItem {
  dateStr: string;
  isWeekend: boolean;
  price: number;
  comboName: string;
}

type QuoteWithExtensions = QuoteResult & {
  subtotalBeforeDiscount?: number;
  losDiscount?: LosDiscountInfo | null;
  nightlyBreakdown?: NightlyBreakdownItem[];
  nightCount?: number;
};

function buildNightlySummary(params: {
  nightlyBreakdown: NightlyBreakdownItem[];
  nightCount: number;
  netTotalPrice: number;
  hasLosDiscount: boolean;
  isEn: boolean;
  formatVnd: (amount: number) => string;
}): { groupedLine: string; avgPerNightLabel: string } | null {
  const {
    nightlyBreakdown,
    nightCount,
    netTotalPrice,
    hasLosDiscount,
    isEn,
    formatVnd,
  } = params;

  const effectiveNights =
    nightlyBreakdown.length >= 2 ? nightlyBreakdown.length : nightCount;
  if (effectiveNights < 2) return null;

  const parts: string[] = [];
  if (nightlyBreakdown.length >= 2) {
    const weekdayNights = nightlyBreakdown.filter((n) => !n.isWeekend);
    const weekendNights = nightlyBreakdown.filter((n) => n.isWeekend);

    const formatGroup = (items: NightlyBreakdownItem[], weekend: boolean) => {
      const count = items.length;
      const sum = items.reduce((acc, item) => acc + item.price, 0);
      const firstPrice = items[0].price;
      const allSamePrice = items.every(
        (item) => Math.round(item.price) === Math.round(firstPrice)
      );
      const unitOrAvg = allSamePrice
        ? Math.round(firstPrice)
        : roundToThousand(sum / count);
      const priceText = allSamePrice
        ? formatVnd(unitOrAvg)
        : `~${formatVnd(unitOrAvg)}`;

      if (isEn) {
        const dayLabel = weekend ? 'Fri–Sun' : 'Mon–Thu';
        const nightWord = count > 1 ? 'nights' : 'night';
        return `${count} ${dayLabel} ${nightWord} (${priceText})`;
      }
      const dayLabel = weekend ? 'T6–CN' : 'T2–T5';
      return `${count} đêm ${dayLabel} (${priceText})`;
    };

    if (weekdayNights.length > 0) {
      parts.push(formatGroup(weekdayNights, false));
    }
    if (weekendNights.length > 0) {
      parts.push(formatGroup(weekendNights, true));
    }
  }

  const breakdownSum = nightlyBreakdown.reduce((acc, n) => acc + n.price, 0);
  const avgBase =
    hasLosDiscount || nightlyBreakdown.length < 2
      ? netTotalPrice / effectiveNights
      : breakdownSum / nightlyBreakdown.length;
  const avgRounded = roundToThousand(avgBase);
  const avgPerNightLabel = isEn
    ? `~${formatVnd(avgRounded)}/night`
    : `~${formatVnd(avgRounded)}/đêm`;

  const groupedLine =
    parts.length > 0
      ? parts.join(' + ')
      : isEn
        ? `${effectiveNights}-night stay`
        : `Lưu trú ${effectiveNights} đêm`;

  return { groupedLine, avgPerNightLabel };
}

function formatDurationHuman(minutes: number, isEn: boolean): string {
  if (minutes <= 0) return isEn ? '0h' : '0 giờ';
  const totalHours = minutes / 60;
  if (totalHours >= 24) {
    const days = Math.floor(totalHours / 24);
    const remHours = Math.round((totalHours - days * 24) * 10) / 10;
    if (remHours <= 0) {
      return isEn
        ? `${days} ${days > 1 ? 'days' : 'day'}`
        : `${days} ngày`;
    }
    return isEn ? `${days}d ${remHours}h` : `${days} ngày ${remHours} giờ`;
  }
  const rounded = Number.isInteger(totalHours)
    ? String(totalHours)
    : totalHours.toFixed(1);
  return isEn ? `${rounded}h` : `${rounded} giờ`;
}

export default async function CheckoutPage({ searchParams }: Props) {
  const locale = await getLocale();
  const isEn = locale === 'en';
  const t = await getTranslations('Checkout');
  const params = await searchParams;

  const roomId = getSingleParam(params.roomId);
  const location = getSingleParam(params.location) || 'all';
  const startAtParam = getSingleParam(params.startAt);
  const endAtParam = getSingleParam(params.endAt);
  const checkInStr = getSingleParam(params.checkIn);
  const checkOutStr = getSingleParam(params.checkOut);
  const bookingTypeRaw = getSingleParam(params.bookingType);
  const bookingType = normalizeBookingType(bookingTypeRaw);
  const checkInTime = getSingleParam(params.checkInTime) || '';
  const guestsParam = getSingleParam(params.guests);
  const adultsRaw = getSingleParam(params.adults) || guestsParam || '2';
  const childrenRaw = getSingleParam(params.children) || '0';
  const errorParam = getSingleParam(params.error);

  const adultsNum = Math.max(1, parseInt(adultsRaw, 10) || 2);
  const childrenNum = Math.max(0, parseInt(childrenRaw, 10) || 0);
  const totalGuests = adultsNum + childrenNum;

  const now = new Date();
  let startDate: Date | null = null;
  let endDate: Date | null = null;
  let detectedDateError: string | undefined;
  let isCustomIsoRange = false;

  if (startAtParam && endAtParam) {
    isCustomIsoRange = true;
    const s = new Date(startAtParam);
    const e = new Date(endAtParam);
    if (
      Number.isNaN(s.getTime()) ||
      Number.isNaN(e.getTime()) ||
      e.getTime() <= s.getTime()
    ) {
      detectedDateError = 'invalid_date';
    } else {
      startDate = s;
      endDate = e;
      if (s.getTime() < now.getTime() - 5 * 60_000) {
        detectedDateError = 'past_time';
      }
    }
  } else if (checkInStr) {
    try {
      const win = resolveBookingWindow({
        checkIn: checkInStr,
        checkOut: checkOutStr || undefined,
        bookingType,
        checkInTime: checkInTime || undefined,
        now,
        allowPast: false,
      });
      startDate = win.checkIn;
      endDate = win.checkOut;
    } catch (err) {
      const code = err instanceof Error ? err.message : 'INVALID_DATE';
      if (code === 'PAST_DATE' || code === 'PAST_TIME') {
        detectedDateError = code === 'PAST_DATE' ? 'past_date' : 'past_time';
        try {
          const fallbackWin = resolveBookingWindow({
            checkIn: checkInStr,
            checkOut: checkOutStr || undefined,
            bookingType,
            checkInTime: checkInTime || undefined,
            now,
            allowPast: true,
          });
          startDate = fallbackWin.checkIn;
          endDate = fallbackWin.checkOut;
        } catch {
          startDate = null;
          endDate = null;
        }
      } else {
        detectedDateError = 'invalid_date';
      }
    }
  }

  // Build "Quay lại" URL preserving all relevant params
  const searchBackParams = new URLSearchParams({
    location,
    guests: String(totalGuests),
    adults: String(adultsNum),
    children: String(childrenNum),
  });
  if (roomId) searchBackParams.set('roomId', roomId);
  if (startDate && endDate) {
    searchBackParams.set('startAt', startDate.toISOString());
    searchBackParams.set('endAt', endDate.toISOString());
    searchBackParams.set('date', getVietnamDateParts(startDate).dateStr);
  } else if (checkInStr) {
    searchBackParams.set('date', checkInStr);
    searchBackParams.set('checkIn', checkInStr);
    if (checkOutStr) searchBackParams.set('checkOut', checkOutStr);
    if (bookingTypeRaw) searchBackParams.set('bookingType', bookingType);
    if (checkInTime) searchBackParams.set('checkInTime', checkInTime);
  }
  const searchBackUrl = `/search?${searchBackParams.toString()}`;

  if (!roomId || (!startAtParam && !checkInStr)) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] pt-10 sm:pt-16 pb-16 px-4 text-center overflow-x-clip">
        <div className="max-w-md mx-auto bg-white p-6 sm:p-8 shadow-sm border border-[#cba858]/30 rounded-sm">
          <h1 className="text-2xl font-heading text-text-dark mb-3">
            {isEn ? 'Missing booking information' : 'Thiếu thông tin đặt phòng'}
          </h1>
          <p className="text-sm text-gray-600 mb-6">
            {isEn
              ? 'Please select a room and valid time slot from the search page.'
              : 'Vui lòng chọn phòng và khung giờ lưu trú hợp lệ từ trang tìm kiếm.'}
          </p>
          <Link
            href={searchBackUrl}
            className="inline-flex min-h-[48px] items-center justify-center px-6 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/40 uppercase text-xs tracking-widest font-semibold hover:bg-[#cba858] hover:text-[#171310] transition-colors touch-manipulation"
          >
            {isEn ? 'Back to Search' : 'Quay lại chọn phòng'}
          </Link>
        </div>
      </div>
    );
  }

  if (!startDate || !endDate) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] pt-10 sm:pt-16 pb-16 px-4 text-center overflow-x-clip">
        <div className="max-w-md mx-auto bg-white p-6 sm:p-8 shadow-sm border border-[#cba858]/30 rounded-sm">
          <h1 className="text-2xl font-heading text-text-dark mb-3">
            {isEn
              ? 'Invalid booking dates or time'
              : 'Ngày hoặc giờ đặt phòng không hợp lệ'}
          </h1>
          <p className="text-sm text-gray-600 mb-6">
            {isEn
              ? 'Please return to the search page and choose a valid check-in and check-out schedule.'
              : 'Vui lòng quay lại trang tìm kiếm để chọn lịch nhận phòng và trả phòng hợp lệ.'}
          </p>
          <Link
            href={searchBackUrl}
            className="inline-flex min-h-[48px] items-center justify-center px-6 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/40 uppercase text-xs tracking-widest font-semibold hover:bg-[#cba858] hover:text-[#171310] transition-colors touch-manipulation"
          >
            {isEn ? 'Back to Search' : 'Quay lại tìm phòng'}
          </Link>
        </div>
      </div>
    );
  }

  const [room, settings, dbCombos, dbOverrides, dbSpecialRules] =
    await Promise.all([
      prisma.room.findUnique({
        where: { id: roomId },
        include: { property: true },
      }),
      getSiteSettings(),
      prisma.pricingCombo.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.roomPricingOverride.findMany({
        where: { roomId },
      }),
      prisma.specialDateRule.findMany({
        where: { isActive: true },
        orderBy: { startDate: 'asc' },
      }),
    ]);

  if (!room) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] pt-10 sm:pt-16 pb-16 px-4 text-center overflow-x-clip">
        <div className="max-w-md mx-auto bg-white p-6 sm:p-8 shadow-sm border border-[#cba858]/30 rounded-sm">
          <h1 className="text-2xl font-heading text-text-dark mb-3">
            {isEn ? 'Room not found' : 'Không tìm thấy phòng'}
          </h1>
          <p className="text-sm text-gray-600 mb-6">
            {isEn
              ? 'The room you selected is no longer available.'
              : 'Phòng bạn chọn không còn tồn tại hoặc đã bị gỡ.'}
          </p>
          <Link
            href={searchBackUrl}
            className="inline-flex min-h-[48px] items-center justify-center px-6 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/40 uppercase text-xs tracking-widest font-semibold hover:bg-[#cba858] hover:text-[#171310] transition-colors touch-manipulation"
          >
            {isEn ? 'Back to Search' : 'Quay lại tìm phòng'}
          </Link>
        </div>
      </div>
    );
  }

  const isMaintenance = room.status === 'MAINTENANCE';
  const isCapacityExceeded = totalGuests > room.capacity;
  const isBlockedOnLoad =
    isMaintenance ||
    isCapacityExceeded ||
    detectedDateError === 'past_date' ||
    detectedDateError === 'past_time' ||
    detectedDateError === 'invalid_date';

  const combosForQuote: ComboDefinition[] =
    dbCombos.length > 0
      ? dbCombos.map((c) => ({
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
        }))
      : DEFAULT_FALLBACK_COMBOS;

  const overridesForQuote: RoomComboOverride[] = dbOverrides.map((o) => ({
    roomId: o.roomId,
    comboId: o.comboId,
    weekdayPrice: o.weekdayPrice,
    weekendPrice: o.weekendPrice,
  }));

  const rulesForQuote: SpecialDateRuleInput[] = dbSpecialRules.map((r) => ({
    id: r.id,
    name: r.name,
    startDate: r.startDate,
    endDate: r.endDate,
    multiplier: r.multiplier,
    fixedOverridePrice: r.fixedOverridePrice,
    propertyId: r.propertyId,
    roomType: r.roomType,
    roomId: r.roomId,
    isActive: r.isActive,
  }));

  const settingsExt = settings as typeof settings & {
    losDiscount3NightsPct?: number;
    losDiscount7NightsPct?: number;
  };

  const quoteSettings: QuoteSettings & {
    losDiscount3NightsPct?: number;
    losDiscount7NightsPct?: number;
  } = {
    slotStepMinutes: settings.slotStepMinutes,
    weekendDays:
      settings.weekendDays && settings.weekendDays.length > 0
        ? settings.weekendDays
        : DEFAULT_WEEKEND_DAYS,
    hourlyOvertimeRate: settings.hourlyOvertimeRate,
    extraHourPrice: settings.extraHourPrice,
    ...(typeof settingsExt.losDiscount3NightsPct === 'number'
      ? { losDiscount3NightsPct: settingsExt.losDiscount3NightsPct }
      : {}),
    ...(typeof settingsExt.losDiscount7NightsPct === 'number'
      ? { losDiscount7NightsPct: settingsExt.losDiscount7NightsPct }
      : {}),
  };

  const quote = calculateOptimalComboQuote({
    room,
    startAt: startDate,
    endAt: endDate,
    combos: combosForQuote,
    overrides: overridesForQuote,
    specialDateRules: rulesForQuote,
    settings: quoteSettings,
  }) as QuoteWithExtensions;

  const holdMinutes = settings.holdMinutes > 0 ? settings.holdMinutes : 15;
  const startParts = getVietnamDateParts(startDate);
  const endParts = getVietnamDateParts(endDate);
  const startTimeHm = `${pad2(startParts.hour)}:${pad2(startParts.minute)}`;
  const displayCheckIn = formatVietnamDateTime(startDate, locale);
  const displayCheckOut = formatVietnamDateTime(endDate, locale);

  const calendarNights = diffVietnamCalendarDays(
    startParts.dateStr,
    endParts.dateStr
  );
  const derivedNightlyBreakdown: NightlyBreakdownItem[] =
    Array.isArray(quote.nightlyBreakdown) && quote.nightlyBreakdown.length > 0
      ? quote.nightlyBreakdown
      : calendarNights >= 2
        ? quote.segments
            .filter(
              (seg) =>
                seg.comboCode === 'DAILY' || seg.comboCode === 'OVERNIGHT'
            )
            .map((seg) => ({
              dateStr: getVietnamDateParts(new Date(seg.startAt)).dateStr,
              isWeekend: seg.isWeekend,
              price: seg.price,
              comboName: isEn ? seg.labelEn : seg.label,
            }))
        : [];

  const effectiveNightCount =
    typeof quote.nightCount === 'number' && quote.nightCount > 0
      ? quote.nightCount
      : derivedNightlyBreakdown.length > 0
        ? derivedNightlyBreakdown.length
        : calendarNights;
  const isMultiNight = effectiveNightCount >= 2;

  const losDiscount =
    quote.losDiscount && quote.losDiscount.amount > 0
      ? quote.losDiscount
      : null;
  const subtotalBeforeDiscount =
    typeof quote.subtotalBeforeDiscount === 'number' &&
    quote.subtotalBeforeDiscount > quote.totalPrice
      ? Math.round(quote.subtotalBeforeDiscount)
      : losDiscount
        ? Math.round(quote.totalPrice + losDiscount.amount)
        : Math.round(quote.totalPrice);
  const losDiscountLabel = losDiscount
    ? losDiscount.label?.trim() ||
      (isEn
        ? `${losDiscount.minNights}+ nights -${losDiscount.pct}%`
        : `Ưu đãi ${losDiscount.minNights}+ đêm -${losDiscount.pct}%`)
    : null;

  // Derive legacy-compatible bookingType for hidden form fields
  const mappedLegacyBookingType: BookingType = LEGACY_BOOKING_TYPES.includes(
    quote.primaryComboCode as BookingType
  )
    ? (quote.primaryComboCode as BookingType)
    : !isCustomIsoRange
      ? bookingType
      : endParts.dateStr > startParts.dateStr
        ? 'DAILY'
        : '2_HOURS';

  const packageTypeName =
    quote.segments.length === 1
      ? isEn
        ? quote.segments[0].labelEn
        : quote.segments[0].label
      : isCustomIsoRange
        ? isEn
          ? `Best-value package (${quote.segments.length} parts)`
          : `Gói tiết kiệm nhất (${quote.segments.length} chặng)`
        : getPackageLabel(bookingType, locale);

  const roomName = isEn && room.nameEn ? room.nameEn : room.name;
  const propertyName =
    isEn && room.property.nameEn ? room.property.nameEn : room.property.name;
  const formatVnd = (amount: number) =>
    isEn
      ? `${Math.round(amount).toLocaleString('en-US')} VND`
      : `${Math.round(amount).toLocaleString('vi-VN')}₫`;
  const formattedTotal = formatVnd(quote.totalPrice);

  const nightlySummary = buildNightlySummary({
    nightlyBreakdown: derivedNightlyBreakdown,
    nightCount: effectiveNightCount,
    netTotalPrice: quote.totalPrice,
    hasLosDiscount: Boolean(losDiscount),
    isEn,
    formatVnd,
  });

  const durationBadgeLabel = isMultiNight
    ? isEn
      ? `${effectiveNightCount} nights`
      : `${effectiveNightCount} đêm`
    : formatDurationHuman(quote.durationMinutes, isEn);

  const hasWeekendSeg = quote.segments.some((s) => s.isWeekend);
  const holidayNames = Array.from(
    new Set(
      quote.segments
        .map((s) => s.specialRuleName)
        .filter((n): n is string => Boolean(n))
    )
  );

  const guestSummaryText =
    childrenNum > 0
      ? isEn
        ? `${adultsNum} Adults, ${childrenNum} Children`
        : `${adultsNum} người lớn, ${childrenNum} trẻ em`
      : isEn
        ? `${adultsNum} ${adultsNum > 1 ? 'Guests' : 'Guest'}`
        : `${adultsNum} khách`;

  const activeError =
    errorParam ||
    (isMaintenance ? 'maintenance' : undefined) ||
    (isCapacityExceeded ? 'capacity' : undefined) ||
    detectedDateError;

  const getErrorContent = (
    code: string | undefined
  ): { title: string; desc: string } | null => {
    switch (code) {
      case 'overlap':
        return {
          title: t('bookingError'),
          desc: t('bookingErrorDesc'),
        };
      case 'blocked':
        return {
          title: isEn
            ? 'Room blocked for this time slot'
            : 'Phòng tạm khóa trong khung giờ này',
          desc: isEn
            ? 'This room is blocked for maintenance or cleaning in your selected time slot. Please choose another time or room.'
            : 'Phòng đang bảo trì hoặc trong khung giờ dọn phòng. Vui lòng quay lại chọn khung giờ hoặc phòng khác.',
        };
      case 'past_date':
        return {
          title: isEn ? 'Check-in date is in the past' : 'Ngày nhận phòng đã qua',
          desc: isEn
            ? 'Please go back and select today or a future date (Vietnam time).'
            : 'Vui lòng quay lại và chọn ngày nhận phòng từ hôm nay trở đi (theo giờ Việt Nam).',
        };
      case 'past_time':
        return {
          title: isEn
            ? 'Selected time slot has passed'
            : 'Khung giờ nhận phòng đã qua',
          desc: isEn
            ? 'Please go back and choose a later check-in hour or another date.'
            : 'Vui lòng quay lại để chọn khung giờ nhận phòng muộn hơn hoặc chọn ngày khác.',
        };
      case 'capacity':
        return {
          title: isEn ? 'Room capacity exceeded' : 'Vượt quá sức chứa phòng',
          desc: isEn
            ? `This room accommodates up to ${room.capacity} guest(s), while you selected ${totalGuests} guest(s). Please choose a larger room or adjust guest count.`
            : `Phòng này chứa tối đa ${room.capacity} khách, trong khi bạn đang chọn ${totalGuests} khách. Vui lòng quay lại chọn phòng lớn hơn hoặc điều chỉnh số khách.`,
        };
      case 'invalid_date':
        return {
          title: isEn ? 'Invalid booking schedule' : 'Lịch đặt phòng không hợp lệ',
          desc: isEn
            ? 'Please check your check-in and check-out schedule and try again.'
            : 'Vui lòng kiểm tra lại giờ nhận phòng và giờ trả phòng rồi thử lại.',
        };
      case 'maintenance':
        return {
          title: isEn ? 'Room under maintenance' : 'Phòng đang bảo trì',
          desc: isEn
            ? 'This room is temporarily unavailable due to maintenance. Please select another room.'
            : 'Phòng này tạm thời ngừng nhận đặt do đang bảo trì. Vui lòng chọn phòng khác.',
        };
      case 'missing_fields':
        return {
          title: isEn ? 'Incomplete information' : 'Thiếu thông tin bắt buộc',
          desc: isEn
            ? 'Please enter your full name and phone/Zalo number before confirming.'
            : 'Vui lòng nhập họ tên và số điện thoại / Zalo trước khi xác nhận.',
        };
      default:
        return null;
    }
  };

  const errorBanner = getErrorContent(activeError);

  const zaloPhone = settings.zaloPhone || settings.hotline;
  const zaloUrl = buildZaloUrl(
    zaloPhone,
    isEn
      ? `Hi 23 Residence, I have a quick question about booking ${roomName} (${propertyName}) - ${packageTypeName} (${displayCheckIn} to ${displayCheckOut}).`
      : `Xin chào 23 Residence, tôi muốn hỏi nhanh về đặt phòng ${roomName} (${propertyName}) - ${packageTypeName} (${displayCheckIn} đến ${displayCheckOut}).`
  );

  const shortCheckIn = formatVnHmDdMm(startDate);
  const shortCheckOut = formatVnHmDdMm(endDate);

  return (
    <div className="min-h-screen bg-[#FDFBF7] pt-2.5 sm:pt-6 lg:pt-10 pb-[max(8rem,calc(6.5rem+env(safe-area-inset-bottom)))] lg:pb-12 font-sans overflow-x-clip">
      <BookingProgress currentStep={2} />
      <div className="container mx-auto px-3 sm:px-4 md:px-8">
        <div className="flex items-center justify-between gap-3 mb-3.5 sm:mb-6 lg:mb-8">
          <h1 className="text-lg sm:text-2xl lg:text-3xl font-heading text-[#171310] uppercase tracking-wider leading-tight min-w-0">
            {t('title')}
          </h1>
          <Link
            href={searchBackUrl}
            className="inline-flex min-h-[44px] items-center justify-center px-3.5 sm:px-6 py-2 border border-[#cba858] text-[#8a6d29] hover:bg-[#171310] hover:text-[#e6c88a] hover:border-[#171310] transition-colors duration-300 text-[11px] sm:text-xs uppercase tracking-widest font-semibold rounded-sm shrink-0 whitespace-nowrap touch-manipulation"
          >
            {t('goBack')}
          </Link>
        </div>

        {errorBanner && (
          <div
            role="alert"
            className="scroll-mt-24 mb-4 sm:mb-6 p-4 bg-red-50 border-l-4 border-red-500 text-red-700 text-sm rounded-r"
          >
            <p className="font-bold mb-1">{errorBanner.title}</p>
            <p>{errorBanner.desc}</p>
            <Link
              href={searchBackUrl}
              className="inline-flex min-h-[44px] items-center mt-1 text-xs font-semibold uppercase tracking-wider underline hover:text-red-900 touch-manipulation"
            >
              {isEn ? '← Change room or schedule' : '← Chọn lại phòng hoặc lịch'}
            </Link>
          </div>
        )}

        {/* Concise Mobile Guest Summary Strip — keeps 2-field form ABOVE THE FOLD on phones */}
        <div className="lg:hidden mb-3.5 bg-[#171310] text-[#FDFBF7] p-3 rounded-sm border border-[#cba858]/40 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="relative w-16 h-16 shrink-0 rounded-sm overflow-hidden border border-[#cba858]/35">
              <Image
                src={room.images[0] || '/images/hero-1.jpg'}
                alt={roomName}
                fill
                sizes="64px"
                className="object-cover"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="font-heading text-sm font-semibold text-[#FDFBF7] truncate min-w-0">
                  {roomName}
                </p>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-[#241e19] border border-[#cba858]/35 text-[10px] font-semibold text-[#e6c88a] shrink-0 whitespace-nowrap">
                  <Clock size={10} />
                  {durationBadgeLabel}
                </span>
              </div>

              <p className="text-[11px] text-[#FDFBF7]/80 leading-snug truncate">
                {shortCheckIn} → {shortCheckOut} · {guestSummaryText}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-0.5">
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <span className="font-heading text-base font-bold text-[#e6c88a] leading-none tabular-nums whitespace-nowrap">
                    {formattedTotal}
                  </span>
                  {losDiscount && (
                    <span className="text-[11px] line-through text-[#FDFBF7]/60 leading-none tabular-nums whitespace-nowrap">
                      {formatVnd(subtotalBeforeDiscount)}
                    </span>
                  )}
                </div>

                {losDiscount && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 whitespace-nowrap">
                    <Sparkles size={10} className="text-emerald-300 shrink-0" />
                    <span>-{losDiscount.pct}%</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-5 lg:gap-10 items-start">
          {/* Minimal 30-Second Checkout Form — FIRST on mobile & left on desktop */}
          <div className="w-full lg:w-7/12 order-1 lg:order-first">
            <div className="bg-white p-4 sm:p-6 md:p-8 shadow-sm border border-[#cba858]/25 rounded-sm">
              <div className="border-b border-[#cba858]/20 pb-3 sm:pb-4 mb-4 sm:mb-6">
                <h2 className="text-base sm:text-lg font-heading text-[#171310]">
                  {t('guestInfo')}
                </h2>
                <p className="text-xs text-gray-500 mt-0.5 sm:mt-1">
                  {isEn
                    ? 'Just 2 quick details — takes less than 30 seconds.'
                    : 'Chỉ cần 2 thông tin cơ bản — hoàn tất trong 30 giây.'}
                </p>
              </div>

              <form id="checkout-form" action={createBooking} className="space-y-4 sm:space-y-5">
                <input type="hidden" name="roomId" value={roomId} />
                <input type="hidden" name="location" value={location} />
                <input
                  type="hidden"
                  name="startAt"
                  value={startDate.toISOString()}
                />
                <input
                  type="hidden"
                  name="endAt"
                  value={endDate.toISOString()}
                />
                <input
                  type="hidden"
                  name="bookingType"
                  value={mappedLegacyBookingType}
                />
                <input
                  type="hidden"
                  name="checkInTime"
                  value={startTimeHm}
                />
                <input
                  type="hidden"
                  name="checkIn"
                  value={startParts.dateStr}
                />
                <input
                  type="hidden"
                  name="checkOut"
                  value={
                    endParts.dateStr > startParts.dateStr
                      ? endParts.dateStr
                      : ''
                  }
                />
                <input type="hidden" name="adults" value={String(adultsNum)} />
                <input
                  type="hidden"
                  name="children"
                  value={String(childrenNum)}
                />

                {/* Required Field 1: Full Name */}
                <div>
                  <label
                    htmlFor="customerFullName"
                    className="block text-sm font-medium text-gray-800 mb-1.5 sm:mb-2"
                  >
                    {isEn ? 'Full Name' : 'Họ và tên'}{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="customerFullName"
                    type="text"
                    name="customerFullName"
                    required
                    autoComplete="name"
                    autoCapitalize="words"
                    enterKeyHint="next"
                    placeholder={
                      isEn ? 'e.g. Nguyen Minh Anh' : 'VD: Nguyễn Minh Anh'
                    }
                    className="scroll-mt-24 w-full border border-gray-300 rounded-sm focus:border-[#cba858] focus:outline-none px-3.5 py-3 text-base md:text-sm min-h-[48px] transition-colors"
                  />
                </div>

                {/* Required Field 2: Phone / Zalo */}
                <div>
                  <label
                    htmlFor="customerPhone"
                    className="block text-sm font-medium text-gray-800 mb-1.5 sm:mb-2"
                  >
                    {isEn ? 'Phone / Zalo' : 'Số điện thoại / Zalo'}{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="customerPhone"
                    type="tel"
                    inputMode="tel"
                    name="customerPhone"
                    required
                    autoComplete="tel"
                    enterKeyHint="done"
                    placeholder={
                      isEn ? 'e.g. 0912 345 678' : 'VD: 0912 345 678'
                    }
                    className="scroll-mt-24 w-full border border-gray-300 rounded-sm focus:border-[#cba858] focus:outline-none px-3.5 py-3 text-base md:text-sm min-h-[48px] transition-colors"
                  />
                </div>

                {/* Collapsed Optional Details */}
                <details className="group border border-[#cba858]/25 rounded-sm bg-[#FDFBF7]/70">
                  <summary className="flex min-h-[44px] items-center justify-between gap-3 px-3.5 sm:px-4 py-3 text-xs md:text-sm font-medium text-[#6e5621] cursor-pointer select-none touch-manipulation list-none [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0">
                      {isEn
                        ? 'Add note / Email / Country (optional)'
                        : 'Thêm ghi chú / Email / Quốc gia (không bắt buộc)'}
                    </span>
                    <ChevronDown
                      size={16}
                      className="text-[#cba858] shrink-0 transition-transform duration-200 group-open:rotate-180"
                    />
                  </summary>

                  <div className="px-3.5 sm:px-4 pb-4 pt-2 space-y-4 border-t border-[#cba858]/20">
                    <div>
                      <label
                        htmlFor="customerEmail"
                        className="block text-xs font-medium text-gray-700 mb-1.5"
                      >
                        {isEn ? 'Email' : 'Email'}
                      </label>
                      <input
                        id="customerEmail"
                        type="email"
                        inputMode="email"
                        name="customerEmail"
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        enterKeyHint="next"
                        placeholder="email@example.com"
                        className="scroll-mt-24 w-full bg-white border border-gray-300 rounded-sm focus:border-[#cba858] focus:outline-none p-3 text-base md:text-sm min-h-[48px] transition-colors"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="customerCountry"
                        className="block text-xs font-medium text-gray-700 mb-1.5"
                      >
                        {isEn ? 'Country' : 'Quốc gia'}
                      </label>
                      <select
                        id="customerCountry"
                        name="customerCountry"
                        defaultValue="Vietnam"
                        className="scroll-mt-24 w-full bg-white border border-gray-300 rounded-sm focus:border-[#cba858] focus:outline-none p-3 text-base md:text-sm min-h-[48px] transition-colors"
                      >
                        <option value="Vietnam">{t('countryVN')}</option>
                        <option value="Japan">{t('countryJP')}</option>
                        <option value="South Korea">{t('countryKR')}</option>
                        <option value="China">{t('countryCN')}</option>
                        <option value="United States">{t('countryUS')}</option>
                        <option value="Other">{t('countryOther')}</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="specialReq"
                        className="block text-xs font-medium text-gray-700 mb-1.5"
                      >
                        {isEn ? 'Special requests' : 'Ghi chú yêu cầu'}
                      </label>
                      <textarea
                        id="specialReq"
                        name="specialReq"
                        rows={3}
                        className="scroll-mt-24 w-full bg-white border border-gray-300 rounded-sm focus:border-[#cba858] focus:outline-none p-3 text-base md:text-sm min-h-[48px] transition-colors"
                        placeholder={t('specialReqPlaceholder')}
                      />
                    </div>

                    <div className="flex items-center gap-3 pt-1 min-h-[44px]">
                      <input
                        type="checkbox"
                        id="marketingOptIn"
                        name="marketingOptIn"
                        className="w-5 h-5 shrink-0 border-gray-300 rounded text-[#cba858] focus:ring-[#cba858]"
                      />
                      <label
                        htmlFor="marketingOptIn"
                        className="text-sm sm:text-xs text-gray-700 cursor-pointer"
                      >
                        {isEn
                          ? 'Receive offers via email/Zalo'
                          : 'Nhận ưu đãi qua email/Zalo'}
                      </label>
                    </div>
                  </div>
                </details>

                <div className="pt-1 sm:pt-2">
                  {isBlockedOnLoad ? (
                    <Link
                      href={searchBackUrl}
                      className="flex min-h-[48px] items-center justify-center w-full text-center px-6 py-3.5 bg-[#171310] text-[#e6c88a] border border-[#cba858]/40 uppercase text-sm tracking-widest font-semibold hover:bg-[#cba858] hover:text-[#171310] transition-colors duration-300 touch-manipulation"
                    >
                      {isEn
                        ? 'Return to Search to Update'
                        : 'Quay lại để điều chỉnh đặt phòng'}
                    </Link>
                  ) : (
                    <>
                      <div className="hidden lg:block">
                        <SubmitBookingButton
                          label={
                            isEn
                              ? 'Confirm & get payment QR'
                              : 'Xác nhận & lấy mã QR thanh toán'
                          }
                          pendingLabel={
                            isEn ? 'Processing...' : 'Đang xử lý...'
                          }
                        />
                      </div>
                      <p className="mt-1 lg:mt-2.5 text-center text-xs font-medium text-[#6e5621] flex items-center justify-center gap-1.5 flex-wrap">
                        <ShieldCheck
                          size={14}
                          className="text-[#8a6d29] shrink-0"
                        />
                        <span>
                          {isEn
                            ? `Free ${holdMinutes}-minute room hold · No account required`
                            : `Giữ phòng miễn phí ${holdMinutes} phút · Không cần tạo tài khoản`}
                        </span>
                      </p>
                    </>
                  )}
                </div>
              </form>
            </div>
          </div>

          {/* Dark-Gold Boutique Booking Summary — detailed breakdown below form on mobile, sticky right column on desktop */}
          <div className="w-full lg:w-5/12 order-2 lg:order-last bg-[#171310] text-[#FDFBF7] p-5 md:p-7 shadow-xl border border-[#cba858]/40 rounded-sm">
            <div className="flex items-center justify-between gap-3 border-b border-[#cba858]/30 pb-3.5 mb-4">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#cba858] font-semibold">
                  ◆ 23 RESIDENCE
                </p>
                <h2 className="text-lg md:text-xl font-heading text-[#e6c88a] mt-0.5 break-words">
                  {t('orderSummary')}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-[#241e19] border border-[#cba858]/35 text-[11px] font-semibold text-[#e6c88a] shrink-0 whitespace-nowrap">
                <Clock size={12} />
                {durationBadgeLabel}
              </span>
            </div>

            <div className="relative w-full h-36 sm:h-44 mb-4 rounded-sm overflow-hidden border border-[#cba858]/30">
              <Image
                src={room.images[0] || '/images/hero-1.jpg'}
                alt={roomName}
                fill
                sizes="(max-width: 768px) 100vw, 42vw"
                className="object-cover"
              />
              <div className="absolute bottom-2.5 left-2.5 max-w-[calc(100%-1.25rem)] truncate bg-[#171310]/85 backdrop-blur-sm text-[#e6c88a] border border-[#cba858]/40 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider rounded-sm">
                {propertyName}
              </div>
            </div>

            <div className="space-y-4 text-sm">
              {/* Room & Guests */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <span className="block text-[10px] uppercase tracking-wider font-semibold text-[#FDFBF7]/65">
                    {t('room')}
                  </span>
                  <span className="font-heading text-lg font-semibold text-[#FDFBF7] break-words">
                    {roomName}
                  </span>
                </div>
                <div className="shrink-0 text-right">
                  <span className="block text-[10px] uppercase tracking-wider font-semibold text-[#FDFBF7]/65">
                    {isEn ? 'Guests' : 'Số khách'}
                  </span>
                  <span className="text-xs font-medium text-[#FDFBF7]/90 whitespace-nowrap">
                    {guestSummaryText}
                  </span>
                </div>
              </div>

              {/* VN Schedule Box */}
              <div className="bg-[#201a16] border border-[#cba858]/25 rounded-sm p-3.5 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#FDFBF7]/70 font-medium shrink-0">
                    {t('checkIn')}
                  </span>
                  <span className="font-semibold text-[#FDFBF7] text-right min-w-0 break-words">
                    {displayCheckIn}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#FDFBF7]/70 font-medium shrink-0">
                    {t('checkOut')}
                  </span>
                  <span className="font-semibold text-[#FDFBF7] text-right min-w-0 break-words">
                    {displayCheckOut}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pt-1.5 border-t border-[#cba858]/15">
                  <span className="text-[#FDFBF7]/70 font-medium shrink-0">
                    {isEn ? 'Package' : 'Gói lưu trú'}
                  </span>
                  <span className="font-medium text-[#e6c88a] text-right min-w-0 break-words">
                    {packageTypeName}
                  </span>
                </div>

                {/* Subtle Weekend / Holiday Tags */}
                {(hasWeekendSeg || holidayNames.length > 0) && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {hasWeekendSeg && (
                      <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-medium bg-[#2b241e] text-[#e6c88a]/85 border border-[#cba858]/25">
                        {isEn ? 'Weekend rate (Fri–Sun)' : 'Giá cuối tuần (T6–CN)'}
                      </span>
                    )}
                    {holidayNames.map((name) => (
                      <span
                        key={name}
                        className="px-2 py-0.5 rounded-[2px] text-[10px] font-medium bg-amber-500/15 text-amber-200/90 border border-amber-400/30"
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Plain-Language All-in Pricing */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-[#e6c88a]/85">
                    {isEn ? 'All-in Price' : 'Giá trọn gói'}
                  </span>
                  <span className="text-[11px] text-[#FDFBF7]/55">
                    {durationBadgeLabel}
                  </span>
                </div>

                {nightlySummary && (
                  <div className="bg-[#241e19] border border-[#cba858]/30 rounded-sm px-3.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <span className="font-medium text-[#FDFBF7]/90 leading-snug break-words">
                        {nightlySummary.groupedLine}
                      </span>
                      <span className="font-semibold text-[#e6c88a] whitespace-nowrap">
                        {nightlySummary.avgPerNightLabel}
                      </span>
                    </div>
                  </div>
                )}

                <div className="divide-y divide-[#cba858]/15 border border-[#cba858]/25 rounded-sm bg-[#1f1915]">
                  {quote.segments.map((seg, idx) => (
                    <div
                      key={`${seg.startAt}-${idx}`}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#FDFBF7] break-words">
                            {isEn ? seg.labelEn : seg.label}
                          </span>
                          {seg.specialRuleName && (
                            <span className="px-1.5 py-0.5 text-[10px] rounded-[2px] bg-amber-500/15 text-amber-200/90 border border-amber-400/30">
                              {seg.specialRuleName}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#FDFBF7]/65 mt-0.5">
                          {isMultiNight
                            ? `${formatVnHmDdMm(seg.startAt)} → ${formatVnHmDdMm(seg.endAt)}`
                            : `${formatVnHm(seg.startAt)} → ${formatVnHm(seg.endAt)}`}
                        </p>
                      </div>
                      <span className="font-semibold text-[#e6c88a] whitespace-nowrap shrink-0 tabular-nums">
                        {formatVnd(seg.price)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Surcharge & Savings */}
              {(quote.specialSurcharge > 0 || quote.savingsVsHourly > 0) && (
                <div className="space-y-2 text-xs border-t border-[#cba858]/20 pt-3">
                  {quote.specialSurcharge > 0 && (
                    <div className="flex justify-between gap-2 text-amber-200/90">
                      <span>
                        {isEn ? 'Holiday surcharge' : 'Phụ thu ngày lễ'}
                      </span>
                      <span className="font-medium shrink-0 tabular-nums">
                        +{formatVnd(quote.specialSurcharge)}
                      </span>
                    </div>
                  )}

                  {quote.savingsVsHourly > 0 && (
                    <div className="flex items-start justify-between gap-2 bg-emerald-950/60 border border-emerald-400/35 rounded-sm px-3 py-2 text-emerald-200">
                      <span className="inline-flex items-start gap-1.5 font-medium leading-snug">
                        <Sparkles
                          size={13}
                          className="text-emerald-300 shrink-0 mt-0.5"
                        />
                        <span>
                          {isEn
                            ? `Save ${formatVnd(quote.savingsVsHourly)} vs hourly`
                            : `Tiết kiệm ${formatVnd(quote.savingsVsHourly)} so với thuê lẻ`}
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Smart Tips */}
              {quote.smartTips.length > 0 && (
                <div className="space-y-1.5">
                  {quote.smartTips.map((tip, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 bg-[#cba858]/10 border border-[#cba858]/30 rounded-sm px-3 py-2 text-xs text-[#f5dfa9]"
                    >
                      <Sparkles
                        size={14}
                        className="text-[#cba858] shrink-0 mt-0.5"
                      />
                      <span className="min-w-0 break-words">
                        {isEn ? tip.messageEn : tip.message}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* LOS Discount & Net Total */}
              {losDiscount && (
                <div className="space-y-2 border-t border-[#cba858]/25 pt-3 text-xs">
                  <div className="flex items-center justify-between gap-2 text-[#FDFBF7]/75">
                    <span>{isEn ? 'Subtotal' : 'Tạm tính'}</span>
                    <span className="line-through text-[#FDFBF7]/65 font-medium tabular-nums shrink-0">
                      {formatVnd(subtotalBeforeDiscount)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex max-w-full items-start gap-1.5 px-2.5 py-1 rounded-lg sm:rounded-full text-[11px] font-semibold leading-snug bg-emerald-500/15 text-emerald-200 border border-emerald-400/40">
                      <Sparkles
                        size={11}
                        className="text-emerald-300 shrink-0 mt-0.5"
                      />
                      <span className="min-w-0 break-words">
                        {losDiscountLabel} · -{formatVnd(losDiscount.amount)}
                      </span>
                    </span>
                  </div>
                </div>
              )}

              {/* Total */}
              <div className="flex items-baseline justify-between gap-3 border-t border-[#cba858]/35 pt-4">
                <span className="font-semibold uppercase tracking-wider text-xs text-[#FDFBF7]/85 min-w-0">
                  {isEn ? 'Total payment' : 'Tổng thanh toán'}
                </span>
                <div className="text-right shrink-0">
                  {losDiscount && (
                    <span className="block text-xs line-through text-[#FDFBF7]/65 leading-tight mb-0.5 tabular-nums">
                      {formatVnd(subtotalBeforeDiscount)}
                    </span>
                  )}
                  <span className="font-heading text-2xl font-bold text-[#e6c88a] tabular-nums">
                    {formattedTotal}
                  </span>
                </div>
              </div>

              {/* Zalo CTA */}
              <div className="border-t border-[#cba858]/20 pt-4">
                <a
                  href={zaloUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex min-h-[44px] items-center justify-center gap-2 px-4 py-2.5 border border-[#cba858]/50 text-[#e6c88a] hover:bg-[#cba858] hover:text-[#171310] text-xs font-semibold uppercase tracking-wider rounded-sm transition-colors touch-manipulation"
                >
                  <MessageCircle size={15} />
                  <span>
                    {isEn ? 'Quick chat via Zalo' : 'Hỏi nhanh qua Zalo'}
                  </span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {!isBlockedOnLoad && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#171310] border-t border-[#cba858]/40 px-3 sm:px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgba(23,19,16,0.28)]">
          <div className="container mx-auto flex items-center justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0 flex-1">
              {losDiscount ? (
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[11px] line-through text-[#FDFBF7]/65 leading-tight tabular-nums whitespace-nowrap">
                    {formatVnd(subtotalBeforeDiscount)}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold leading-none bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 whitespace-nowrap shrink-0">
                    -{losDiscount.pct}%
                  </span>
                </div>
              ) : (
                <p className="text-[11px] uppercase tracking-wider text-[#FDFBF7]/75 leading-tight truncate">
                  {isEn ? 'Total payment' : 'Tổng thanh toán'}
                </p>
              )}
              <p className="font-heading text-base sm:text-lg font-bold text-[#e6c88a] leading-tight tabular-nums whitespace-nowrap mt-0.5">
                {formattedTotal}
              </p>
            </div>
            <button
              type="submit"
              form="checkout-form"
              className="min-h-[48px] px-3.5 sm:px-5 bg-[#cba858] hover:bg-[#e6c88a] active:scale-[0.98] text-[#171310] font-bold text-[13px] sm:text-sm tracking-wide rounded-sm shrink-0 whitespace-nowrap transition-all cursor-pointer shadow-sm touch-manipulation"
            >
              {isEn ? 'Confirm & get QR' : 'Xác nhận & lấy QR'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
