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

function parseComboBreakdown(raw: unknown): ComboSegment[] {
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

export default async function ThankYouPage({ searchParams }: Props) {
  const locale = await getLocale();
  const isEn = locale === 'en';
  const t = await getTranslations('ThankYou');
  const params = await searchParams;
  const bookingId =
    typeof params.bookingId === 'string' ? params.bookingId : undefined;

  if (!bookingId) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16 px-4 text-center">
        <h1 className="text-2xl font-heading text-[#171310] mb-6">
          {t('missingBookingId')}
        </h1>
        <Link
          href="/"
          className="inline-block px-6 py-3 bg-[#171310] text-[#e6c88a] uppercase text-xs tracking-widest font-semibold hover:bg-[#cba858] hover:text-[#171310] transition-colors duration-300"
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
      <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16 px-4 text-center">
        <h1 className="text-2xl font-heading text-[#171310] mb-6">
          {t('notFound')}
        </h1>
        <Link
          href="/"
          className="inline-block px-6 py-3 bg-[#171310] text-[#e6c88a] uppercase text-xs tracking-widest font-semibold hover:bg-[#cba858] hover:text-[#171310] transition-colors duration-300"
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

  const comboSegments = parseComboBreakdown(booking.comboBreakdown);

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

  const copyLabel = t('copy');
  const copiedLabel = t('copied');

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
    <div className="min-h-screen bg-[#FDFBF7] pt-3 sm:pt-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] font-sans">
      <div className="hidden sm:block">
        <BookingProgress currentStep={3} />
      </div>

      <div className="container mx-auto px-3 sm:px-4 max-w-2xl">
        <div className="bg-white p-5 sm:p-8 md:p-10 shadow-lg border border-[#cba858]/20 border-t-4 border-t-[#cba858] rounded-sm relative overflow-hidden">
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
          <div className="mt-3.5 mb-4 sm:mb-5 bg-[#FDFBF7] border border-[#cba858]/30 rounded-sm px-3 py-2 flex items-center justify-between gap-2 text-left">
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
              <section className="bg-[#fcf8ec] border border-[#cba858]/45 rounded-sm p-4 sm:p-5 text-left mb-5 sm:mb-6">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#e6d093]/70">
                  <h2 className="font-heading text-sm sm:text-base font-semibold text-[#171310] uppercase tracking-wider">
                    {isUsingCustomQr
                      ? isEn
                        ? 'Scan QR to Pay'
                        : 'Quét mã QR thanh toán'
                      : isEn
                        ? 'Quick VietQR Transfer'
                        : 'Chuyển khoản nhanh VietQR'}
                  </h2>
                  <span className="text-sm sm:text-base font-bold text-[#8a6d29] whitespace-nowrap">
                    {formattedAmount}
                  </span>
                </div>

                {/* Above-the-fold Essential Booking Snapshot inside QR card */}
                <div className="mt-3 bg-white border border-[#e6d093]/80 rounded-sm p-3 space-y-2.5 text-xs sm:text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                    <div className="min-w-0 sm:text-right">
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

                  <div className="pt-2 border-t border-[#e6d093]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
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
                      className="hidden sm:block text-[#cba858] shrink-0"
                    />
                    <div className="min-w-0 sm:text-right">
                      <span className="block text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                        {isEn ? 'Check-out (VN)' : 'Giờ trả phòng (VN)'}
                      </span>
                      <span className="font-semibold text-[#171310]">
                        {formattedCheckOut}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[216px_1fr] gap-4 items-center mt-3.5">
                  {/* QR Code */}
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
                      className="w-48 sm:w-52 max-w-full h-auto rounded-md border border-[#e6d093] bg-white p-1.5 shadow-sm"
                    />
                    <a
                      href={activeQrUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={`qr-${booking.id}.png`}
                      className="mt-2.5 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[48px] px-4 py-2.5 rounded-sm bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] text-xs font-semibold tracking-wide transition-all"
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

                  {/* Transfer Info + 1-Tap Copy Buttons */}
                  <div className="min-w-0 space-y-2.5 text-sm">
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
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e6d093]/50">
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

                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e6d093]/50">
                      <div className="min-w-0 flex-1">
                        <span className="block text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                          {isEn ? 'Total Amount' : 'Tổng tiền'}
                        </span>
                        <span className="block text-sm sm:text-base font-bold text-red-700 break-words">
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

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="min-w-0 flex-1">
                        <span className="block text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                          {isEn
                            ? 'Booking ID / Transfer Note'
                            : 'Mã đặt phòng / Nội dung CK'}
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

                {/* 3-Step Payment & Bill Guide */}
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
                      <span className="leading-snug">
                        {isEn ? (
                          <>
                            Transfer the exact amount and enter your{' '}
                            <strong className="text-[#171310]">
                              Booking ID
                            </strong>{' '}
                            as the note via the QR code above.
                          </>
                        ) : (
                          <>
                            Chuyển khoản đúng số tiền &amp; ghi nội dung là{' '}
                            <strong className="text-[#171310]">Mã đơn</strong>{' '}
                            qua mã QR bên trên.
                          </>
                        )}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#171310] text-[#e6c88a] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span className="leading-snug">
                        {isEn
                          ? 'Take a screenshot of the successful transfer receipt (bill).'
                          : 'Chụp lại màn hình giao dịch thành công (bill).'}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#171310] text-[#e6c88a] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span className="leading-snug">
                        {isEn ? (
                          <>
                            Send the{' '}
                            <strong className="text-[#171310]">
                              receipt + Booking ID
                            </strong>{' '}
                            via{' '}
                            <strong className="text-[#171310]">Zalo</strong> or{' '}
                            <strong className="text-[#171310]">
                              Instagram
                            </strong>{' '}
                            for immediate confirmation.
                          </>
                        ) : (
                          <>
                            Gửi{' '}
                            <strong className="text-[#171310]">
                              ảnh bill + mã đặt phòng
                            </strong>{' '}
                            qua{' '}
                            <strong className="text-[#171310]">Zalo</strong>{' '}
                            hoặc{' '}
                            <strong className="text-[#171310]">
                              Instagram
                            </strong>{' '}
                            để được xác nhận ngay.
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
                      } inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#0068FF] text-white text-sm font-semibold tracking-wide rounded-sm shadow-sm hover:bg-[#0057d6] active:scale-[0.98] transition-all`}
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
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-gradient-to-r from-[#833AB4] via-[#E1306C] to-[#F77737] text-white text-sm font-semibold tracking-wide rounded-sm shadow-sm hover:opacity-95 active:scale-[0.98] transition-all"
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
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 text-sm font-semibold tracking-wide rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all shrink-0"
                      >
                        <Phone size={16} className="shrink-0" />
                        <span>Hotline: {hotline}</span>
                      </a>
                    )}
                  </div>

                  {instagramUrl && (
                    <a
                      href={`tel:${hotline}`}
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 text-sm font-semibold tracking-wide rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all"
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
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e6d093]/50">
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                        {isEn ? 'Amount' : 'Số tiền'}
                      </span>
                      <span className="block text-sm sm:text-base font-bold text-red-700 break-words">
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
                  <div className="flex items-center justify-between gap-2">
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
                      } inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#0068FF] text-white text-sm font-semibold tracking-wide rounded-sm shadow-sm hover:bg-[#0057d6] active:scale-[0.98] transition-all`}
                    >
                      <MessageCircle size={18} className="shrink-0" />
                      <span>{t('chatZalo')}</span>
                    </a>
                    {instagramUrl ? (
                      <a
                        href={instagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-gradient-to-r from-[#833AB4] via-[#E1306C] to-[#F77737] text-white text-sm font-semibold tracking-wide rounded-sm shadow-sm hover:opacity-95 active:scale-[0.98] transition-all"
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
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 text-sm font-semibold tracking-wide rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all shrink-0"
                      >
                        <Phone size={16} className="shrink-0" />
                        <span>Hotline: {hotline}</span>
                      </a>
                    )}
                  </div>
                  {instagramUrl && (
                    <a
                      href={`tel:${hotline}`}
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 text-sm font-semibold tracking-wide rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all"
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
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#0068FF] text-white text-sm font-semibold rounded-sm hover:bg-[#0057d6] active:scale-[0.98] transition-all"
                >
                  <MessageCircle size={18} className="shrink-0" />
                  <span>{t('chatZalo')}</span>
                </a>
                <a
                  href={`tel:${hotline}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/60 text-sm font-semibold rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all shrink-0"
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
                  className="w-full sm:w-auto inline-flex items-center justify-center min-h-[48px] px-5 py-3 bg-[#171310] text-[#e6c88a] text-xs uppercase tracking-widest font-semibold rounded-sm hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all"
                >
                  {t('rebookNow')}
                </Link>
                <a
                  href={zaloUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-[#0068FF] text-white text-sm font-semibold rounded-sm hover:bg-[#0057d6] active:scale-[0.98] transition-all"
                >
                  <MessageCircle size={18} className="shrink-0" />
                  <span>{t('chatZalo')}</span>
                </a>
                <a
                  href={`tel:${hotline}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 bg-white text-[#171310] border border-[#171310]/30 text-sm font-semibold rounded-sm hover:bg-[#fcf8ec] active:scale-[0.98] transition-all shrink-0"
                >
                  <Phone size={16} className="shrink-0" />
                  <span>{hotline}</span>
                </a>
              </div>
            </section>
          )}

          {/* 3. Compact Booking Summary Card (BELOW Payment / Status Action) */}
          <section className="bg-[#FDFBF7] border border-[#cba858]/25 rounded-sm p-4 sm:p-5 text-left space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a6d29]">
                {isEn ? 'Booking Summary' : 'Chi tiết đặt phòng'}
              </h2>
              <span className="text-xs font-medium text-gray-500">
                {packageLabel}
              </span>
            </div>

            {/* Room & Property */}
            <div>
              <p className="font-heading text-base sm:text-lg font-semibold text-[#171310] leading-snug">
                {roomName}
              </p>
              <p className="text-xs sm:text-sm text-gray-600 mt-0.5">
                {propertyName}
              </p>
            </div>

            {/* VN Check-in -> Check-out */}
            <div className="bg-white border border-[#cba858]/20 rounded-sm px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold block">
                  {isEn ? 'Check-in (VN)' : 'Nhận phòng'}
                </span>
                <span className="font-semibold text-[#171310]">
                  {formattedCheckIn}
                </span>
              </div>
              <ArrowRight
                size={15}
                className="hidden sm:block text-[#cba858] shrink-0"
              />
              <div className="sm:text-right">
                <span className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold block">
                  {isEn ? 'Check-out (VN)' : 'Trả phòng'}
                </span>
                <span className="font-semibold text-[#171310]">
                  {formattedCheckOut}
                </span>
              </div>
            </div>

            {/* Guest (Name + Masked Phone only) & Total */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-[#cba858]/20">
              <div>
                <p className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold mb-0.5">
                  {t('guest')}
                </p>
                <p className="text-sm font-semibold text-[#171310]">
                  {booking.guest.lastName} {booking.guest.firstName}
                </p>
                <p className="text-xs sm:text-sm text-gray-600 font-mono">
                  {maskedPhone}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold mb-0.5">
                  {t('totalPrice')}
                </p>
                <p className="font-bold text-[#8a6d29] text-base sm:text-lg">
                  {formattedAmount}
                </p>
                <p
                  className={`text-xs font-semibold ${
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
              <div className="bg-[#171310] text-[#FDFBF7] border border-[#cba858]/40 rounded-sm p-3.5 sm:p-4 space-y-2">
                <div className="flex items-center justify-between border-b border-[#cba858]/25 pb-2">
                  <span className="text-[11px] uppercase tracking-[0.14em] text-[#e6c88a] font-semibold inline-flex items-center gap-1.5">
                    <Sparkles size={12} className="text-[#cba858]" />
                    {isEn ? 'Combo Breakdown' : 'Chi tiết gói Combo'}
                  </span>
                  <span className="text-[10px] text-[#FDFBF7]/60">
                    {comboSegments.length}{' '}
                    {isEn
                      ? comboSegments.length > 1
                        ? 'segments'
                        : 'segment'
                      : 'chặng'}
                  </span>
                </div>

                <div className="divide-y divide-[#cba858]/15">
                  {comboSegments.map((seg, idx) => {
                    const timeRange =
                      seg.startAt && seg.endAt
                        ? `${formatVnHm(seg.startAt)}–${formatVnHm(seg.endAt)}`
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
                            <span className="font-semibold text-[#FDFBF7]">
                              {isEn ? seg.labelEn : seg.label}
                            </span>
                            {seg.specialRuleName && (
                              <span className="px-1.5 py-0.5 text-[10px] rounded-[2px] bg-amber-500/20 text-amber-200 border border-amber-400/40 font-semibold">
                                {seg.specialRuleName} ×{seg.specialMultiplier}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#FDFBF7]/60 mt-0.5">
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
                        <span className="font-semibold text-[#e6c88a] whitespace-nowrap">
                          {formatVnd(seg.price)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {booking.discountAmount > 0 && (
                  <div className="pt-2 border-t border-[#cba858]/25 flex justify-between text-xs text-emerald-300">
                    <span>{isEn ? 'Discount' : 'Giảm giá'}</span>
                    <span>-{formatVnd(booking.discountAmount)}</span>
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
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#171310] text-[#e6c88a] border border-[#cba858]/40 uppercase text-xs tracking-widest font-semibold rounded-sm hover:bg-[#cba858] hover:text-[#171310] transition-colors duration-300"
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
