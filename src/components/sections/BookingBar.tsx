"use client";

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

export function BookingBar() {
  // Default check-in: today, check-out: tomorrow
  const today = new Date().toISOString().split('T')[0];
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = tomorrowDate.toISOString().split('T')[0];

  const [location, setLocation] = useState('all');
  const [bookingType, setBookingType] = useState('DAILY');
  const [checkInTime, setCheckInTime] = useState('14:00');
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(tomorrow);
  const [adults, setAdults] = useState('2');
  const [children, setChildren] = useState('0');

  const timeOptions = Array.from({ length: 13 }, (_, i) => {
    return (i + 8).toString().padStart(2, '0') + ':00';
  });

  const router = useRouter();
  const t = useTranslations('BookingBar');

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    
    const searchParams = new URLSearchParams({
      location,
      bookingType,
      checkInTime: bookingType === '2_HOURS' || bookingType === '4_HOURS' ? checkInTime : '',
      checkIn,
      checkOut: bookingType === 'DAILY' ? checkOut : '',
      adults,
      children
    });

    router.push(`/search?${searchParams.toString()}`);
  };

  return (
    <div className="relative z-30 w-full bg-white shadow-2xl border-t-2 border-primary-gold font-sans">
      <div className="container mx-auto px-4 md:px-8">
        <form 
          onSubmit={handleCheck}
          className="flex flex-col lg:flex-row items-stretch lg:items-center py-4 lg:py-0"
        >
          {/* Title Header */}
          <div className="flex items-center gap-2 py-4 lg:py-6 lg:pr-6 xl:pr-8 lg:border-r border-gray-200 shrink-0 justify-center lg:justify-start">
            <span className="text-primary-gold text-xs">◆</span>
            <h3 className="text-xs md:text-sm font-semibold tracking-[0.18em] text-[#332b20] uppercase font-heading">
              {t('title')}
            </h3>
          </div>

          {/* Form Fields Grid */}
          <div className="flex-1 grid grid-cols-2 md:grid-cols-3 lg:flex lg:items-center gap-4 lg:gap-4 xl:gap-6 lg:px-4 xl:px-8 py-4 lg:py-5">
            
            {/* Location / Địa điểm */}
            <div className="col-span-2 md:col-span-1 flex-1 min-w-[130px]">
              <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                {t('location')}
              </label>
              <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none appearance-none cursor-pointer pr-5"
                >
                  <option value="all">{t('allLocations')}</option>
                  <option value="dao-tan">{t('daoTan')}</option>
                  <option value="thuy-khue">{t('thuyKhue')}</option>
                  <option value="doi-can">{t('doiCan')}</option>
                </select>
                <ChevronDown size={14} className="absolute right-0 top-1 text-gray-400 pointer-events-none" />
              </div>
            </div>

            {/* Booking Type */}
            <div className="col-span-2 md:col-span-1 flex-1 min-w-[130px]">
              <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                {t('bookingType')}
              </label>
              <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                <select
                  value={bookingType}
                  onChange={(e) => setBookingType(e.target.value)}
                  className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none appearance-none cursor-pointer pr-5"
                >
                  <option value="DAILY">{t('types.DAILY')}</option>
                  <option value="2_HOURS">{t('types.2_HOURS')}</option>
                  <option value="4_HOURS">{t('types.4_HOURS')}</option>
                  <option value="DAYTIME">{t('types.DAYTIME')}</option>
                  <option value="OVERNIGHT">{t('types.OVERNIGHT')}</option>
                </select>
                <ChevronDown size={14} className="absolute right-0 top-1 text-gray-400 pointer-events-none" />
              </div>
            </div>

            {/* Divider */}
            <div className="hidden lg:block w-[1px] h-9 bg-gray-200 mx-1" />

            {/* Check-in */}
            <div className="flex-1 min-w-[110px]">
              <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                {t('checkIn')}
              </label>
              <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                <input
                  type="date"
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none cursor-pointer"
                  required
                />
              </div>
            </div>

            {/* Check-in Time (only for 2H/4H) */}
            {(bookingType === '2_HOURS' || bookingType === '4_HOURS') && (
              <>
                <div className="hidden lg:flex items-center justify-center text-gray-300 pt-3">
                  <span className="text-sm">→</span>
                </div>
                <div className="flex-1 min-w-[90px]">
                  <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                    {t('checkInTime')}
                  </label>
                  <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                    <select
                      value={checkInTime}
                      onChange={(e) => setCheckInTime(e.target.value)}
                      className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none appearance-none cursor-pointer pr-5"
                    >
                      {timeOptions.map((time) => (
                        <option key={time} value={time}>{time}</option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="absolute right-0 top-1 text-gray-400 pointer-events-none" />
                  </div>
                </div>
              </>
            )}

            {/* Check-out (only for DAILY) */}
            {bookingType === 'DAILY' && (
              <>
                <div className="hidden lg:flex items-center justify-center text-gray-300 pt-3">
                  <span className="text-sm">→</span>
                </div>
                <div className="flex-1 min-w-[110px]">
                  <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                    {t('checkOut')}
                  </label>
                  <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                    <input
                      type="date"
                      value={checkOut}
                      min={checkIn}
                      onChange={(e) => setCheckOut(e.target.value)}
                      className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none cursor-pointer"
                      required
                    />
                  </div>
                </div>
              </>
            )}

            {/* Divider */}
            <div className="hidden lg:block w-[1px] h-9 bg-gray-200 mx-1" />

            {/* Adults */}
            <div className="flex-1 min-w-[95px]">
              <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                {t('adults')}
              </label>
              <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                <select
                  value={adults}
                  onChange={(e) => setAdults(e.target.value)}
                  className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none appearance-none cursor-pointer pr-5"
                >
                  <option value="1">{t('guestOptions.a1')}</option>
                  <option value="2">{t('guestOptions.a2')}</option>
                  <option value="3">{t('guestOptions.a3')}</option>
                  <option value="4">{t('guestOptions.a4')}</option>
                  <option value="5">{t('guestOptions.a5')}</option>
                </select>
                <ChevronDown size={14} className="absolute right-0 top-1 text-gray-400 pointer-events-none" />
              </div>
            </div>

            {/* Divider */}
            <div className="hidden lg:block w-[1px] h-9 bg-gray-200 mx-1" />

            {/* Children */}
            <div className="flex-1 min-w-[95px]">
              <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                {t('children')}
              </label>
              <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                <select
                  value={children}
                  onChange={(e) => setChildren(e.target.value)}
                  className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none appearance-none cursor-pointer pr-5"
                >
                  <option value="0">{t('childOptions.c0')}</option>
                  <option value="1">{t('childOptions.c1')}</option>
                  <option value="2">{t('childOptions.c2')}</option>
                  <option value="3">{t('childOptions.c3')}</option>
                </select>
                <ChevronDown size={14} className="absolute right-0 top-1 text-gray-400 pointer-events-none" />
              </div>
            </div>

          </div>

          {/* Submit Button */}
          <div className="lg:pl-6 pt-3 lg:pt-0 flex justify-center lg:justify-end">
            <button
              type="submit"
              className="w-full lg:w-auto px-8 py-3.5 bg-primary-gold hover:bg-[#b09349] text-white text-xs md:text-sm font-semibold tracking-widest uppercase transition-all duration-300 rounded-sm shadow-md hover:shadow-lg whitespace-nowrap cursor-pointer"
            >
              {t('check')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
