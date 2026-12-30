"use client";

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { getVietnamTodayStr } from '@/lib/booking';

export interface BookingBarProperty {
  slug: string;
  name: string;
  nameEn?: string | null;
}

export interface BookingBarInitialValues {
  location?: string;
  bookingType?: string;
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

function resolveInitialCheckIn(raw: string | undefined, today: string): string {
  if (raw && DATE_RE.test(raw) && raw >= today) {
    return raw;
  }
  return today;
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
  const initialGuests = resolveInitialGuests(
    initialValues?.guests,
    initialValues?.adults,
    initialValues?.children
  );

  const [location, setLocation] = useState(initialValues?.location || 'all');
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [guests, setGuests] = useState(initialGuests);

  const initLocation = initialValues?.location;
  const initDate = initialValues?.checkIn ?? initialValues?.date;
  const initGuests = initialValues?.guests;
  const initAdults = initialValues?.adults;
  const initChildren = initialValues?.children;

  const initKey = [
    initLocation ?? '',
    initDate ?? '',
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
      initDate !== undefined ||
      initGuests !== undefined ||
      initAdults !== undefined ||
      initChildren !== undefined;
    if (hasAnyInit) {
      const currentToday = getVietnamTodayStr();
      if (initLocation !== undefined) {
        setLocation(initLocation || 'all');
      }
      if (initDate !== undefined) {
        setCheckIn(resolveInitialCheckIn(initDate, currentToday));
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const safeDate = DATE_RE.test(checkIn) && checkIn >= today ? checkIn : today;
    const searchParams = new URLSearchParams({
      location,
      date: safeDate,
      checkIn: safeDate,
      guests,
      adults: guests,
      children: '0',
    });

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

  return (
    <div className="relative z-30 w-full bg-white shadow-2xl border-t-2 border-primary-gold font-sans">
      <div className="container mx-auto px-4 md:px-8">
        <form
          onSubmit={handleSubmit}
          className="flex flex-col lg:flex-row items-stretch lg:items-center py-4 lg:py-0"
        >
          {/* Title Header */}
          <div className="flex items-center gap-2 py-2.5 lg:py-6 lg:pr-6 xl:pr-8 lg:border-r border-gray-200 shrink-0 justify-center lg:justify-start">
            <span className="text-primary-gold text-xs">◆</span>
            <h3 className="text-xs md:text-sm font-semibold tracking-[0.18em] text-[#332b20] uppercase font-heading">
              {t('title')}
            </h3>
          </div>

          {/* 3 Core Fields */}
          <div className="flex-1 grid grid-cols-2 md:grid-cols-3 lg:flex lg:items-center gap-4 lg:gap-6 xl:gap-8 lg:px-6 xl:px-8 py-3 lg:py-5">
            {/* Cơ sở / Location */}
            <div className="col-span-2 md:col-span-1 flex-1 min-w-[160px]">
              <label
                htmlFor="bookingbar-location"
                className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1"
              >
                {isEn ? 'Property' : 'Cơ sở'}
              </label>
              <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                <select
                  id="bookingbar-location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none appearance-none cursor-pointer pr-5"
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
                  size={14}
                  className="absolute right-0 top-1 text-gray-400 pointer-events-none"
                />
              </div>
            </div>

            {/* Divider */}
            <div className="hidden lg:block w-[1px] h-9 bg-gray-200" />

            {/* Ngày / Date */}
            <div className="col-span-1 flex-1 min-w-[140px]">
              <label
                htmlFor="bookingbar-date"
                className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1"
              >
                {isEn ? 'Date' : 'Ngày'}
              </label>
              <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                <input
                  id="bookingbar-date"
                  type="date"
                  value={checkIn}
                  min={today}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none cursor-pointer"
                  required
                />
              </div>
            </div>

            {/* Divider */}
            <div className="hidden lg:block w-[1px] h-9 bg-gray-200" />

            {/* Số khách / Guests */}
            <div className="col-span-1 flex-1 min-w-[130px]">
              <label
                htmlFor="bookingbar-guests"
                className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1"
              >
                {isEn ? 'Guests' : 'Số khách'}
              </label>
              <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                <select
                  id="bookingbar-guests"
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                  className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none appearance-none cursor-pointer pr-5"
                >
                  {GUEST_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {formatGuestOptionLabel(value)}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="absolute right-0 top-1 text-gray-400 pointer-events-none"
                />
              </div>
            </div>
          </div>

          {/* Submit CTA */}
          <div className="lg:pl-6 pt-2 lg:pt-0 flex justify-center lg:justify-end">
            <button
              type="submit"
              className="w-full lg:w-auto px-8 py-3.5 bg-primary-gold hover:bg-[#b09349] text-white text-xs md:text-sm font-semibold tracking-widest uppercase transition-all duration-300 rounded-sm shadow-md hover:shadow-lg whitespace-nowrap cursor-pointer"
            >
              {isEn ? 'Find Rooms' : 'Tìm phòng trống'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
