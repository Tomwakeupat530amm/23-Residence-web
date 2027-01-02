"use client";

import React, { useState } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { addDaysToDateStr, getVietnamTodayStr } from '@/lib/booking';
import type { BookingMode } from '@/components/booking/BookingModeBar';

export interface BookingBarProperty {
  slug: string;
  name: string;
  nameEn?: string | null;
}

export interface BookingBarInitialValues {
  location?: string;
  bookingType?: string;
  mode?: BookingMode;
  date?: string;
  checkIn?: string;
  checkOut?: string;
  checkInTime?: string;
  guests?: string;
  adults?: string;
  children?: string;
}

export interface BookingBarProps {
  properties?: BookingBarProperty[];
  initialValues?: BookingBarInitialValues;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const GUEST_OPTIONS = ['1', '2', '3', '4', '5', '6'] as const;

const VI_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;
const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const MODE_OPTIONS: ReadonlyArray<{
  id: BookingMode;
  labelVi: string;
  labelEn: string;
}> = [
  { id: 'hourly', labelVi: 'Theo giờ', labelEn: 'Hourly' },
  { id: 'overnight', labelVi: 'Qua đêm', labelEn: 'Overnight' },
  { id: 'daily', labelVi: 'Nhiều ngày', labelEn: 'Multi-day' },
] as const;

function formatDisplayDate(dateStr: string, isEn: boolean, compact = false): string {
  if (!DATE_RE.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  if (
    utc.getUTCFullYear() !== y ||
    utc.getUTCMonth() !== m - 1 ||
    utc.getUTCDate() !== d
  ) {
    return dateStr;
  }
  const weekday = isEn ? EN_WEEKDAYS[utc.getUTCDay()] : VI_WEEKDAYS[utc.getUTCDay()];
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  if (compact) {
    return `${weekday}, ${dd}/${mm}`;
  }
  return `${weekday}, ${dd}/${mm}/${y}`;
}

function diffNights(startStr: string, endStr: string): number {
  if (!DATE_RE.test(startStr) || !DATE_RE.test(endStr)) return 1;
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const ms = Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd);
  return Math.max(1, Math.round(ms / 86_400_000));
}

function resolveInitialCheckIn(raw: string | undefined, today: string): string {
  if (raw && DATE_RE.test(raw) && raw >= today) {
    return raw;
  }
  return today;
}

function resolveInitialCheckOut(
  raw: string | undefined,
  checkIn: string
): string {
  if (raw && DATE_RE.test(raw) && raw > checkIn) {
    return raw;
  }
  return addDaysToDateStr(checkIn, 1);
}

function resolveInitialMode(
  mode?: BookingMode,
  bookingType?: string
): BookingMode {
  if (mode === 'hourly' || mode === 'overnight' || mode === 'daily') {
    return mode;
  }
  if (bookingType === 'OVERNIGHT') return 'overnight';
  if (bookingType === 'DAILY') return 'daily';
  return 'hourly';
}

function resolveInitialGuests(
  guests?: string,
  adults?: string,
  children?: string
): string {
  if (guests !== undefined && guests !== '') {
    const parsed = parseInt(guests, 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      return String(Math.min(6, parsed));
    }
  }
  if (
    (adults !== undefined && adults !== '') ||
    (children !== undefined && children !== '')
  ) {
    const a = Math.max(0, parseInt(adults || '0', 10) || 0);
    const c = Math.max(0, parseInt(children || '0', 10) || 0);
    const total = a + c;
    if (total >= 1) {
      return String(Math.min(6, total));
    }
  }
  return '2';
}

export function BookingBar({ properties, initialValues }: BookingBarProps) {
  const today = getVietnamTodayStr();
  const initialDateRaw = initialValues?.checkIn || initialValues?.date;
  const initialCheckIn = resolveInitialCheckIn(initialDateRaw, today);
  const initialCheckOut = resolveInitialCheckOut(
    initialValues?.checkOut,
    initialCheckIn
  );
  const initialMode = resolveInitialMode(
    initialValues?.mode,
    initialValues?.bookingType
  );
  const initialGuests = resolveInitialGuests(
    initialValues?.guests,
    initialValues?.adults,
    initialValues?.children
  );

  const [mode, setMode] = useState<BookingMode>(initialMode);
  const [location, setLocation] = useState(initialValues?.location || 'all');
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [checkOut, setCheckOut] = useState(initialCheckOut);
  const [guests, setGuests] = useState(initialGuests);

  const initLocation = initialValues?.location;
  const initMode = initialValues?.mode;
  const initBookingType = initialValues?.bookingType;
  const initDate = initialValues?.checkIn ?? initialValues?.date;
  const initCheckOut = initialValues?.checkOut;
  const initGuests = initialValues?.guests;
  const initAdults = initialValues?.adults;
  const initChildren = initialValues?.children;

  const initKey = [
    initLocation ?? '',
    initMode ?? '',
    initBookingType ?? '',
    initDate ?? '',
    initCheckOut ?? '',
    initGuests ?? '',
    initAdults ?? '',
    initChildren ?? '',
  ].join('|');
  const [prevInitKey, setPrevInitKey] = useState(initKey);

  // Sync state if initialValues change via route query updates
  if (initKey !== prevInitKey) {
    setPrevInitKey(initKey);
    const hasAnyInit =
      initLocation !== undefined ||
      initMode !== undefined ||
      initBookingType !== undefined ||
      initDate !== undefined ||
      initCheckOut !== undefined ||
      initGuests !== undefined ||
      initAdults !== undefined ||
      initChildren !== undefined;
    if (hasAnyInit) {
      const currentToday = getVietnamTodayStr();
      if (initLocation !== undefined) {
        setLocation(initLocation || 'all');
      }
      if (initMode !== undefined || initBookingType !== undefined) {
        setMode(resolveInitialMode(initMode, initBookingType));
      }
      const nextCheckIn =
        initDate !== undefined
          ? resolveInitialCheckIn(initDate, currentToday)
          : checkIn;
      if (initDate !== undefined) {
        setCheckIn(nextCheckIn);
      }
      if (initCheckOut !== undefined || initDate !== undefined) {
        setCheckOut(resolveInitialCheckOut(initCheckOut, nextCheckIn));
      }
      if (
        initGuests !== undefined ||
        initAdults !== undefined ||
        initChildren !== undefined
      ) {
        setGuests(resolveInitialGuests(initGuests, initAdults, initChildren));
      }
    }
  }

  const router = useRouter();
  const locale = useLocale();
  const isEn = locale === 'en';
  const t = useTranslations('BookingBar');

  const minCheckOut = addDaysToDateStr(checkIn, 1);
  const effectiveCheckOut = checkOut > checkIn ? checkOut : minCheckOut;
  const nightsCount = diffNights(checkIn, effectiveCheckOut);

  const handleCheckInChange = (nextDate: string) => {
    const safeNext = nextDate && nextDate >= today ? nextDate : today;
    setCheckIn(safeNext);
    if (checkOut <= safeNext) {
      setCheckOut(addDaysToDateStr(safeNext, 1));
    }
  };

  const handleCheckOutChange = (nextDate: string) => {
    if (nextDate && nextDate > checkIn) {
      setCheckOut(nextDate);
    } else {
      setCheckOut(addDaysToDateStr(checkIn, 1));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const safeCheckIn =
      DATE_RE.test(checkIn) && checkIn >= today ? checkIn : today;
    const safeCheckOut =
      mode === 'daily'
        ? DATE_RE.test(checkOut) && checkOut > safeCheckIn
          ? checkOut
          : addDaysToDateStr(safeCheckIn, 1)
        : addDaysToDateStr(safeCheckIn, 1);

    const searchParams = new URLSearchParams({
      mode,
      property: location,
      location,
      date: safeCheckIn,
      checkIn: safeCheckIn,
      checkOut: safeCheckOut,
      guests,
      adults: guests,
      children: '0',
    });

    if (mode === 'overnight') {
      searchParams.set('bookingType', 'OVERNIGHT');
    } else if (mode === 'daily') {
      searchParams.set('bookingType', 'DAILY');
    }

    router.push(`/search?${searchParams.toString()}`);
  };

  const formatGuestOptionLabel = (value: string) => {
    if (value === '6') {
      return isEn ? '6+ Guests' : '6+ khách';
    }
    if (isEn) {
      return value === '1' ? '1 Guest' : `${value} Guests`;
    }
    return `${value} khách`;
  };

  const isDailyMode = mode === 'daily';

  return (
    <div className="relative z-30 w-full bg-[#FDFBF7] shadow-2xl border-t-2 border-[#cba858] font-sans overflow-x-clip">
      <div className="container mx-auto px-4 md:px-8">
        <form
          onSubmit={handleSubmit}
          className="flex flex-col py-4 lg:py-4"
        >
          {/* Compact Top Strip: Title + Mode Pill */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-3 border-b border-[#e8dfd0]">
            <div className="flex items-center gap-2 justify-center sm:justify-start shrink-0">
              <span className="text-[#cba858] text-xs" aria-hidden="true">
                ◆
              </span>
              <h3 className="text-xs md:text-sm font-semibold tracking-[0.18em] text-[#171310] uppercase font-heading">
                {t('title')}
              </h3>
            </div>

            <div
              role="radiogroup"
              aria-label={isEn ? 'Booking mode' : 'Hình thức đặt phòng'}
              className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto items-center rounded-full border border-[#e8dfd0] bg-white p-0.5 shadow-[0_1px_2px_rgba(23,19,16,0.04)] overflow-x-auto no-scrollbar"
            >
              {MODE_OPTIONS.map((option) => {
                const isActive = mode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => setMode(option.id)}
                    className={`min-h-[44px] sm:min-h-[36px] rounded-full px-2 sm:px-4 text-xs font-semibold tracking-[0.02em] transition-all duration-200 whitespace-nowrap cursor-pointer active:scale-[0.98] flex items-center justify-center ${
                      isActive
                        ? 'bg-[#171310] text-[#FDFBF7] shadow-xs'
                        : 'text-[#6e5417] hover:text-[#171310] hover:bg-[#FAF6EE]'
                    }`}
                  >
                    {isEn ? option.labelEn : option.labelVi}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Fields + Submit CTA */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center pt-3 lg:pt-3.5 gap-3 lg:gap-0">
            <div
              className={`flex-1 min-w-0 grid grid-cols-2 ${
                isDailyMode ? 'md:grid-cols-4' : 'md:grid-cols-3'
              } lg:flex lg:items-center gap-3 sm:gap-4 lg:gap-3.5 xl:gap-6`}
            >
              {/* Cơ sở / Property */}
              <div className="col-span-2 md:col-span-1 flex-1 min-w-0 lg:min-w-[140px]">
                <label
                  htmlFor="bookingbar-location"
                  className="flex min-h-[20px] items-center text-xs md:text-[11px] font-bold text-[#6e5417] uppercase tracking-wide md:tracking-wider mb-0.5 truncate"
                >
                  {isEn ? 'Property' : 'Cơ sở'}
                </label>
                <div className="relative border-b border-[#e8dfd0] hover:border-[#cba858] focus-within:border-[#cba858] transition-colors">
                  <select
                    id="bookingbar-location"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full min-w-0 text-base md:text-sm min-h-[44px] text-[#171310] font-medium bg-transparent rounded-none truncate focus:outline-none appearance-none cursor-pointer pr-6"
                  >
                    <option value="all">
                      {isEn ? 'All properties' : 'Tất cả cơ sở'}
                    </option>
                    {properties && properties.length > 0 ? (
                      properties.map((p) => (
                        <option key={p.slug} value={p.slug}>
                          {isEn && p.nameEn ? p.nameEn : p.name}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="dao-tan">{t('daoTan')}</option>
                        <option value="thuy-khue">{t('thuyKhue')}</option>
                        <option value="doi-can">{t('doiCan')}</option>
                      </>
                    )}
                  </select>
                  <ChevronDown
                    size={16}
                    className="absolute right-0 top-1/2 -translate-y-1/2 text-[#6e5417]/70 pointer-events-none"
                  />
                </div>
              </div>

              {/* Divider */}
              <div className="hidden lg:block w-[1px] h-9 shrink-0 bg-[#e8dfd0]" />

              {/* Ngày nhận / Date */}
              <div className="col-span-1 flex-1 min-w-0 lg:min-w-[125px]">
                <label
                  htmlFor="bookingbar-date"
                  className="flex min-h-[20px] items-center text-xs md:text-[11px] font-bold text-[#6e5417] uppercase tracking-wide md:tracking-wider mb-0.5 truncate"
                >
                  {isDailyMode
                    ? isEn
                      ? 'Check-in'
                      : 'Nhận phòng'
                    : mode === 'overnight'
                      ? isEn
                        ? 'Check-in (22:00)'
                        : 'Ngày nhận (22h)'
                      : isEn
                        ? 'Date'
                        : 'Ngày'}
                </label>
                <div className="relative overflow-hidden border-b border-[#e8dfd0] hover:border-[#cba858] focus-within:border-[#cba858] transition-colors">
                  <div
                    aria-hidden="true"
                    className="w-full min-h-[44px] flex items-center justify-between gap-1 text-base md:text-sm tracking-[-0.01em] sm:tracking-normal text-[#171310] font-medium select-none pointer-events-none"
                  >
                    <span className="truncate sm:hidden">
                      {formatDisplayDate(checkIn, isEn, true)}
                    </span>
                    <span className="hidden sm:inline truncate">
                      {formatDisplayDate(checkIn, isEn, isDailyMode)}
                    </span>
                    <Calendar
                      size={14}
                      className="text-[#6e5417]/70 shrink-0"
                    />
                  </div>
                  <input
                    id="bookingbar-date"
                    type="date"
                    value={checkIn}
                    min={today}
                    onChange={(e) => handleCheckInChange(e.target.value)}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker?.();
                      } catch {
                        // Fallback to browser default date picker behavior
                      }
                    }}
                    className="absolute inset-0 z-10 w-full h-full min-w-0 max-w-full m-0 p-0 border-0 rounded-none appearance-none opacity-0 text-base md:text-sm min-h-[44px] cursor-pointer"
                    required
                  />
                </div>
              </div>

              {/* Optional Check-out date when Multi-day ("Nhiều ngày") is selected */}
              {isDailyMode && (
                <>
                  <div className="hidden lg:block w-[1px] h-9 shrink-0 bg-[#e8dfd0]" />
                  <div className="col-span-1 flex-1 min-w-0 lg:min-w-[125px]">
                    <label
                      htmlFor="bookingbar-checkout"
                      className="flex min-h-[20px] items-center justify-between gap-1 text-xs md:text-[11px] font-bold text-[#6e5417] uppercase tracking-wide md:tracking-wider mb-0.5"
                    >
                      <span className="min-w-0 truncate">
                        {isEn ? 'Check-out' : 'Trả phòng'}
                      </span>
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-[#cba858]/20 px-1.5 py-0.5 text-[11px] md:text-[10px] leading-none font-semibold normal-case tracking-normal text-[#6e5417]">
                        {nightsCount}{' '}
                        {isEn ? (nightsCount === 1 ? 'night' : 'nights') : 'đêm'}
                      </span>
                    </label>
                    <div className="relative overflow-hidden border-b border-[#e8dfd0] hover:border-[#cba858] focus-within:border-[#cba858] transition-colors">
                      <div
                        aria-hidden="true"
                        className="w-full min-h-[44px] flex items-center justify-between gap-1 text-base md:text-sm tracking-[-0.01em] sm:tracking-normal text-[#171310] font-medium select-none pointer-events-none"
                      >
                        <span className="truncate">
                          {formatDisplayDate(effectiveCheckOut, isEn, true)}
                        </span>
                        <Calendar
                          size={14}
                          className="text-[#6e5417]/70 shrink-0"
                        />
                      </div>
                      <input
                        id="bookingbar-checkout"
                        type="date"
                        value={effectiveCheckOut}
                        min={minCheckOut}
                        onChange={(e) => handleCheckOutChange(e.target.value)}
                        onClick={(e) => {
                          try {
                            e.currentTarget.showPicker?.();
                          } catch {
                            // Fallback to browser default date picker behavior
                          }
                        }}
                        className="absolute inset-0 z-10 w-full h-full min-w-0 max-w-full m-0 p-0 border-0 rounded-none appearance-none opacity-0 text-base md:text-sm min-h-[44px] cursor-pointer"
                        required
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Divider */}
              <div className="hidden lg:block w-[1px] h-9 shrink-0 bg-[#e8dfd0]" />

              {/* Số khách / Guests */}
              <div
                className={`${
                  isDailyMode ? 'col-span-2 md:col-span-1' : 'col-span-1'
                } flex-1 min-w-0 lg:min-w-[105px]`}
              >
                <label
                  htmlFor="bookingbar-guests"
                  className="flex min-h-[20px] items-center text-xs md:text-[11px] font-bold text-[#6e5417] uppercase tracking-wide md:tracking-wider mb-0.5 truncate"
                >
                  {isEn ? 'Guests' : 'Số khách'}
                </label>
                <div className="relative border-b border-[#e8dfd0] hover:border-[#cba858] focus-within:border-[#cba858] transition-colors">
                  <select
                    id="bookingbar-guests"
                    value={guests}
                    onChange={(e) => setGuests(e.target.value)}
                    className="w-full min-w-0 text-base md:text-sm min-h-[44px] text-[#171310] font-medium bg-transparent rounded-none truncate focus:outline-none appearance-none cursor-pointer pr-6"
                  >
                    {GUEST_OPTIONS.map((value) => (
                      <option key={value} value={value}>
                        {formatGuestOptionLabel(value)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={16}
                    className="absolute right-0 top-1/2 -translate-y-1/2 text-[#6e5417]/70 pointer-events-none"
                  />
                </div>
              </div>
            </div>

            {/* Submit CTA */}
            <div className="lg:pl-5 xl:pl-6 pt-1 lg:pt-0 shrink-0 flex justify-center lg:justify-end">
              <button
                type="submit"
                className="group w-full lg:w-auto min-h-[48px] px-6 xl:px-8 py-3 bg-[#171310] hover:bg-[#2a221c] active:scale-[0.98] text-[#FDFBF7] border border-[#cba858]/40 text-sm font-semibold tracking-widest uppercase transition-all duration-200 rounded-sm shadow-md hover:shadow-lg whitespace-nowrap cursor-pointer flex items-center justify-center gap-2"
              >
                <span>{isEn ? 'Find Rooms' : 'Tìm phòng trống'}</span>
                <span
                  aria-hidden="true"
                  className="transition-transform duration-200 group-hover:translate-x-0.5"
                >
                  →
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
