import { prisma } from '@/lib/prisma';
import Image from 'next/image';
import { createBooking } from './actions';
import { BookingProgress } from '@/components/ui/BookingProgress';
import { SubmitBookingButton } from '@/components/checkout/SubmitBookingButton';
import { getLocale, getTranslations } from 'next-intl/server';
import Link from 'next/link';
import {
  buildZaloUrl,
  calculateBookingPrice,
  getPackageLabel,
  normalizeBookingType,
  resolveBookingWindow,
  type BookingWindow,
} from '@/lib/booking';
import { MessageCircle } from 'lucide-react';

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

function getSingleParam(
  value: string | string[] | undefined
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || raw === 'undefined' || raw === 'null') return undefined;
  return raw;
}

export default async function CheckoutPage({ searchParams }: Props) {
  const locale = await getLocale();
  const isEn = locale === 'en';
  const t = await getTranslations('Checkout');
  const params = await searchParams;

  const roomId = getSingleParam(params.roomId);
  const location = getSingleParam(params.location) || 'all';
  const checkInStr = getSingleParam(params.checkIn);
  const checkOutStr = getSingleParam(params.checkOut);
  const bookingType = normalizeBookingType(getSingleParam(params.bookingType));
  const checkInTime = getSingleParam(params.checkInTime) || '';
  const adultsRaw = getSingleParam(params.adults) || '2';
  const childrenRaw = getSingleParam(params.children) || '0';
  const errorParam = getSingleParam(params.error);

  const adultsNum = Math.max(1, parseInt(adultsRaw, 10) || 2);
  const childrenNum = Math.max(0, parseInt(childrenRaw, 10) || 0);
  const totalGuests = adultsNum + childrenNum;

  const searchBackParams = new URLSearchParams({
    location,
    bookingType,
    checkInTime,
    checkIn: checkInStr || '',
    checkOut: checkOutStr || '',
    adults: String(adultsNum),
    children: String(childrenNum),
  });
  const searchBackUrl = `/search?${searchBackParams.toString()}`;

  if (!roomId || !checkInStr) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16 px-4 text-center">
        <div className="max-w-md mx-auto bg-white p-8 shadow-sm border border-gray-100 rounded">
          <h1 className="text-2xl font-heading text-text-dark mb-3">
            {isEn ? 'Missing booking information' : 'Thiếu thông tin đặt phòng'}
          </h1>
          <p className="text-sm text-gray-600 mb-6">
            {isEn
              ? 'Please select a room and valid dates from the search page.'
              : 'Vui lòng chọn phòng và ngày lưu trú hợp lệ từ trang tìm kiếm.'}
          </p>
          <Link
            href={searchBackUrl}
            className="inline-block px-6 py-3 bg-primary-gold text-white uppercase text-xs tracking-widest font-semibold hover:bg-[#b09349] transition-colors"
          >
            {isEn ? 'Back to Search' : 'Quay lại chọn phòng'}
          </Link>
        </div>
      </div>
    );
  }

  let bookingWindow: BookingWindow | null = null;
  let detectedDateError: string | undefined;

  try {
    bookingWindow = resolveBookingWindow({
      checkIn: checkInStr,
      checkOut: checkOutStr || undefined,
      bookingType,
      checkInTime: checkInTime || undefined,
      allowPast: false,
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INVALID_DATE';
    if (code === 'PAST_DATE' || code === 'PAST_TIME') {
      detectedDateError = code === 'PAST_DATE' ? 'past_date' : 'past_time';
      try {
        bookingWindow = resolveBookingWindow({
          checkIn: checkInStr,
          checkOut: checkOutStr || undefined,
          bookingType,
          checkInTime: checkInTime || undefined,
          allowPast: true,
        });
      } catch {
        bookingWindow = null;
      }
    } else {
      detectedDateError = 'invalid_date';
    }
  }

  if (!bookingWindow) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16 px-4 text-center">
        <div className="max-w-md mx-auto bg-white p-8 shadow-sm border border-gray-100 rounded">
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
            className="inline-block px-6 py-3 bg-primary-gold text-white uppercase text-xs tracking-widest font-semibold hover:bg-[#b09349] transition-colors"
          >
            {isEn ? 'Back to Search' : 'Quay lại tìm phòng'}
          </Link>
        </div>
      </div>
    );
  }

  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { property: true },
  });

  if (!room) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16 px-4 text-center">
        <div className="max-w-md mx-auto bg-white p-8 shadow-sm border border-gray-100 rounded">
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
            className="inline-block px-6 py-3 bg-primary-gold text-white uppercase text-xs tracking-widest font-semibold hover:bg-[#b09349] transition-colors"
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
    detectedDateError === 'past_time';

  const price = calculateBookingPrice(room, bookingWindow);
  const packageTypeName = getPackageLabel(bookingWindow.bookingType, locale);
  const roomName = isEn && room.nameEn ? room.nameEn : room.name;
  const propertyName =
    isEn && room.property.nameEn ? room.property.nameEn : room.property.name;
  const currency = isEn ? 'VND' : '₫';
  const formatVnd = (amount: number) =>
    `${amount.toLocaleString(isEn ? 'en-US' : 'vi-VN')} ${currency}`;
  const weekendPct = Math.round((price.weekendMultiplier - 1) * 100);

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
            ? 'Please check your check-in and check-out dates and try again.'
            : 'Vui lòng kiểm tra lại ngày nhận phòng và ngày trả phòng rồi thử lại.',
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
            ? 'Please fill in all required guest details before confirming.'
            : 'Vui lòng điền đầy đủ các thông tin khách hàng bắt buộc trước khi xác nhận.',
        };
      default:
        return null;
    }
  };

  const errorBanner = getErrorContent(activeError);

  const zaloUrl = buildZaloUrl(
    undefined,
    isEn
      ? `Hi 23 Residence, I have a quick question about booking ${roomName} (${propertyName}) - ${packageTypeName} (${bookingWindow.displayCheckIn} to ${bookingWindow.displayCheckOut}).`
      : `Xin chào 23 Residence, tôi muốn hỏi nhanh về đặt phòng ${roomName} (${propertyName}) - gói ${packageTypeName} (${bookingWindow.displayCheckIn} đến ${bookingWindow.displayCheckOut}).`
  );

  return (
    <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16 font-sans">
      <BookingProgress currentStep={2} />
      <div className="container mx-auto px-4 md:px-8">
        <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
          <h1 className="text-2xl md:text-3xl font-heading text-text-dark uppercase tracking-wider text-center lg:text-left">
            {t('title')}
          </h1>
          <Link
            href={searchBackUrl}
            className="px-6 py-2 border border-primary-gold text-primary-gold hover:bg-primary-gold hover:text-white transition-colors duration-300 text-sm uppercase tracking-widest font-semibold rounded"
          >
            {t('goBack')}
          </Link>
        </div>

        <div className="flex flex-col lg:flex-row gap-8 lg:gap-12 items-start">
          {/* Form Checkout */}
          <div className="w-full lg:w-2/3">
            {errorBanner && (
              <div className="mb-6 p-4 bg-red-50 border-l-4 border-red-500 text-red-700 text-sm rounded-r">
                <p className="font-bold mb-1">{errorBanner.title}</p>
                <p>{errorBanner.desc}</p>
                <Link
                  href={searchBackUrl}
                  className="inline-block mt-2 text-xs font-semibold uppercase tracking-wider underline hover:text-red-900"
                >
                  {isEn ? '← Change room or schedule' : '← Chọn lại phòng hoặc lịch'}
                </Link>
              </div>
            )}

            <div className="bg-white p-6 md:p-8 shadow-sm border border-gray-100">
              <h2 className="text-lg font-heading text-text-dark mb-6 border-b border-gray-100 pb-4">
                {t('guestInfo')}
              </h2>

              <form action={createBooking} className="space-y-6">
                <input type="hidden" name="roomId" value={roomId} />
                <input type="hidden" name="location" value={location} />
                <input
                  type="hidden"
                  name="bookingType"
                  value={bookingWindow.bookingType}
                />
                <input
                  type="hidden"
                  name="checkInTime"
                  value={
                    bookingWindow.bookingType === '2_HOURS' ||
                    bookingWindow.bookingType === '4_HOURS'
                      ? bookingWindow.checkInTimeStr
                      : ''
                  }
                />
                <input
                  type="hidden"
                  name="checkIn"
                  value={bookingWindow.checkInDateStr}
                />
                <input
                  type="hidden"
                  name="checkOut"
                  value={
                    bookingWindow.bookingType === 'DAILY'
                      ? bookingWindow.checkOutDateStr
                      : ''
                  }
                />
                <input type="hidden" name="adults" value={String(adultsNum)} />
                <input
                  type="hidden"
                  name="children"
                  value={String(childrenNum)}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('firstName')}
                    </label>
                    <input
                      type="text"
                      name="customerFirstName"
                      required
                      className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('lastName')}
                    </label>
                    <input
                      type="text"
                      name="customerLastName"
                      required
                      className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t('email')}
                  </label>
                  <input
                    type="email"
                    name="customerEmail"
                    required
                    className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t('phone')}
                  </label>
                  <input
                    type="tel"
                    name="customerPhone"
                    required
                    className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t('country')}
                  </label>
                  <select
                    name="customerCountry"
                    required
                    className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors bg-white"
                    defaultValue=""
                  >
                    <option value="" disabled>
                      {t('countryPlaceholder')}
                    </option>
                    <option value="Vietnam">{t('countryVN')}</option>
                    <option value="Japan">{t('countryJP')}</option>
                    <option value="South Korea">{t('countryKR')}</option>
                    <option value="China">{t('countryCN')}</option>
                    <option value="United States">{t('countryUS')}</option>
                    <option value="Other">{t('countryOther')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t('specialReq')}
                  </label>
                  <textarea
                    name="specialReq"
                    rows={4}
                    className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
                    placeholder={t('specialReqPlaceholder')}
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <input
                    type="checkbox"
                    id="marketingOptIn"
                    name="marketingOptIn"
                    className="w-5 h-5 border-gray-300 rounded text-primary-gold focus:ring-primary-gold"
                  />
                  <label
                    htmlFor="marketingOptIn"
                    className="text-sm text-gray-700"
                  >
                    {t('marketingOptIn')}
                  </label>
                </div>

                <div className="pt-6">
                  {isBlockedOnLoad ? (
                    <Link
                      href={searchBackUrl}
                      className="block w-full text-center px-8 py-4 bg-primary-gold text-white uppercase text-sm tracking-widest font-semibold hover:bg-[#b09349] transition-colors duration-300"
                    >
                      {isEn
                        ? 'Return to Search to Update'
                        : 'Quay lại để điều chỉnh đặt phòng'}
                    </Link>
                  ) : (
                    <SubmitBookingButton
                      label={t('confirmBooking')}
                      pendingLabel={isEn ? 'Processing...' : 'Đang xử lý...'}
                    />
                  )}
                </div>
              </form>
            </div>
          </div>

          {/* Booking Summary */}
          <div className="w-full lg:w-1/3 bg-white p-6 shadow-sm border border-gray-100">
            <h2 className="text-lg font-heading text-text-dark mb-6 border-b border-gray-100 pb-4">
              {t('orderSummary')}
            </h2>

            <div className="relative w-full h-40 mb-6">
              <Image
                src={room.images[0] || '/images/hero-1.jpg'}
                alt={roomName}
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover"
              />
            </div>

            <div className="space-y-3.5 text-sm text-gray-600">
              <div>
                <span className="block text-xs uppercase tracking-wider font-semibold text-gray-400 mb-1">
                  {t('property')}
                </span>
                <span className="font-semibold text-text-dark">
                  {propertyName}
                </span>
              </div>

              <div>
                <span className="block text-xs uppercase tracking-wider font-semibold text-gray-400 mb-1">
                  {t('room')}
                </span>
                <span className="font-semibold text-text-dark">{roomName}</span>
              </div>

              <div className="flex justify-between gap-2">
                <span className="font-semibold">{t('package')}</span>
                <span className="text-primary-gold font-medium text-right">
                  {packageTypeName}
                </span>
              </div>

              <div className="flex justify-between gap-2">
                <span className="font-semibold">
                  {isEn ? 'Guests:' : 'Số khách:'}
                </span>
                <span className="text-right">
                  {adultsNum} {isEn ? 'Adults' : 'Người lớn'}
                  {childrenNum > 0
                    ? `, ${childrenNum} ${isEn ? 'Children' : 'Trẻ em'}`
                    : ''}
                </span>
              </div>

              <div className="flex justify-between border-t border-gray-100 pt-3.5">
                <span className="font-semibold">{t('checkIn')}</span>
                <span>{bookingWindow.displayCheckIn}</span>
              </div>

              <div className="flex justify-between">
                <span className="font-semibold">{t('checkOut')}</span>
                <span>{bookingWindow.displayCheckOut}</span>
              </div>

              {/* Price Breakdown */}
              <div className="border-t border-gray-100 pt-3.5 space-y-2.5">
                <div className="flex justify-between">
                  <span className="font-semibold">
                    {bookingWindow.isPackage
                      ? t('packagePrice')
                      : t('pricePerNight')}
                  </span>
                  <span>{formatVnd(price.baseUnitPrice)}</span>
                </div>

                {!bookingWindow.isPackage && (
                  <div className="flex justify-between">
                    <span className="font-semibold">{t('totalNights')}</span>
                    <span>
                      {bookingWindow.nights}{' '}
                      {isEn
                        ? bookingWindow.nights > 1
                          ? 'nights'
                          : 'night'
                        : 'đêm'}
                    </span>
                  </div>
                )}

                <div className="flex justify-between">
                  <span className="font-semibold">
                    {isEn ? 'Subtotal:' : 'Tạm tính:'}
                  </span>
                  <span>{formatVnd(price.subtotal)}</span>
                </div>

                {price.weekendSurcharge > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span className="font-semibold">
                      {isEn
                        ? `Weekend surcharge (+${weekendPct}%):`
                        : `Phụ thu cuối tuần (+${weekendPct}%):`}
                    </span>
                    <span className="font-medium">
                      +{formatVnd(price.weekendSurcharge)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex justify-between border-t border-gray-100 pt-4 text-base">
                <span className="font-bold text-text-dark">
                  {t('totalAmount')}
                </span>
                <span className="font-bold text-primary-gold">
                  {formatVnd(price.totalPrice)}
                </span>
              </div>

              <div className="border-t border-gray-100 pt-4">
                <a
                  href={zaloUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#0068FF] text-[#0068FF] hover:bg-[#0068FF] hover:text-white text-xs font-semibold uppercase tracking-wider rounded-sm transition-colors"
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
    </div>
  );
}
