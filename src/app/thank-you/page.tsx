import { prisma } from '@/lib/prisma';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Home,
  MessageCircle,
  Moon,
  Phone,
  Sparkles,
} from 'lucide-react';
import { BookingProgress } from '@/components/ui/BookingProgress';
import { CopyButton } from '@/components/ui/CopyButton';
import {
  buildVietQrUrl,
  buildZaloUrl,
  formatVietnamDateTime,
  getPackageLabel,
  getVietnamDateParts,
  isHoldExpired,
  maskPhone,
} from '@/lib/booking';
import { getSiteSettings } from '@/lib/settings';
import type { ComboSegment } from '@/lib/combo-engine';

export const dynamic = 'force-dynamic';

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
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

interface LosDiscountMeta {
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

interface ParsedBookingBreakdown {
  segments: ComboSegment[];
  losDiscount: LosDiscountMeta | null;
  nightlyBreakdown: NightlyBreakdownItem[];
  subtotalBeforeDiscount: number | null;
  nightCount: number | null;
}

function parseLosDiscountObject(raw: unknown): LosDiscountMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const amount = typeof obj.amount === 'number' ? obj.amount : 0;
  if (amount <= 0) return null;
  return {
    minNights: typeof obj.minNights === 'number' ? obj.minNights : 0,
    pct: typeof obj.pct === 'number' ? obj.pct : 0,
    amount,
    label: typeof obj.label === 'string' ? obj.label : null,
  };
}

function parseNightlyBreakdownArray(raw: unknown): NightlyBreakdownItem[] {
  if (!Array.isArray(raw)) return [];
  const items: NightlyBreakdownItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.dateStr !== 'string' || typeof obj.price !== 'number') {
      continue;
    }
    items.push({
      dateStr: obj.dateStr,
      isWeekend: Boolean(obj.isWeekend),
      price: obj.price,
      comboName: typeof obj.comboName === 'string' ? obj.comboName : '',
    });
  }
  return items;
}

function parseSegmentArray(raw: unknown): ComboSegment[] {
  if (!Array.isArray(raw)) return [];
  const result: ComboSegment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.label !== 'string' || typeof obj.price !== 'number') {
      continue;
    }
    result.push({
      type: obj.type === 'HOURLY' ? 'HOURLY' : 'COMBO',
      comboId: typeof obj.comboId === 'string' ? obj.comboId : undefined,
      comboCode: typeof obj.comboCode === 'string' ? obj.comboCode : undefined,
      label: obj.label,
      labelEn: typeof obj.labelEn === 'string' ? obj.labelEn : obj.label,
      startAt: typeof obj.startAt === 'string' ? obj.startAt : '',
      endAt: typeof obj.endAt === 'string' ? obj.endAt : '',
      displayStart:
        typeof obj.displayStart === 'string' ? obj.displayStart : '',
      displayEnd: typeof obj.displayEnd === 'string' ? obj.displayEnd : '',
      isWeekend: Boolean(obj.isWeekend),
      basePrice:
        typeof obj.basePrice === 'number' ? obj.basePrice : obj.price,
      specialMultiplier:
        typeof obj.specialMultiplier === 'number' ? obj.specialMultiplier : 1,
      specialRuleName:
        typeof obj.specialRuleName === 'string'
          ? obj.specialRuleName
          : undefined,
      price: obj.price,
    });
  }
  return result;
}

function parseBookingBreakdown(
  comboBreakdownRaw: unknown,
  externalMetaRaw: unknown
): ParsedBookingBreakdown {
  let segments: ComboSegment[] = [];
  let losDiscount: LosDiscountMeta | null = null;
  let nightlyBreakdown: NightlyBreakdownItem[] = [];
  let subtotalBeforeDiscount: number | null = null;
  let nightCount: number | null = null;

  if (Array.isArray(comboBreakdownRaw)) {
    segments = parseSegmentArray(comboBreakdownRaw);
  } else if (comboBreakdownRaw && typeof comboBreakdownRaw === 'object') {
    const obj = comboBreakdownRaw as Record<string, unknown>;
    segments = parseSegmentArray(obj.segments);
    losDiscount = parseLosDiscountObject(obj.losDiscount);
    nightlyBreakdown = parseNightlyBreakdownArray(obj.nightlyBreakdown);
    if (typeof obj.subtotalBeforeDiscount === 'number') {
      subtotalBeforeDiscount = obj.subtotalBeforeDiscount;
    }
    if (typeof obj.nightCount === 'number') {
      nightCount = obj.nightCount;
    }
  }

  if (externalMetaRaw && typeof externalMetaRaw === 'object') {
    const meta = externalMetaRaw as Record<string, unknown>;
    if (!losDiscount) {
      losDiscount = parseLosDiscountObject(meta.losDiscount);
    }
    if (nightlyBreakdown.length === 0) {
      nightlyBreakdown = parseNightlyBreakdownArray(meta.nightlyBreakdown);
    }
    if (
      subtotalBeforeDiscount === null &&
      typeof meta.subtotalBeforeDiscount === 'number'
    ) {
      subtotalBeforeDiscount = meta.subtotalBeforeDiscount;
    }
    if (nightCount === null && typeof meta.nightCount === 'number') {
      nightCount = meta.nightCount;
    }
  }

  return {
    segments,
    losDiscount,
    nightlyBreakdown,
    subtotalBeforeDiscount,
    nightCount,
  };
}

function extractLosLabelFromNote(note: string | null | undefined): string | null {
  if (!note) return null;
  const trimmed = note.trim();
  if (!trimmed) return null;
  const losPattern =
    /(?:ưu đãi|giảm giá|giảm|los|length[- ]of[- ]stay|long[- ]stay|multi[- ]night)[^\n;]*/i;
  const match = trimmed.match(losPattern);
  if (!match) return null;
  const candidate = match[0].trim();
  return candidate.length <= 80 ? candidate : `${candidate.slice(0, 77)}...`;
}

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

export default async function ThankYouPage({ searchParams }: Props) {
  const locale = await getLocale();
  const isEn = locale === 'en';
  const t = await getTranslations('ThankYou');
  const params = await searchParams;
  const bookingId =
    typeof params.bookingId === 'string' ? params.bookingId : undefined;

  if (!bookingId) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] pt-12 sm:pt-20 pb-[max(2.5rem,env(safe-area-inset-bottom))] px-4 text-center overflow-x-clip">
        <h1 className="text-2xl font-heading text-[#171310] mb-6">
          {t('missingBookingId')}
        </h1>
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center justify-center px-6 py-3 bg-[#171310] text-[#e6c88a] uppercase text-xs tracking-widest font-semibold hover:bg-[#cba858] hover:text-[#171310] transition-colors duration-300 touch-manipulation"
        >
          {isEn ? 'Back to Home' : 'Về trang chủ'}
        </Link>
      </div>
    );
  }

  const [booking, settings] = await Promise.all([
    prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        room: {
          include: { property: true },
        },
        guest: true,
      },
    }),
    getSiteSettings(),
  ]);

  if (!booking) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] pt-12 sm:pt-20 pb-[max(2.5rem,env(safe-area-inset-bottom))] px-4 text-center overflow-x-clip">
        <h1 className="text-2xl font-heading text-[#171310] mb-6">
          {t('notFound')}
        </h1>
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center justify-center px-6 py-3 bg-[#171310] text-[#e6c88a] uppercase text-xs tracking-widest font-semibold hover:bg-[#cba858] hover:text-[#171310] transition-colors duration-300 touch-manipulation"
        >
          {isEn ? 'Back to Home' : 'Về trang chủ'}
        </Link>
      </div>
    );
  }

  const isPaid = booking.paymentStatus === 'PAID';
  const holdExpired = !isPaid && isHoldExpired(booking);

  const hotline = settings.hotline;
  const zaloPhone = settings.zaloPhone || settings.hotline;
  const zaloPrefill = isEn
    ? `Hello 23 Residence, I would like to confirm booking #${booking.id}`
    : `Chào 23 Residence, mình muốn xác nhận đơn đặt phòng #${booking.id}`;
  const zaloUrl = buildZaloUrl(zaloPhone, zaloPrefill);

  const bankId = settings.vietqrBankId?.trim() || '';
  const accountNo = settings.vietqrAccountNo?.trim() || '';
  const accountName = settings.vietqrAccountName?.trim() || '';

  const rawCustomQrUrl = settings.customQrUrl?.trim() || '';
  const customQrUrl =
    /^https?:\/\//i.test(rawCustomQrUrl) ||
    rawCustomQrUrl.startsWith('/images/')
      ? rawCustomQrUrl
      : '';

  const rawInstagramUrl = settings.instagramUrl?.trim() || '';
  const instagramUrl = /^https?:\/\//i.test(rawInstagramUrl)
    ? rawInstagramUrl
    : '';

  const vietQrUrl = buildVietQrUrl({
    bankId,
    accountNo,
    accountName,
    amount: booking.totalPrice,
    addInfo: booking.id,
  });

  const activeQrUrl = customQrUrl || vietQrUrl;
  const isUsingCustomQr = Boolean(customQrUrl);
  const guestFullName = `${booking.guest.lastName} ${booking.guest.firstName}`.trim();

  const cancellationPolicy = isEn
    ? settings.cancellationPolicyEn || settings.cancellationPolicy
    : settings.cancellationPolicy || settings.cancellationPolicyEn;

  const parsedBreakdown = parseBookingBreakdown(
    booking.comboBreakdown,
    booking.externalMeta
  );
  const comboSegments = parsedBreakdown.segments;

  const checkInParts = getVietnamDateParts(booking.checkIn);
  const checkOutParts = getVietnamDateParts(booking.checkOut);
  const calendarNights = diffVietnamCalendarDays(
    checkInParts.dateStr,
    checkOutParts.dateStr
  );

  const derivedNightlyBreakdown: NightlyBreakdownItem[] =
    parsedBreakdown.nightlyBreakdown.length > 0
      ? parsedBreakdown.nightlyBreakdown
      : calendarNights >= 2
        ? comboSegments
            .filter(
              (seg) =>
                seg.comboCode === 'DAILY' || seg.comboCode === 'OVERNIGHT'
            )
            .map((seg) => ({
              dateStr: seg.startAt
                ? getVietnamDateParts(new Date(seg.startAt)).dateStr
                : '',
              isWeekend: seg.isWeekend,
              price: seg.price,
              comboName: isEn ? seg.labelEn : seg.label,
            }))
        : [];

  const effectiveNightCount =
    parsedBreakdown.nightCount && parsedBreakdown.nightCount > 0
      ? parsedBreakdown.nightCount
      : derivedNightlyBreakdown.length > 0
        ? derivedNightlyBreakdown.length
        : calendarNights;
  const isMultiNight = effectiveNightCount >= 2;
  const shortCheckIn = formatVnHmDdMm(booking.checkIn);
  const shortCheckOut = formatVnHmDdMm(booking.checkOut);

  const formattedCheckIn = formatVietnamDateTime(booking.checkIn, locale);
  const formattedCheckOut = formatVietnamDateTime(booking.checkOut, locale);
  const packageLabel =
    comboSegments.length > 1
      ? isEn
        ? `Auto-Optimal Combo (${comboSegments.length} segments)`
        : `Combo tối ưu (${comboSegments.length} chặng)`
      : comboSegments.length === 1
        ? isEn
          ? comboSegments[0].labelEn
          : comboSegments[0].label
        : getPackageLabel(booking.bookingType, locale);

  const maskedPhone = maskPhone(booking.guest.phone);
  const holdTimeHm = booking.expiresAt ? formatVnHm(booking.expiresAt) : null;
  const formattedExpiresAt = booking.expiresAt
    ? formatVietnamDateTime(booking.expiresAt, locale)
    : null;

  const roundedAmount = Math.round(booking.totalPrice);
  const formatVnd = (amount: number) =>
    isEn
      ? `${Math.round(amount).toLocaleString('en-US')} VND`
      : `${Math.round(amount).toLocaleString('vi-VN')}₫`;
  const formattedAmount = formatVnd(roundedAmount);
  const rawAmount = String(roundedAmount);
  const cleanAccountNo = accountNo.replace(/\s+/g, '');

  const segmentsSum = comboSegments.reduce((sum, s) => sum + s.price, 0);
  const inferredDiffDiscount =
    segmentsSum - booking.totalPrice >= 1000
      ? Math.round(segmentsSum - booking.totalPrice)
      : 0;
  const effectiveDiscountAmount =
    booking.discountAmount > 0
      ? Math.round(booking.discountAmount)
      : parsedBreakdown.losDiscount && parsedBreakdown.losDiscount.amount > 0
        ? Math.round(parsedBreakdown.losDiscount.amount)
        : inferredDiffDiscount;
  const hasLosOrDiscount = effectiveDiscountAmount > 0;
  const originalSubtotal =
    parsedBreakdown.subtotalBeforeDiscount &&
    parsedBreakdown.subtotalBeforeDiscount > booking.totalPrice
      ? Math.round(parsedBreakdown.subtotalBeforeDiscount)
      : hasLosOrDiscount
        ? Math.round(booking.totalPrice + effectiveDiscountAmount)
        : null;

  const discountLabel =
    parsedBreakdown.losDiscount?.label?.trim() ||
    (parsedBreakdown.losDiscount &&
    parsedBreakdown.losDiscount.minNights > 0 &&
    parsedBreakdown.losDiscount.pct > 0
      ? isEn
        ? `${parsedBreakdown.losDiscount.minNights}+ nights -${parsedBreakdown.losDiscount.pct}%`
        : `Ưu đãi ${parsedBreakdown.losDiscount.minNights}+ đêm -${parsedBreakdown.losDiscount.pct}%`
      : null) ||
    extractLosLabelFromNote(booking.note) ||
    (isMultiNight
      ? isEn
        ? 'Multi-night discount'
        : 'Ưu đãi ở dài ngày'
      : isEn
        ? 'Discount'
        : 'Ưu đãi giảm giá');

  const nightlySummary = buildNightlySummary({
    nightlyBreakdown: derivedNightlyBreakdown,
    nightCount: effectiveNightCount,
    netTotalPrice: booking.totalPrice,
    hasLosDiscount: hasLosOrDiscount,
    isEn,
    formatVnd,
  });

  const copyLabel = t('copy');
  const copiedLabel = isEn ? 'Copied' : 'Đã chép';

  const roomName =
    isEn && booking.room.nameEn ? booking.room.nameEn : booking.room.name;
  const propertyName =
    isEn && booking.room.property.nameEn
      ? booking.room.property.nameEn
      : booking.room.property.name;

  const headerTitle = holdExpired
    ? isEn
      ? 'Hold Expired'
      : 'Hết hạn giữ chỗ'
    : isPaid
      ? isEn
        ? 'Paid & Confirmed'
        : 'Đã thanh toán'
      : isEn
        ? 'Booking Successful'
        : 'Đặt phòng thành công';

  const statusBadgeText = holdExpired
    ? isEn
      ? 'Hold Expired'
      : 'Hết hạn giữ chỗ'
    : isPaid
      ? isEn
        ? 'Paid'
        : 'Đã thanh toán'
      : isEn
        ? 'Awaiting Payment'
        : 'Chờ thanh toán';

  return (
    <div className="min-h-screen bg-[#FDFBF7] pt-2.5 sm:pt-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] font-sans overflow-x-clip">
      <div className="hidden sm:block">
        <BookingProgress currentStep={3} />
      </div>

      <div className="container mx-auto px-3 sm:px-4 max-w-2xl">
        <div className="bg-white p-3.5 sm:p-8 md:p-10 shadow-lg border border-[#cba858]/20 border-t-4 border-t-[#cba858] rounded-sm relative overflow-hidden">
          {/* Subtle Luxury Corner Accents */}
          <div className="pointer-events-none absolute top-0 left-0 w-10 h-10 sm:w-14 sm:h-14 border-t border-l border-[#cba858]/25 m-2" />
          <div className="pointer-events-none absolute top-0 right-0 w-10 h-10 sm:w-14 sm:h-14 border-t border-r border-[#cba858]/25 m-2" />

          {/* 1. Compact Header: Status Icon + Short Title + Hold Pill + Booking Code */}
          <div className="flex items-start gap-3 sm:gap-4 text-left">
            <div
              className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0 border ${
                holdExpired
                  ? 'bg-red-50 text-red-600 border-red-200'
                  : isPaid
                    ? 'bg-green-50 text-green-600 border-green-200'
                    : 'bg-[#fcf8ec] text-[#8a6d29] border-[#cba858]/50'
              }`}
            >
              {holdExpired ? (
                <AlertTriangle className="h-5 w-5 sm:h-6 sm:w-6" />
              ) : isPaid ? (
                <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6" />
              ) : (
                <Check className="h-5 w-5 sm:h-6 sm:w-6" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-2xl font-heading text-[#171310] uppercase tracking-wider leading-tight">
                {headerTitle}
              </h1>

              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                {isPaid ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-green-100 text-green-800 border border-green-200">
                    <CheckCircle2 size={12} />
                    {statusBadgeText}
                  </span>
                ) : holdExpired ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-red-100 text-red-700 border border-red-200">
                    <AlertTriangle size={12} />
                    {statusBadgeText}
                  </span>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-200">
                      <Clock size={12} />
                      {statusBadgeText}
                    </span>
                    {holdTimeHm && (
                      <span
                        title={formattedExpiresAt ?? undefined}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#171310] text-[#e6c88a] border border-[#cba858]/50"
                      >
                        <Clock size={12} className="text-[#cba858]" />
                        {isEn
                          ? `Hold until ${holdTimeHm}`
                          : `Giữ phòng đến ${holdTimeHm}`}
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Compact Booking Code Bar right in view */}
          <div className="mt-3 mb-3.5 sm:mt-3.5 sm:mb-5 bg-[#FDFBF7] border border-[#cba858]/30 rounded-sm px-3 py-1.5 sm:py-2 flex items-center justify-between gap-2 text-left">
            <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold shrink-0">
                {isEn ? 'Booking ID' : 'Mã đơn'}:
              </span>
              <span className="font-mono text-xs sm:text-sm font-bold text-[#8a6d29] min-w-0 break-all">
                {booking.id}
              </span>
            </div>
            <div className="shrink-0">
              <CopyButton
                value={booking.id}
                copyLabel={copyLabel}
                copiedLabel={copiedLabel}
              />
            </div>
          </div>

          {/* 2. Primary Action Block (ABOVE Booking Summary for instant mobile action) */}
          {!isPaid && !holdExpired ? (
            activeQrUrl ? (
              <section className="bg-[#fcf8ec] border border-[#cba858]/45 rounded-sm p-3.5 sm:p-5 text-left mb-5 sm:mb-6">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e6d093]/70">
                  <h2 className="min-w-0 font-heading text-sm sm:text-base font-semibold text-[#171310] uppercase tracking-wider">
                    {isUsingCustomQr
                      ? isEn
                        ? 'Scan QR to Pay'
                        : 'Quét mã QR thanh toán'
                      : isEn
                        ? 'Quick VietQR Transfer'
                        : 'Chuyển khoản nhanh VietQR'}
                  </h2>
                  <span className="shrink-0 text-sm sm:text-base font-bold text-[#8a6d29] whitespace-nowrap tabular-nums">
                    {formattedAmount}
                  </span>
                </div>

                {/* Compact 2-line Booking Snapshot on phones so QR stays ABOVE THE FOLD */}
                <div className="sm:hidden mt-2.5 bg-white border border-[#e6d093]/80 rounded-sm px-2.5 py-2 text-xs space-y-0.5">
                  <p className="font-semibold text-[#171310] truncate">
                    {roomName}
                    <span className="font-normal text-gray-500"> · {propertyName}</span>
                  </p>
                  <p className="text-[11px] text-gray-600 truncate">
                    {shortCheckIn} → {shortCheckOut} · {guestFullName} ({maskedPhone})
                  </p>
                </div>

                {/* Rich 2-column Booking Snapshot on sm+ */}
                <div className="hidden sm:block mt-3 bg-white border border-[#e6d093]/80 rounded-sm p-3 space-y-2.5 text-sm">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                        {isEn ? 'Guest & Phone' : 'Khách hàng & SĐT'}
                      </span>
                      <p className="font-semibold text-[#171310] break-words">
                        {guestFullName}
                      </p>
                      <p className="font-mono text-xs text-gray-600">
                        {maskedPhone}
                      </p>
                    </div>
                    <div className="min-w-0 text-right">
                      <span className="block text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                        {isEn ? 'Room & Branch' : 'Phòng & Cơ sở'}
                      </span>
                      <p className="font-semibold text-[#171310] break-words">
                        {roomName}
                      </p>
                      <p className="text-xs text-gray-600 break-words">
                        {propertyName}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#e6d093]/50 flex items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                        {isEn ? 'Check-in (VN)' : 'Giờ nhận phòng (VN)'}
                      </span>
                      <span className="font-semibold text-[#171310]">
                        {formattedCheckIn}
                      </span>
                    </div>
                    <ArrowRight
                      size={14}
                      className="text-[#cba858] shrink-0"
                    />
                    <div className="min-w-0 text-right">
                      <span className="block text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                        {isEn ? 'Check-out (VN)' : 'Giờ trả phòng (VN)'}
                      </span>
                      <span className="font-semibold text-[#171310]">
                        {formattedCheckOut}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[216px_1fr] gap-3.5 sm:gap-4 items-center mt-3">
                  {/* QR Code — centered, crisp quiet-zone, zero cropping */}
                  <div className="flex flex-col items-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeQrUrl}
                      alt={
                        isUsingCustomQr
                          ? isEn
                            ? 'Payment QR Code'
                            : 'Mã QR thanh toán'
                          : 'VietQR'
                      }
                      className="w-[200px] sm:w-52 max-w-[78vw] h-auto object-contain rounded-md border border-[#e6d093] bg-white p-2 shadow-sm"
                    />
                    <a
                      href={activeQrUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={`qr-${booking.id}.png`}
                      className="mt-2.5 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[48px] px-4 py-2.5 rounded-sm bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] text-xs font-semibold tracking-wide transition-all touch-manipulation"
                    >
                      <Download size={15} className="shrink-0" />
                      <span>
                        {isEn ? 'Save / open QR image' : 'Lưu / mở ảnh QR'}
                      </span>
                    </a>
                    <p className="text-[11px] text-gray-600 mt-1.5 text-center leading-snug">
                      {isEn
                        ? 'Open banking app → Scan QR → Pick saved image'
                        : 'Mở app ngân hàng → Quét QR → Chọn ảnh vừa lưu'}
                    </p>
                  </div>

                  {/* Transfer Info + 1-Tap Copy Buttons (>= 44px tap targets) */}
                  <div className="min-w-0 space-y-2 text-sm">
                    {(bankId || accountName) && (
                      <div className="flex flex-wrap items-center justify-between gap-1 pb-1.5 border-b border-[#e6d093]/60 text-xs">
                        {bankId && (
                          <span className="font-semibold text-[#171310] uppercase tracking-wide">
                            {bankId}
                          </span>
                        )}
                        {accountName && (
                          <span className="text-gray-600 font-medium break-words">
                            {accountName}
                          </span>
                        )}
                      </div>
                    )}

                    {accountNo && (
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e6d093]/50 min-h-[48px]">
                        <div className="min-w-0 flex-1">
                          <span className="block text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                            {isEn ? 'Account No.' : 'STK'}
                          </span>
                          <span className="block font-mono text-sm font-bold text-[#8a6d29] tracking-wide min-w-0 break-all">
                            {accountNo}
                          </span>
                        </div>
                        <div className="shrink-0">
                          <CopyButton
                            value={cleanAccountNo}
                            copyLabel={copyLabel}
                            copiedLabel={copiedLabel}
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e6d093]/50 min-h-[48px]">
                      <div className="min-w-0 flex-1">
                        <span className="block text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                          {isEn ? 'Amount' : 'Số tiền'}
                        </span>
                        <span className="block text-sm sm:text-base font-bold text-red-700 tabular-nums break-words">
                          {formattedAmount}
                        </span>
                      </div>
                      <div className="shrink-0">
                        <CopyButton
                          value={rawAmount}
                          copyLabel={copyLabel}
                          copiedLabel={copiedLabel}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5 min-h-[48px]">
                      <div className="min-w-0 flex-1">
                        <span className="block text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                          {isEn
                            ? 'Transfer Note / Booking ID'
                            : 'Nội dung CK / Mã đơn'}
                        </span>
                        <span className="block font-mono text-xs sm:text-sm font-semibold text-[#171310] min-w-0 break-all">
                          {booking.id}
                        </span>
                      </div>
                      <div className="shrink-0">
                        <CopyButton
                          value={booking.id}
                          copyLabel={copyLabel}
                          copiedLabel={copiedLabel}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3-Step Payment & Bill Guide — ultra-scannable on 360px */}
                <div className="mt-4 pt-3.5 border-t border-[#e6d093]/70">
                  <p className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[#8a6d29] mb-2.5">
                    {isEn
                      ? '3 Quick Steps to Confirm'
                      : 'Hướng dẫn thanh toán 3 bước'}
                  </p>
                  <ol className="space-y-2 text-xs sm:text-sm text-[#2C261F]">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#171310] text-[#e6c88a] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <span className="min-w-0 leading-snug">
                        {isEn ? (
                          <>
                            <strong className="text-[#171310]">
                              Scan QR / transfer
                            </strong>{' '}
                            exact amount with{' '}
                            <strong className="text-[#171310]">Booking ID</strong>{' '}
                            as note.
                          </>
                        ) : (
                          <>
                            <strong className="text-[#171310]">
                              Quét mã / chuyển khoản
                            </strong>{' '}
                            đúng số tiền &amp; ghi{' '}
                            <strong className="text-[#171310]">Mã đơn</strong>.
                          </>
                        )}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#171310] text-[#e6c88a] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span className="min-w-0 leading-snug">
                        {isEn ? (
                          <>
                            <strong className="text-[#171310]">
                              Screenshot receipt
                            </strong>{' '}
                            after transfer succeeds.
                          </>
                        ) : (
                          <>
                            <strong className="text-[#171310]">Chụp bill</strong>{' '}
                            màn hình giao dịch thành công.
                          </>
                        )}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#171310] text-[#e6c88a] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span className="min-w-0 leading-snug">
                        {isEn ? (
                          <>
                            <strong className="text-[#171310]">
                              Send bill + Booking ID via Zalo / IG
                            </strong>{' '}
                            for instant confirmation.
                          </>
                        ) : (
                          <>
                            <strong className="text-[#171310]">
                              Gửi bill + mã đơn qua Zalo / IG
                            </strong>{' '}
                            để xác nhận giữ phòng ngay.
                          </>
                        )}
                      </span>
                    </li>
                  </ol>
                </div>

                {/* Prominent 1-Tap Zalo + Instagram + Hotline CTAs */}
                <div className="mt-4 pt-3.5 border-t border-[#e6d093]/70 space-y-2.5">
                  <div
                    className={
                      instagramUrl
                        ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                        : 'flex flex-col sm:flex-row items-stretch gap-2.5'
                    }
                  >
                    <a
                      href={zaloUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-full ${
                        instagramUrl ? '' : 'sm:flex-1'
                      } inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#0068FF] text-white text-sm font-semibold tracking-wide rounded-sm shadow-sm hover:bg-[#0057d6] active:scale-[0.98] transition-all touch-manipulation`}
                    >
                      <MessageCircle size={18} className="shrink-0" />
                      <span>
                        {isEn
                          ? 'Send Bill via Zalo'
                          : 'Gửi bill qua Zalo'}
                      </span>
                    </a>

                    {instagramUrl ? (
                      <a
                        href={instagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-gradient-to-r from-[#833AB4] via-[#E1306C] to-[#F77737] text-white text-sm font-semibold tracking-wide rounded-sm shadow-sm hover:opacity-95 active:scale-[0.98] transition-all touch-manipulation"
                      >
                        <InstagramIcon className="shrink-0" />
                        <span>
                          {isEn
                            ? 'Send Bill via Instagram'
                            : 'Gửi bill qua Instagram'}
                        </span>
                      </a>
                    ) : (
                      <a
                        href={`tel:${hotline}`}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 text-sm font-semibold tracking-wide rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all shrink-0 touch-manipulation"
                      >
                        <Phone size={16} className="shrink-0" />
                        <span>Hotline: {hotline}</span>
                      </a>
                    )}
                  </div>

                  {instagramUrl && (
                    <a
                      href={`tel:${hotline}`}
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 text-sm font-semibold tracking-wide rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all touch-manipulation"
                    >
                      <Phone size={16} className="shrink-0" />
                      <span>Hotline: {hotline}</span>
                    </a>
                  )}
                </div>
              </section>
            ) : (
              <section className="bg-[#fcf8ec] border border-[#cba858]/45 rounded-sm p-4 sm:p-5 text-left mb-5 sm:mb-6 space-y-3">
                <div>
                  <h2 className="font-heading text-sm sm:text-base font-semibold text-[#171310] uppercase tracking-wider">
                    {t('contactToConfirmTitle')}
                  </h2>
                  <p className="text-xs sm:text-sm text-gray-700 mt-1">
                    {t('contactToConfirmDesc')}
                  </p>
                </div>

                <div className="space-y-2.5 text-sm pt-1">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e6d093]/50 min-h-[48px]">
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                        {isEn ? 'Amount' : 'Số tiền'}
                      </span>
                      <span className="block text-sm sm:text-base font-bold text-red-700 tabular-nums break-words">
                        {formattedAmount}
                      </span>
                    </div>
                    <div className="shrink-0">
                      <CopyButton
                        value={rawAmount}
                        copyLabel={copyLabel}
                        copiedLabel={copiedLabel}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 min-h-[48px]">
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                        {isEn ? 'Note' : 'Nội dung CK'}
                      </span>
                      <span className="block font-mono text-xs sm:text-sm font-semibold text-[#171310] min-w-0 break-all">
                        {booking.id}
                      </span>
                    </div>
                    <div className="shrink-0">
                      <CopyButton
                        value={booking.id}
                        copyLabel={copyLabel}
                        copiedLabel={copiedLabel}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#e6d093]/70 space-y-2.5">
                  <div
                    className={
                      instagramUrl
                        ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                        : 'flex flex-col sm:flex-row items-stretch gap-2.5'
                    }
                  >
                    <a
                      href={zaloUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-full ${
                        instagramUrl ? '' : 'sm:flex-1'
                      } inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#0068FF] text-white text-sm font-semibold tracking-wide rounded-sm shadow-sm hover:bg-[#0057d6] active:scale-[0.98] transition-all touch-manipulation`}
                    >
                      <MessageCircle size={18} className="shrink-0" />
                      <span>{t('chatZalo')}</span>
                    </a>
                    {instagramUrl ? (
                      <a
                        href={instagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-gradient-to-r from-[#833AB4] via-[#E1306C] to-[#F77737] text-white text-sm font-semibold tracking-wide rounded-sm shadow-sm hover:opacity-95 active:scale-[0.98] transition-all touch-manipulation"
                      >
                        <InstagramIcon className="shrink-0" />
                        <span>
                          {isEn
                            ? 'Send Bill via Instagram'
                            : 'Gửi bill qua Instagram'}
                        </span>
                      </a>
                    ) : (
                      <a
                        href={`tel:${hotline}`}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 text-sm font-semibold tracking-wide rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all shrink-0 touch-manipulation"
                      >
                        <Phone size={16} className="shrink-0" />
                        <span>Hotline: {hotline}</span>
                      </a>
                    )}
                  </div>
                  {instagramUrl && (
                    <a
                      href={`tel:${hotline}`}
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 text-sm font-semibold tracking-wide rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all touch-manipulation"
                    >
                      <Phone size={16} className="shrink-0" />
                      <span>Hotline: {hotline}</span>
                    </a>
                  )}
                </div>
              </section>
            )
          ) : isPaid ? (
            <section className="bg-green-50 border border-green-200 rounded-sm p-4 sm:p-5 text-left mb-5 sm:mb-6 space-y-3.5">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="text-green-600 shrink-0 mt-0.5"
                  size={20}
                />
                <div>
                  <h2 className="font-heading text-base font-semibold text-green-900 uppercase tracking-wider">
                    {t('paidConfirmTitle')}
                  </h2>
                  <p className="text-xs sm:text-sm text-green-800 mt-0.5">
                    {t('paidConfirmDesc')}
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch gap-2.5 pt-1">
                <a
                  href={zaloUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#0068FF] text-white text-sm font-semibold rounded-sm hover:bg-[#0057d6] active:scale-[0.98] transition-all touch-manipulation"
                >
                  <MessageCircle size={18} className="shrink-0" />
                  <span>{t('chatZalo')}</span>
                </a>
                <a
                  href={`tel:${hotline}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 text-sm font-semibold rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all shrink-0 touch-manipulation"
                >
                  <Phone size={16} className="shrink-0" />
                  <span>Hotline: {hotline}</span>
                </a>
              </div>
            </section>
          ) : (
            <section className="bg-red-50 border border-red-200 rounded-sm p-4 sm:p-5 text-left mb-5 sm:mb-6 space-y-3.5">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="text-red-600 shrink-0 mt-0.5"
                  size={20}
                />
                <div>
                  <h2 className="font-heading text-base font-semibold text-red-900 uppercase tracking-wider">
                    {t('expiredTitle')}
                  </h2>
                  <p className="text-xs sm:text-sm text-red-800 mt-0.5">
                    {t('expiredDesc')}
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch gap-2.5 pt-1">
                <Link
                  href="/search"
                  className="w-full sm:w-auto inline-flex items-center justify-center min-h-[48px] px-5 py-3 bg-[#171310] text-[#e6c88a] text-xs uppercase tracking-widest font-semibold rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all touch-manipulation"
                >
                  {t('rebookNow')}
                </Link>
                <a
                  href={zaloUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#0068FF] text-white text-sm font-semibold rounded-sm hover:bg-[#0057d6] active:scale-[0.98] transition-all touch-manipulation"
                >
                  <MessageCircle size={18} className="shrink-0" />
                  <span>{t('chatZalo')}</span>
                </a>
                <a
                  href={`tel:${hotline}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-white text-[#171310] border border-[#171310]/30 text-sm font-semibold rounded-sm hover:bg-[#fcf8ec] active:scale-[0.98] transition-all shrink-0 touch-manipulation"
                >
                  <Phone size={16} className="shrink-0" />
                  <span>{hotline}</span>
                </a>
              </div>
            </section>
          )}

          {/* 3. Compact Booking Summary Card (BELOW Payment / Status Action) */}
          <section className="bg-[#FDFBF7] border border-[#cba858]/25 rounded-sm p-3.5 sm:p-5 text-left space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a6d29] shrink-0">
                {isEn ? 'Booking Summary' : 'Chi tiết đặt phòng'}
              </h2>
              <span className="text-xs font-medium text-gray-600 min-w-0 break-words">
                {packageLabel}
              </span>
            </div>

            {/* Room & Property */}
            <div>
              <p className="font-heading text-base sm:text-lg font-semibold text-[#171310] leading-snug break-words">
                {roomName}
              </p>
              <p className="text-xs sm:text-sm text-gray-600 mt-0.5 break-words">
                {propertyName}
              </p>
            </div>

            {/* Multi-Night Summary Banner (when booking spans >= 2 nights) */}
            {isMultiNight && (
              <div className="bg-[#fcf8ec] border border-[#cba858]/40 rounded-sm px-3 py-2.5 space-y-1 text-xs">
                <div className="flex items-start gap-2 text-[#171310] font-semibold leading-snug">
                  <Moon
                    size={14}
                    className="text-[#8a6d29] shrink-0 mt-0.5"
                  />
                  <span className="min-w-0 break-words">
                    {isEn
                      ? `${effectiveNightCount} nights · Check-in ${shortCheckIn} → Check-out ${shortCheckOut}`
                      : `${effectiveNightCount} đêm · Nhận ${shortCheckIn} → Trả ${shortCheckOut}`}
                  </span>
                </div>
                {nightlySummary && (
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 pl-5 text-[11px] text-[#6e5621]">
                    <span className="min-w-0 break-words">
                      {nightlySummary.groupedLine}
                    </span>
                    <span className="font-semibold text-[#8a6d29] whitespace-nowrap">
                      {nightlySummary.avgPerNightLabel}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* VN Check-in -> Check-out */}
            <div className="bg-white border border-[#cba858]/20 rounded-sm px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold block">
                  {isEn ? 'Check-in (VN)' : 'Nhận phòng'}
                </span>
                <span className="font-semibold text-[#171310] break-words">
                  {formattedCheckIn}
                </span>
              </div>
              <ArrowRight
                size={15}
                className="hidden sm:block text-[#cba858] shrink-0"
              />
              <div className="min-w-0 sm:text-right">
                <span className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold block">
                  {isEn ? 'Check-out (VN)' : 'Trả phòng'}
                </span>
                <span className="font-semibold text-[#171310] break-words">
                  {formattedCheckOut}
                </span>
              </div>
            </div>

            {/* Guest (Name + Masked Phone only) & Total */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-[#cba858]/20">
              <div className="min-w-0">
                <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold mb-0.5">
                  {t('guest')}
                </p>
                <p className="text-sm font-semibold text-[#171310] break-words">
                  {booking.guest.lastName} {booking.guest.firstName}
                </p>
                <p className="text-xs sm:text-sm text-gray-600 font-mono">
                  {maskedPhone}
                </p>
              </div>
              <div className="min-w-0 sm:text-right">
                <p className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold mb-0.5">
                  {t('totalPrice')}
                </p>
                {hasLosOrDiscount && originalSubtotal && (
                  <p className="text-xs line-through text-gray-500 leading-tight tabular-nums">
                    {formatVnd(originalSubtotal)}
                  </p>
                )}
                <p className="font-bold text-[#8a6d29] text-base sm:text-lg leading-tight tabular-nums">
                  {formattedAmount}
                </p>
                {hasLosOrDiscount && (
                  <div className="mt-1 flex sm:justify-end">
                    <span className="inline-flex max-w-full items-start gap-1 px-2.5 py-1 rounded-lg sm:rounded-full text-[11px] font-semibold leading-snug bg-emerald-50 text-emerald-800 border border-emerald-200">
                      <Sparkles
                        size={11}
                        className="text-emerald-600 shrink-0 mt-0.5"
                      />
                      <span className="min-w-0 break-words text-left">
                        {discountLabel} · -{formatVnd(effectiveDiscountAmount)}
                      </span>
                    </span>
                  </div>
                )}
                <p
                  className={`text-xs font-semibold mt-0.5 ${
                    isPaid
                      ? 'text-green-700'
                      : holdExpired
                        ? 'text-red-600'
                        : 'text-amber-700'
                  }`}
                >
                  {statusBadgeText}
                </p>
              </div>
            </div>

            {/* Dark-Gold Combo Breakdown (when comboBreakdown exists) */}
            {comboSegments.length > 0 && (
              <div className="bg-[#171310] text-[#FDFBF7] border border-[#cba858]/40 rounded-sm p-3 sm:p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 border-b border-[#cba858]/25 pb-2">
                  <span className="min-w-0 text-[11px] uppercase tracking-[0.14em] text-[#e6c88a] font-semibold inline-flex items-center gap-1.5">
                    <Sparkles size={12} className="text-[#cba858] shrink-0" />
                    <span className="truncate">
                      {isEn ? 'Combo Breakdown' : 'Chi tiết gói Combo'}
                    </span>
                  </span>
                  <span className="text-[10px] text-[#FDFBF7]/70 whitespace-nowrap shrink-0">
                    {isMultiNight
                      ? isEn
                        ? `${effectiveNightCount} nights`
                        : `${effectiveNightCount} đêm`
                      : `${comboSegments.length} ${
                          isEn
                            ? comboSegments.length > 1
                              ? 'segments'
                              : 'segment'
                            : 'chặng'
                        }`}
                  </span>
                </div>

                <div className="divide-y divide-[#cba858]/15">
                  {comboSegments.map((seg, idx) => {
                    const timeRange =
                      seg.startAt && seg.endAt
                        ? isMultiNight
                          ? `${formatVnHmDdMm(seg.startAt)} → ${formatVnHmDdMm(seg.endAt)}`
                          : `${formatVnHm(seg.startAt)}–${formatVnHm(seg.endAt)}`
                        : seg.displayStart && seg.displayEnd
                          ? `${seg.displayStart} → ${seg.displayEnd}`
                          : '';
                    return (
                      <div
                        key={`${seg.label}-${idx}`}
                        className="py-1.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#FDFBF7] break-words">
                              {isEn ? seg.labelEn : seg.label}
                            </span>
                            {seg.specialRuleName && (
                              <span className="px-1.5 py-0.5 text-[10px] rounded-[2px] bg-amber-500/20 text-amber-200 border border-amber-400/40 font-semibold">
                                {seg.specialRuleName} ×{seg.specialMultiplier}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#FDFBF7]/65 mt-0.5">
                            {timeRange ? `${timeRange} • ` : ''}
                            {seg.isWeekend
                              ? isEn
                                ? 'Fri–Sun'
                                : 'Thứ 6–CN'
                              : isEn
                                ? 'Mon–Thu'
                                : 'Thứ 2–T5'}
                          </p>
                        </div>
                        <span className="font-semibold text-[#e6c88a] whitespace-nowrap shrink-0 tabular-nums">
                          {formatVnd(seg.price)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {hasLosOrDiscount && (
                  <div className="pt-2 border-t border-[#cba858]/25 space-y-2 text-xs">
                    {originalSubtotal && (
                      <div className="flex justify-between gap-2 text-[#FDFBF7]/70">
                        <span>{isEn ? 'Subtotal' : 'Tạm tính'}</span>
                        <span className="line-through text-[#FDFBF7]/65 tabular-nums shrink-0">
                          {formatVnd(originalSubtotal)}
                        </span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-1.5 text-emerald-200">
                      <span className="inline-flex min-w-0 items-start gap-1.5 font-medium leading-snug">
                        <Sparkles
                          size={11}
                          className="text-emerald-300 shrink-0 mt-0.5"
                        />
                        <span className="min-w-0 break-words">
                          {discountLabel}
                        </span>
                      </span>
                      <span className="font-semibold whitespace-nowrap shrink-0 tabular-nums text-emerald-200">
                        -{formatVnd(effectiveDiscountAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 pt-1.5 border-t border-[#cba858]/20 font-semibold text-[#e6c88a]">
                      <span>{isEn ? 'Total payment' : 'Tổng thanh toán'}</span>
                      <span className="whitespace-nowrap shrink-0 tabular-nums">
                        {formattedAmount}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Cancellation Policy (from SiteSetting if configured) */}
            {cancellationPolicy && (
              <div className="bg-white border border-[#cba858]/25 rounded-sm p-3.5 text-left">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#8a6d29] mb-1 inline-flex items-center gap-1.5">
                  <FileText size={13} />
                  {isEn ? 'Cancellation Policy' : 'Chính sách hủy & đổi lịch'}
                </h3>
                <p className="text-xs text-gray-600 whitespace-pre-line leading-relaxed">
                  {cancellationPolicy}
                </p>
              </div>
            )}
          </section>

          {/* Back to Home Link */}
          <div className="mt-5 sm:mt-6 text-center">
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex min-h-[48px] items-center justify-center gap-2 px-6 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/40 uppercase text-xs tracking-widest font-semibold rounded-sm hover:bg-[#cba858] hover:text-[#171310] transition-colors duration-300 touch-manipulation"
            >
              <Home size={14} />
              <span>{isEn ? 'Back to Home' : 'Về trang chủ'}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
