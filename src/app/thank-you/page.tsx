import { prisma } from '@/lib/prisma';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { BookingProgress } from '@/components/ui/BookingProgress';
import { CopyButton } from '@/components/ui/CopyButton';
import {
  buildVietQrUrl,
  buildZaloUrl,
  DEFAULT_HOTLINE,
  formatVietnamDateTime,
  getPackageLabel,
  isHoldExpired,
  maskPhone,
} from '@/lib/booking';

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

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
        <h1 className="text-2xl font-heading text-text-dark mb-6">
          {t('missingBookingId')}
        </h1>
        <Link
          href="/"
          className="inline-block px-6 py-3 bg-text-dark text-white uppercase text-xs tracking-widest font-semibold hover:bg-primary-gold transition-colors duration-300"
        >
          {t('backToHome')}
        </Link>
      </div>
    );
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      room: {
        include: { property: true },
      },
      guest: true,
    },
  });

  if (!booking) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16 px-4 text-center">
        <h1 className="text-2xl font-heading text-text-dark mb-6">
          {t('notFound')}
        </h1>
        <Link
          href="/"
          className="inline-block px-6 py-3 bg-text-dark text-white uppercase text-xs tracking-widest font-semibold hover:bg-primary-gold transition-colors duration-300"
        >
          {t('backToHome')}
        </Link>
      </div>
    );
  }

  const isPaid = booking.paymentStatus === 'PAID';
  const holdExpired = !isPaid && isHoldExpired(booking);

  const hotline = process.env.NEXT_PUBLIC_ZALO_PHONE || DEFAULT_HOTLINE;
  const zaloPrefill = isEn
    ? `Hello 23 Residence, I would like to confirm booking #${booking.id}`
    : `Chào 23 Residence, mình muốn xác nhận đơn đặt phòng #${booking.id}`;
  const zaloUrl = buildZaloUrl(hotline, zaloPrefill);

  const bankId = process.env.VIETQR_BANK_ID?.trim() || '';
  const accountNo = process.env.VIETQR_ACCOUNT_NO?.trim() || '';
  const accountName = process.env.VIETQR_ACCOUNT_NAME?.trim() || '';

  const vietQrUrl = buildVietQrUrl({
    bankId,
    accountNo,
    accountName,
    amount: booking.totalPrice,
    addInfo: booking.id,
  });

  const formattedCheckIn = formatVietnamDateTime(booking.checkIn, locale);
  const formattedCheckOut = formatVietnamDateTime(booking.checkOut, locale);
  const packageLabel = getPackageLabel(booking.bookingType, locale);
  const maskedPhone = maskPhone(booking.guest.phone);
  const formattedExpiresAt = booking.expiresAt
    ? formatVietnamDateTime(booking.expiresAt, locale)
    : null;

  const roundedAmount = Math.round(booking.totalPrice);
  const formattedAmount = `${roundedAmount.toLocaleString(isEn ? 'en-US' : 'vi-VN')} ${isEn ? 'VND' : '₫'}`;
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

  return (
    <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16 font-sans">
      <BookingProgress currentStep={3} />
      <div className="container mx-auto px-4 max-w-2xl text-center">
        <div className="bg-white p-8 md:p-12 shadow-lg border-t-4 border-primary-gold relative overflow-hidden">
          {/* Decorative Elements */}
          <div className="absolute top-0 left-0 w-16 h-16 border-t border-l border-primary-gold opacity-20 m-2" />
          <div className="absolute top-0 right-0 w-16 h-16 border-t border-r border-primary-gold opacity-20 m-2" />

          <div
            className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 ${
              holdExpired
                ? 'bg-red-50 text-red-600'
                : isPaid
                  ? 'bg-green-50 text-green-600'
                  : 'bg-amber-50 text-amber-600'
            }`}
          >
            {holdExpired ? (
              <AlertTriangle className="h-10 w-10" />
            ) : (
              <Check className="h-10 w-10" />
            )}
          </div>

          <div className="flex flex-col md:flex-row justify-between items-center mb-2 gap-4">
            <h1 className="text-2xl md:text-3xl font-heading text-text-dark uppercase tracking-widest text-center md:text-left">
              {holdExpired ? t('expiredTitle') : t('successTitle')}
            </h1>
            <Link
              href="/"
              className="px-6 py-2 border border-primary-gold text-primary-gold hover:bg-primary-gold hover:text-white transition-colors duration-300 text-sm uppercase tracking-widest font-semibold rounded shrink-0"
            >
              {t('backToHome')}
            </Link>
          </div>
          <p className="text-gray-500 mb-6 text-sm text-center md:text-left">
            {holdExpired ? t('expiredDesc') : t('successDesc')}
          </p>

          {/* Status & Hold Timer Banner */}
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 mb-6">
            {isPaid ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-green-100 text-green-800 border border-green-200">
                <CheckCircle2 size={14} />
                {t('statusPaid')}
              </span>
            ) : holdExpired ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-red-100 text-red-700 border border-red-200">
                <AlertTriangle size={14} />
                {t('statusExpired')}
              </span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-200">
                  <Clock size={14} />
                  {t('statusPending')}
                </span>
                {formattedExpiresAt && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-900 border border-amber-200">
                    <Clock size={13} />
                    {t('holdUntil', { time: formattedExpiresAt })}
                  </span>
                )}
              </>
            )}
          </div>

          {/* Booking Summary */}
          <div className="bg-gray-50 p-6 rounded text-left mb-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">
                  {t('bookingId')}
                </p>
                <p className="text-lg font-mono text-primary-gold break-all">
                  {booking.id}
                </p>
              </div>
              <CopyButton
                value={booking.id}
                copyLabel={copyLabel}
                copiedLabel={copiedLabel}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">
                  {t('guest')}
                </p>
                <p className="font-semibold text-text-dark">
                  {booking.guest.lastName} {booking.guest.firstName}
                </p>
                <p className="text-sm text-gray-600 font-mono">{maskedPhone}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">
                  {t('totalPrice')}
                </p>
                <p className="font-bold text-primary-gold text-lg">
                  {formattedAmount}
                </p>
                <p
                  className={`text-xs mt-1 font-semibold ${
                    isPaid
                      ? 'text-green-700'
                      : holdExpired
                        ? 'text-red-600'
                        : 'text-amber-700'
                  }`}
                >
                  {isPaid
                    ? t('statusPaid')
                    : holdExpired
                      ? t('statusExpired')
                      : t('statusPending')}
                </p>
              </div>
            </div>

            <div className="border-t border-gray-200 pt-4 mt-2 space-y-1.5">
              <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold">
                {t('roomDetails')}
              </p>
              <p className="font-semibold text-text-dark">
                {roomName} - {propertyName}
              </p>
              <p className="text-xs text-gray-500">
                <span className="font-semibold uppercase tracking-wider">
                  {t('package')}:
                </span>{' '}
                <span className="text-text-dark font-medium">
                  {packageLabel}
                </span>
              </p>
              <p className="text-sm text-gray-600 font-medium">
                {formattedCheckIn} ➔ {formattedCheckOut}
              </p>
            </div>
          </div>

          {/* Payment / Status Action Block */}
          {isPaid ? (
            <div className="bg-green-50 p-6 rounded text-left mb-8 border border-green-200">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="text-green-600 shrink-0 mt-0.5"
                  size={22}
                />
                <div>
                  <h3 className="font-heading text-lg text-green-800 mb-1 uppercase tracking-wider">
                    {t('paidConfirmTitle')}
                  </h3>
                  <p className="text-sm text-green-700">
                    {t('paidConfirmDesc')}
                  </p>
                </div>
              </div>
            </div>
          ) : holdExpired ? (
            <div className="bg-red-50 p-6 rounded text-left mb-8 border border-red-200 space-y-4">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="text-red-600 shrink-0 mt-0.5"
                  size={22}
                />
                <div>
                  <h3 className="font-heading text-lg text-red-800 mb-1 uppercase tracking-wider">
                    {t('expiredTitle')}
                  </h3>
                  <p className="text-sm text-red-700">{t('expiredDesc')}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/#rooms"
                  className="inline-flex items-center justify-center px-5 py-2.5 bg-text-dark text-white text-xs uppercase tracking-widest font-semibold rounded hover:bg-primary-gold transition-colors"
                >
                  {t('rebookNow')}
                </Link>
              </div>
            </div>
          ) : vietQrUrl ? (
            <div className="bg-[#fcf8ec] p-6 rounded text-left mb-8 border border-[#e6d093]">
              <h3 className="font-heading text-lg text-primary-gold mb-2 uppercase tracking-wider">
                {t('paymentInstructions')}
              </h3>
              <p className="text-sm text-gray-700 mb-4">{t('paymentDesc')}</p>

              {formattedExpiresAt && (
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 bg-amber-100/70 border border-amber-300/80 rounded px-3 py-2 mb-5">
                  <Clock size={14} className="shrink-0" />
                  <span>{t('holdUntil', { time: formattedExpiresAt })}</span>
                </div>
              )}

              <div className="flex flex-col items-center mb-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={vietQrUrl}
                  alt="VietQR"
                  className="w-56 sm:w-64 h-auto rounded-md border border-[#e6d093] bg-white p-2 shadow-sm"
                />
                <p className="text-xs text-gray-600 mt-2 text-center">
                  {t('vietQrScanHint')}
                </p>
              </div>

              <div className="space-y-3 text-sm text-gray-800 font-medium">
                <div className="flex items-center justify-between gap-2 border-b border-[#e6d093]/50 pb-2">
                  <span className="text-gray-500 uppercase text-xs tracking-wider">
                    {t('bank')}:
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{bankId}</span>
                    <CopyButton
                      value={bankId}
                      copyLabel={copyLabel}
                      copiedLabel={copiedLabel}
                    />
                  </div>
                </div>

                {accountName && (
                  <div className="flex items-center justify-between gap-2 border-b border-[#e6d093]/50 pb-2">
                    <span className="text-gray-500 uppercase text-xs tracking-wider">
                      {t('accountName')}:
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{accountName}</span>
                      <CopyButton
                        value={accountName}
                        copyLabel={copyLabel}
                        copiedLabel={copiedLabel}
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 border-b border-[#e6d093]/50 pb-2">
                  <span className="text-gray-500 uppercase text-xs tracking-wider">
                    {t('accountNo')}:
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-primary-gold tracking-wider font-mono">
                      {accountNo}
                    </span>
                    <CopyButton
                      value={cleanAccountNo}
                      copyLabel={copyLabel}
                      copiedLabel={copiedLabel}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-b border-[#e6d093]/50 pb-2">
                  <span className="text-gray-500 uppercase text-xs tracking-wider">
                    {t('transferMessage')}:
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs sm:text-sm break-all">
                      {booking.id}
                    </span>
                    <CopyButton
                      value={booking.id}
                      copyLabel={copyLabel}
                      copiedLabel={copiedLabel}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-gray-500 uppercase text-xs tracking-wider">
                    {t('amount')}:
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-red-600 text-base">
                      {formattedAmount}
                    </span>
                    <CopyButton
                      value={rawAmount}
                      copyLabel={copyLabel}
                      copiedLabel={copiedLabel}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-[#fcf8ec] p-6 rounded text-left mb-8 border border-[#e6d093] space-y-4">
              <h3 className="font-heading text-lg text-primary-gold uppercase tracking-wider">
                {t('contactToConfirmTitle')}
              </h3>
              <p className="text-sm text-gray-700">
                {t('contactToConfirmDesc')}
              </p>

              {formattedExpiresAt && (
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 bg-amber-100/70 border border-amber-300/80 rounded px-3 py-2">
                  <Clock size={14} className="shrink-0" />
                  <span>{t('holdUntil', { time: formattedExpiresAt })}</span>
                </div>
              )}

              <div className="space-y-2.5 text-sm text-gray-800 font-medium pt-1">
                <div className="flex items-center justify-between gap-2 border-b border-[#e6d093]/50 pb-2">
                  <span className="text-gray-500 uppercase text-xs tracking-wider">
                    {t('transferMessage')}:
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs sm:text-sm break-all">
                      {booking.id}
                    </span>
                    <CopyButton
                      value={booking.id}
                      copyLabel={copyLabel}
                      copiedLabel={copiedLabel}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-gray-500 uppercase text-xs tracking-wider">
                    {t('amount')}:
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-red-600 text-base">
                      {formattedAmount}
                    </span>
                    <CopyButton
                      value={rawAmount}
                      copyLabel={copyLabel}
                      copiedLabel={copiedLabel}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Hotline & Zalo CTA */}
          <div className="border-t border-gray-200 pt-6 mb-6">
            <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-3">
              {t('needHelp')}
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
              <a
                href={zaloUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#0068FF] text-white text-xs uppercase tracking-widest font-semibold rounded hover:opacity-90 transition-opacity"
              >
                <MessageCircle size={16} />
                <span>{t('chatZalo')}</span>
              </a>
              <a
                href={`tel:${hotline}`}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary-gold text-white text-xs uppercase tracking-widest font-semibold rounded hover:opacity-90 transition-opacity"
              >
                <Phone size={16} />
                <span>
                  {t('callHotline')}: {hotline}
                </span>
              </a>
            </div>
          </div>

          <Link
            href="/"
            className="inline-block px-8 py-4 bg-text-dark text-white uppercase text-xs tracking-widest font-semibold hover:bg-primary-gold transition-colors duration-300"
          >
            {t('backToHome')}
          </Link>
        </div>
      </div>
    </div>
  );
}
