import React from 'react';
import { prisma } from '@/lib/prisma';
import Image from 'next/image';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { BookingProgress } from '@/components/ui/BookingProgress';
import { BookingBar } from '@/components/sections/BookingBar';
import {
  addDaysToDateStr,
  buildActiveBookingOverlapWhere,
  buildZaloUrl,
  calculateBookingPrice,
  getPackageLabel,
  getVietnamTodayStr,
  normalizeBookingType,
  resolveBookingWindow,
  type BookingWindow,
} from '@/lib/booking';
import { Bed, Maximize, MessageCircle, Users } from 'lucide-react';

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

function formatRoomType(roomType: string, isEn: boolean): string {
  switch (roomType.toUpperCase()) {
    case 'STANDARD':
      return isEn ? 'Standard' : 'Tiêu chuẩn';
    case 'DELUXE':
      return 'Deluxe';
    case 'SUITE':
      return 'Suite';
    case 'STUDIO':
      return 'Studio';
    default:
      return roomType;
  }
}

function extractAmenities(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const items: string[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string' && entry.trim()) {
      items.push(entry.trim());
    } else if (
      entry &&
      typeof entry === 'object' &&
      'name' in entry &&
      typeof (entry as { name?: unknown }).name === 'string'
    ) {
      const name = (entry as { name: string }).name.trim();
      if (name) items.push(name);
    }
    if (items.length >= 3) break;
  }
  return items;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function resolveSearchWindow(params: {
  checkInRaw?: string;
  checkOutRaw?: string;
  bookingTypeRaw: string;
  checkInTimeRaw?: string;
  now: Date;
  isEn: boolean;
}): { bookingWindow: BookingWindow; dateAdjustmentNotice: string | null } {
  const { checkInRaw, checkOutRaw, bookingTypeRaw, checkInTimeRaw, now, isEn } =
    params;
  const todayStr = getVietnamTodayStr(now);
  const tomorrowStr = addDaysToDateStr(todayStr, 1);

  try {
    return {
      bookingWindow: resolveBookingWindow({
        checkIn: checkInRaw || todayStr,
        checkOut: checkOutRaw || undefined,
        bookingType: bookingTypeRaw,
        checkInTime: checkInTimeRaw,
        now,
        allowPast: false,
      }),
      dateAdjustmentNotice: null,
    };
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INVALID_DATE';
    if (code === 'PAST_DATE') {
      const safeOut =
        checkOutRaw && DATE_RE.test(checkOutRaw) && checkOutRaw > todayStr
          ? checkOutRaw
          : tomorrowStr;
      return {
        dateAdjustmentNotice: isEn
          ? 'The selected check-in date is in the past and has been adjusted to today (Vietnam time).'
          : 'Ngày nhận phòng bạn chọn đã qua, hệ thống đã tự động điều chỉnh về hôm nay (giờ Việt Nam).',
        bookingWindow: resolveBookingWindow({
          checkIn: todayStr,
          checkOut: safeOut,
          bookingType: bookingTypeRaw,
          checkInTime: checkInTimeRaw,
          now,
          allowPast: true,
        }),
      };
    }
    if (code === 'PAST_TIME') {
      return {
        dateAdjustmentNotice: isEn
          ? 'The selected check-in hour has already passed today. Please pick a later time or tomorrow above before booking.'
          : 'Khung giờ nhận phòng bạn chọn hôm nay đã qua. Vui lòng chọn giờ muộn hơn hoặc ngày mai ở thanh tìm kiếm phía trên trước khi đặt phòng.',
        bookingWindow: resolveBookingWindow({
          checkIn: checkInRaw || todayStr,
          checkOut: checkOutRaw || undefined,
          bookingType: bookingTypeRaw,
          checkInTime: checkInTimeRaw,
          now,
          allowPast: true,
        }),
      };
    }
    if (code === 'INVALID_DATE_RANGE') {
      const safeIn =
        checkInRaw && DATE_RE.test(checkInRaw) && checkInRaw >= todayStr
          ? checkInRaw
          : todayStr;
      return {
        dateAdjustmentNotice: isEn
          ? 'Check-out date must be after check-in date. Adjusted to 1 night.'
          : 'Ngày trả phòng phải sau ngày nhận phòng. Hệ thống đã điều chỉnh thành 1 đêm.',
        bookingWindow: resolveBookingWindow({
          checkIn: safeIn,
          checkOut: addDaysToDateStr(safeIn, 1),
          bookingType: bookingTypeRaw,
          checkInTime: checkInTimeRaw,
          now,
          allowPast: true,
        }),
      };
    }
    return {
      dateAdjustmentNotice: isEn
        ? 'Invalid date parameters were reset to default dates.'
        : 'Thông tin ngày chưa hợp lệ, hệ thống đã đặt lại ngày mặc định.',
      bookingWindow: resolveBookingWindow({
        checkIn: todayStr,
        checkOut: tomorrowStr,
        bookingType: bookingTypeRaw,
        checkInTime: checkInTimeRaw,
        now,
        allowPast: true,
      }),
    };
  }
}

export default async function SearchPage({ searchParams }: Props) {
  const locale = await getLocale();
  const isEn = locale === 'en';
  const t = await getTranslations('Search');
  const params = await searchParams;

  const locationId = getSingleParam(params.location) || 'all';
  const checkInRaw = getSingleParam(params.checkIn);
  const checkOutRaw = getSingleParam(params.checkOut);
  const checkInTimeRaw = getSingleParam(params.checkInTime);
  const bookingTypeRaw = normalizeBookingType(
    getSingleParam(params.bookingType)
  );
  const adultsRaw = getSingleParam(params.adults) || '2';
  const childrenRaw = getSingleParam(params.children) || '0';
  const selectedRoomType = getSingleParam(params.roomType) || 'all';
  const sortParam =
    getSingleParam(params.sort) === 'price_desc' ? 'price_desc' : 'price_asc';

  const adultsNum = Math.max(1, parseInt(adultsRaw, 10) || 2);
  const childrenNum = Math.max(0, parseInt(childrenRaw, 10) || 0);
  const totalGuests = adultsNum + childrenNum;

  const now = new Date();
  const { bookingWindow, dateAdjustmentNotice } = resolveSearchWindow({
    checkInRaw,
    checkOutRaw,
    bookingTypeRaw,
    checkInTimeRaw,
    now,
    isEn,
  });

  const [properties, candidateRooms] = await Promise.all([
    prisma.property.findMany({
      where: { status: 'ACTIVE' },
      select: { slug: true, name: true, nameEn: true },
      orderBy: { name: 'asc' },
    }),
    prisma.room.findMany({
      where: {
        status: { not: 'MAINTENANCE' },
        capacity: { gte: totalGuests },
        property: {
          status: 'ACTIVE',
          ...(locationId && locationId !== 'all' ? { slug: locationId } : {}),
        },
      },
      include: {
        property: true,
        bookings: {
          where: buildActiveBookingOverlapWhere(
            bookingWindow.checkIn,
            bookingWindow.checkOut,
            now
          ),
          select: { id: true },
          take: 1,
        },
      },
    }),
  ]);

  // Distinct room types available in candidate set (for filter pills)
  const roomTypeOrder = ['STANDARD', 'DELUXE', 'SUITE', 'STUDIO'];
  const distinctRoomTypes = Array.from(
    new Set(candidateRooms.map((r) => r.roomType))
  ).sort((a, b) => {
    const ia = roomTypeOrder.indexOf(a.toUpperCase());
    const ib = roomTypeOrder.indexOf(b.toUpperCase());
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  const filteredRooms =
    selectedRoomType !== 'all'
      ? candidateRooms.filter(
          (r) => r.roomType.toUpperCase() === selectedRoomType.toUpperCase()
        )
      : candidateRooms;

  const enrichedRooms = filteredRooms
    .map((room) => ({
      room,
      price: calculateBookingPrice(room, bookingWindow),
      isBooked: room.bookings.length > 0,
      amenities: extractAmenities(room.amenities),
    }))
    .sort((a, b) =>
      sortParam === 'price_desc'
        ? b.price.totalPrice - a.price.totalPrice
        : a.price.totalPrice - b.price.totalPrice
    );

  const availableRooms = enrichedRooms.filter((item) => !item.isBooked);
  const unavailableRooms = enrichedRooms.filter((item) => item.isBooked);

  const packageLabel = getPackageLabel(bookingWindow.bookingType, locale);

  const buildFilterUrl = (overrides: { roomType?: string; sort?: string }) => {
    const sp = new URLSearchParams({
      location: locationId,
      bookingType: bookingWindow.bookingType,
      checkInTime:
        bookingWindow.bookingType === '2_HOURS' ||
        bookingWindow.bookingType === '4_HOURS'
          ? bookingWindow.checkInTimeStr
          : '',
      checkIn: bookingWindow.checkInDateStr,
      checkOut:
        bookingWindow.bookingType === 'DAILY'
          ? bookingWindow.checkOutDateStr
          : '',
      adults: String(adultsNum),
      children: String(childrenNum),
      roomType: overrides.roomType ?? selectedRoomType,
      sort: overrides.sort ?? sortParam,
    });
    return `/search?${sp.toString()}`;
  };

  const buildCheckoutUrl = (roomId: string) => {
    const sp = new URLSearchParams({
      roomId,
      location: locationId,
      bookingType: bookingWindow.bookingType,
      checkInTime:
        bookingWindow.bookingType === '2_HOURS' ||
        bookingWindow.bookingType === '4_HOURS'
          ? bookingWindow.checkInTimeStr
          : '',
      checkIn: bookingWindow.checkInDateStr,
      checkOut:
        bookingWindow.bookingType === 'DAILY'
          ? bookingWindow.checkOutDateStr
          : '',
      adults: String(adultsNum),
      children: String(childrenNum),
    });
    return `/checkout?${sp.toString()}`;
  };

  const currency = isEn ? 'VND' : '₫';
  const formatVnd = (amount: number) =>
    `${amount.toLocaleString(isEn ? 'en-US' : 'vi-VN')} ${currency}`;

  return (
    <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16">
      <BookingProgress currentStep={1} />

      <div className="mb-10">
        <BookingBar
          properties={properties}
          initialValues={{
            location: locationId,
            bookingType: bookingWindow.bookingType,
            checkIn: bookingWindow.checkInDateStr,
            checkOut:
              bookingWindow.bookingType === 'DAILY'
                ? bookingWindow.checkOutDateStr
                : addDaysToDateStr(bookingWindow.checkInDateStr, 1),
            checkInTime: bookingWindow.checkInTimeStr,
            adults: String(adultsNum),
            children: String(childrenNum),
          }}
        />
      </div>

      <div className="container mx-auto px-4 md:px-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-4">
          <h1 className="text-2xl md:text-4xl font-heading text-text-dark uppercase tracking-wider">
            {t('title')}
          </h1>
          <Link
            href="/"
            className="px-6 py-2 border border-primary-gold text-primary-gold hover:bg-primary-gold hover:text-white transition-colors duration-300 text-sm uppercase tracking-widest font-semibold rounded"
          >
            {t('backToHome')}
          </Link>
        </div>

        {dateAdjustmentNotice && (
          <div className="mb-6 p-4 bg-amber-50 border-l-4 border-amber-500 text-amber-900 text-sm rounded-r">
            {dateAdjustmentNotice}
          </div>
        )}

        {/* Active Search Window Summary */}
        <div className="mb-6 text-sm text-gray-600 flex flex-wrap gap-x-6 gap-y-2 items-center bg-white p-4 rounded shadow-sm border border-gray-100">
          <div>
            <span className="font-semibold text-primary-gold">
              {isEn ? 'Package:' : 'Gói:'}
            </span>{' '}
            {packageLabel}
          </div>
          <div>
            <span className="font-semibold text-primary-gold">
              {t('checkIn')}
            </span>{' '}
            {bookingWindow.displayCheckIn}
          </div>
          <div>
            <span className="font-semibold text-primary-gold">
              {t('checkOut')}
            </span>{' '}
            {bookingWindow.displayCheckOut}
          </div>
          {bookingWindow.bookingType === 'DAILY' && (
            <div>
              <span className="font-semibold text-primary-gold">
                {isEn ? 'Duration:' : 'Thời lượng:'}
              </span>{' '}
              {bookingWindow.nights}{' '}
              {isEn
                ? bookingWindow.nights > 1
                  ? 'nights'
                  : 'night'
                : 'đêm'}
            </div>
          )}
          <div>
            <span className="font-semibold text-primary-gold">
              {t('guests')}
            </span>{' '}
            {adultsNum} {t('adults')}, {childrenNum} {t('children')}
          </div>
        </div>

        {/* Compact Room Type Filter & Price Sort Controls */}
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white px-4 py-3 rounded shadow-sm border border-gray-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 mr-1">
              {isEn ? 'Room type:' : 'Loại phòng:'}
            </span>
            <Link
              href={buildFilterUrl({ roomType: 'all' })}
              className={`px-3 py-1 text-xs font-semibold rounded-full border transition-colors ${
                selectedRoomType === 'all'
                  ? 'bg-primary-gold text-white border-primary-gold'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-primary-gold'
              }`}
            >
              {isEn ? 'All' : 'Tất cả'}
            </Link>
            {distinctRoomTypes.map((rt) => {
              const active =
                selectedRoomType.toUpperCase() === rt.toUpperCase();
              return (
                <Link
                  key={rt}
                  href={buildFilterUrl({ roomType: rt })}
                  className={`px-3 py-1 text-xs font-semibold rounded-full border transition-colors ${
                    active
                      ? 'bg-primary-gold text-white border-primary-gold'
                      : 'bg-white text-gray-700 border-gray-200 hover:border-primary-gold'
                  }`}
                >
                  {formatRoomType(rt, isEn)}
                </Link>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              {isEn ? 'Sort:' : 'Sắp xếp:'}
            </span>
            <Link
              href={buildFilterUrl({ sort: 'price_asc' })}
              className={`px-3 py-1 text-xs font-semibold rounded border transition-colors ${
                sortParam === 'price_asc'
                  ? 'bg-text-dark text-white border-text-dark'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-primary-gold'
              }`}
            >
              {isEn ? 'Price ↑' : 'Giá thấp → cao'}
            </Link>
            <Link
              href={buildFilterUrl({ sort: 'price_desc' })}
              className={`px-3 py-1 text-xs font-semibold rounded border transition-colors ${
                sortParam === 'price_desc'
                  ? 'bg-text-dark text-white border-text-dark'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-primary-gold'
              }`}
            >
              {isEn ? 'Price ↓' : 'Giá cao → thấp'}
            </Link>
          </div>
        </div>

        {/* Results */}
        {enrichedRooms.length === 0 ? (
          <div className="text-center py-20 bg-white shadow-sm border border-gray-100 rounded">
            <h2 className="text-xl font-heading text-text-dark mb-2">
              {t('oops')}
            </h2>
            <p className="text-gray-500">{t('noRoomsDesc')}</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {selectedRoomType !== 'all' && (
                <Link
                  href={buildFilterUrl({ roomType: 'all' })}
                  className="px-6 py-3 border border-primary-gold text-primary-gold uppercase text-xs tracking-widest font-semibold hover:bg-primary-gold hover:text-white transition-colors"
                >
                  {isEn ? 'Clear Room Type Filter' : 'Xem tất cả loại phòng'}
                </Link>
              )}
              <Link
                href="/"
                className="px-6 py-3 bg-primary-gold text-white uppercase text-xs tracking-widest font-semibold hover:bg-[#b09349] transition-colors"
              >
                {t('searchAgain')}
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-12">
            {/* Available Rooms Section */}
            <section>
              {availableRooms.length === 0 ? (
                <div className="text-center py-10 px-6 bg-white shadow-sm border border-amber-200 rounded">
                  <h2 className="text-lg font-heading text-text-dark mb-2">
                    {isEn
                      ? 'All matching rooms are booked for this slot'
                      : 'Tất cả phòng phù hợp đã kín trong khung giờ này'}
                  </h2>
                  <p className="text-sm text-gray-600 mb-4">
                    {isEn
                      ? 'Try adjusting your dates, time slot, or branch in the search bar above, or chat with us on Zalo for immediate assistance.'
                      : 'Vui lòng thử đổi ngày, khung giờ hoặc cơ sở ở thanh tìm kiếm phía trên, hoặc nhắn Zalo để nhân viên hỗ trợ tìm phòng trống nhanh nhất.'}
                  </p>
                  <a
                    href={buildZaloUrl(
                      undefined,
                      isEn
                        ? `Hi 23 Residence, I need help finding an available room for ${packageLabel} (${bookingWindow.displayCheckIn} - ${bookingWindow.displayCheckOut}) for ${totalGuests} guest(s).`
                        : `Xin chào 23 Residence, mình cần tư vấn phòng trống cho gói ${packageLabel} (${bookingWindow.displayCheckIn} - ${bookingWindow.displayCheckOut}), ${totalGuests} khách.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0068FF] hover:bg-[#0055d4] text-white text-xs font-semibold uppercase tracking-wider rounded transition-colors"
                  >
                    <MessageCircle size={15} />
                    <span>
                      {isEn ? 'Ask via Zalo' : 'Nhắn Zalo tư vấn ngay'}
                    </span>
                  </a>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {availableRooms.map(({ room, price, amenities }) => {
                    const roomName =
                      isEn && room.nameEn ? room.nameEn : room.name;
                    const propertyName =
                      isEn && room.property.nameEn
                        ? room.property.nameEn
                        : room.property.name;
                    const roomDesc =
                      isEn && room.descriptionEn
                        ? room.descriptionEn
                        : room.description;
                    const bedType =
                      isEn && room.bedTypeEn ? room.bedTypeEn : room.bedType;
                    const weekendPct = Math.round(
                      (price.weekendMultiplier - 1) * 100
                    );
                    const zaloUrl = buildZaloUrl(
                      undefined,
                      isEn
                        ? `Hi 23 Residence, I'd like to ask about ${roomName} (${propertyName}) - ${packageLabel} (${bookingWindow.displayCheckIn} to ${bookingWindow.displayCheckOut}).`
                        : `Xin chào 23 Residence, tôi muốn hỏi về phòng ${roomName} (${propertyName}) - gói ${packageLabel} (${bookingWindow.displayCheckIn} đến ${bookingWindow.displayCheckOut}).`
                    );

                    return (
                      <div
                        key={room.id}
                        className="bg-white group overflow-hidden shadow-md hover:shadow-xl transition-all duration-300 flex flex-col rounded-sm border border-gray-100"
                      >
                        <div className="relative h-64 overflow-hidden">
                          <Image
                            src={room.images[0] || '/images/hero-1.jpg'}
                            alt={roomName}
                            fill
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                            className="object-cover group-hover:scale-105 transition-transform duration-700 ease-in-out"
                          />
                          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                            <span className="bg-black/65 backdrop-blur-sm text-white text-[11px] font-semibold px-2.5 py-1 uppercase tracking-wider rounded-sm">
                              {formatRoomType(room.roomType, isEn)}
                            </span>
                            {price.weekendSurcharge > 0 && (
                              <span className="bg-amber-600 text-white text-[11px] font-semibold px-2.5 py-1 rounded-sm shadow">
                                +{weekendPct}%{' '}
                                {isEn ? 'Weekend' : 'Cuối tuần'}
                              </span>
                            )}
                          </div>
                          <div className="absolute top-3 right-3 bg-primary-gold text-white text-xs font-bold px-3 py-1 uppercase tracking-wider shadow-lg rounded-sm">
                            {propertyName}
                          </div>
                        </div>

                        <div className="p-6 flex-1 flex flex-col">
                          <h3 className="text-xl font-heading text-text-dark mb-2">
                            {roomName}
                          </h3>
                          <p className="text-sm text-gray-600 line-clamp-2 mb-4 leading-relaxed">
                            {roomDesc}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-gray-600 mb-3 font-medium">
                            <span className="inline-flex items-center gap-1">
                              <Users size={13} className="text-primary-gold" />
                              {t('max')} {room.capacity} {t('guestsMax')}
                            </span>
                            {room.area && (
                              <span className="inline-flex items-center gap-1">
                                <Maximize
                                  size={13}
                                  className="text-primary-gold"
                                />
                                {room.area}
                              </span>
                            )}
                            {bedType && (
                              <span className="inline-flex items-center gap-1">
                                <Bed size={13} className="text-primary-gold" />
                                {bedType}
                              </span>
                            )}
                          </div>

                          {amenities.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mb-5">
                              {amenities.map((item, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 bg-[#FDFBF7] border border-gray-200 text-gray-600 text-[11px] rounded-sm"
                                >
                                  {item}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="mt-auto border-t border-gray-100 pt-4">
                            <div className="flex items-end justify-between gap-2 mb-3">
                              <div>
                                <span className="text-xs text-gray-500 block uppercase tracking-wider mb-0.5">
                                  {bookingWindow.bookingType === 'DAILY'
                                    ? bookingWindow.nights > 1
                                      ? isEn
                                        ? `Total (${bookingWindow.nights} nights)`
                                        : `Tổng (${bookingWindow.nights} đêm)`
                                      : t('pricePerNight')
                                    : t('packagePrice')}
                                </span>
                                <span className="text-lg md:text-xl font-bold text-primary-gold">
                                  {formatVnd(price.totalPrice)}
                                </span>
                                {bookingWindow.bookingType === 'DAILY' &&
                                  bookingWindow.nights > 1 && (
                                    <span className="block text-[11px] text-gray-500">
                                      {formatVnd(price.baseUnitPrice)} /{' '}
                                      {isEn ? 'night' : 'đêm'}
                                    </span>
                                  )}
                              </div>

                              <Link
                                href={buildCheckoutUrl(room.id)}
                                className="px-5 py-2.5 bg-text-dark text-white text-xs font-semibold uppercase tracking-widest hover:bg-primary-gold transition-colors duration-300 whitespace-nowrap"
                              >
                                {t('bookNow')}
                              </Link>
                            </div>

                            <a
                              href={zaloUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0068FF] hover:underline"
                            >
                              <MessageCircle size={13} />
                              <span>
                                {isEn
                                  ? 'Quick inquiry via Zalo'
                                  : 'Hỏi nhanh qua Zalo'}
                              </span>
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Unavailable / Booked Rooms Section */}
            {unavailableRooms.length > 0 && (
              <section className="pt-6 border-t border-gray-200">
                <div className="mb-6">
                  <h2 className="text-lg md:text-xl font-heading text-gray-600 uppercase tracking-wider">
                    {isEn
                      ? `Booked for this slot (${unavailableRooms.length})`
                      : `Đã kín khung giờ này (${unavailableRooms.length})`}
                  </h2>
                  <p className="text-xs md:text-sm text-gray-500 mt-1">
                    {isEn
                      ? 'These rooms are unavailable for your selected time. Change dates above or message Zalo to check nearby slots.'
                      : 'Các phòng dưới đây đã có khách trong khung giờ bạn chọn. Bạn có thể đổi giờ ở trên hoặc nhắn Zalo để hỏi khung giờ lân cận.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {unavailableRooms.map(({ room, price, amenities }) => {
                    const roomName =
                      isEn && room.nameEn ? room.nameEn : room.name;
                    const propertyName =
                      isEn && room.property.nameEn
                        ? room.property.nameEn
                        : room.property.name;
                    const roomDesc =
                      isEn && room.descriptionEn
                        ? room.descriptionEn
                        : room.description;
                    const bedType =
                      isEn && room.bedTypeEn ? room.bedTypeEn : room.bedType;
                    const altZaloUrl = buildZaloUrl(
                      undefined,
                      isEn
                        ? `Hi 23 Residence, ${roomName} (${propertyName}) is booked for ${bookingWindow.displayCheckIn} - ${bookingWindow.displayCheckOut}. Do you have an alternative time slot available?`
                        : `Xin chào 23 Residence, phòng ${roomName} (${propertyName}) đã kín khung giờ ${bookingWindow.displayCheckIn} - ${bookingWindow.displayCheckOut}. Cho mình hỏi còn khung giờ khác không?`
                    );

                    return (
                      <div
                        key={room.id}
                        className="bg-gray-50 overflow-hidden shadow-sm border border-gray-200 flex flex-col rounded-sm opacity-80"
                      >
                        <div className="relative h-56 overflow-hidden">
                          <Image
                            src={room.images[0] || '/images/hero-1.jpg'}
                            alt={roomName}
                            fill
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                            className="object-cover grayscale-[45%]"
                          />
                          <div className="absolute inset-0 bg-black/25" />
                          <div className="absolute top-3 left-3 bg-red-700/90 text-white text-[11px] font-semibold px-2.5 py-1 rounded-sm shadow">
                            {isEn
                              ? 'Booked for this slot'
                              : 'Đã kín khung giờ này'}
                          </div>
                          <div className="absolute top-3 right-3 bg-gray-800/85 text-white text-xs font-semibold px-3 py-1 uppercase tracking-wider rounded-sm">
                            {propertyName}
                          </div>
                        </div>

                        <div className="p-6 flex-1 flex flex-col">
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <h3 className="text-lg font-heading text-gray-700">
                              {roomName}
                            </h3>
                            <span className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">
                              {formatRoomType(room.roomType, isEn)}
                            </span>
                          </div>
                          <p className="text-sm text-gray-500 line-clamp-2 mb-4 leading-relaxed">
                            {roomDesc}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 mb-3">
                            <span className="inline-flex items-center gap-1">
                              <Users size={13} />
                              {t('max')} {room.capacity} {t('guestsMax')}
                            </span>
                            {room.area && (
                              <span className="inline-flex items-center gap-1">
                                <Maximize size={13} />
                                {room.area}
                              </span>
                            )}
                            {bedType && (
                              <span className="inline-flex items-center gap-1">
                                <Bed size={13} />
                                {bedType}
                              </span>
                            )}
                          </div>

                          {amenities.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mb-5">
                              {amenities.map((item, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 bg-white border border-gray-200 text-gray-500 text-[11px] rounded-sm"
                                >
                                  {item}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="mt-auto border-t border-gray-200 pt-4">
                            <div className="flex items-center justify-between gap-2 mb-3">
                              <span className="text-base font-bold text-gray-500">
                                {formatVnd(price.totalPrice)}
                              </span>
                              <button
                                type="button"
                                disabled
                                className="px-4 py-2 bg-gray-300 text-gray-600 text-xs font-semibold uppercase tracking-widest cursor-not-allowed"
                              >
                                {isEn ? 'Unavailable' : 'Đã kín phòng'}
                              </button>
                            </div>

                            <a
                              href={altZaloUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0068FF] hover:underline"
                            >
                              <MessageCircle size={13} />
                              <span>
                                {isEn
                                  ? 'Ask for alternative time via Zalo'
                                  : 'Hỏi khung giờ khác qua Zalo'}
                              </span>
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
