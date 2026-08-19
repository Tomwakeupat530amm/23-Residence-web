"use client";

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useRouter } from 'next/navigation';

export function BookingBar() {
  // Default check-in: today, check-out: tomorrow
  const today = new Date().toISOString().split('T')[0];
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = tomorrowDate.toISOString().split('T')[0];

  const [location, setLocation] = useState('all');
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(tomorrow);
  const [adults, setAdults] = useState('2');
  const [children, setChildren] = useState('0');

  const router = useRouter();

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    
    const searchParams = new URLSearchParams({
      location,
      checkIn,
      checkOut,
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
              Kiểm Tra Phòng Trống
            </h3>
          </div>

          {/* Form Fields Grid */}
          <div className="flex-1 grid grid-cols-2 md:grid-cols-3 lg:flex lg:items-center gap-4 lg:gap-4 xl:gap-6 lg:px-4 xl:px-8 py-4 lg:py-5">
            
            {/* Location / Địa điểm */}
            <div className="col-span-2 md:col-span-1 flex-1 min-w-[130px]">
              <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                Địa Điểm
              </label>
              <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none appearance-none cursor-pointer pr-5"
                >
                  <option value="all">Tất cả địa điểm</option>
                  <option value="dao-tan">Đào Tấn</option>
                  <option value="thuy-khue">Thụy Khuê</option>
                  <option value="doi-can">Đội Cấn</option>
                </select>
                <ChevronDown size={14} className="absolute right-0 top-1 text-gray-400 pointer-events-none" />
              </div>
            </div>

            {/* Divider */}
            <div className="hidden lg:block w-[1px] h-9 bg-gray-200 mx-1" />

            {/* Check-in */}
            <div className="flex-1 min-w-[120px]">
              <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                Nhận Phòng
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

            {/* Arrow Separator for desktop */}
            <div className="hidden lg:flex items-center justify-center text-gray-300 pt-3">
              <span className="text-sm">→</span>
            </div>

            {/* Check-out */}
            <div className="flex-1 min-w-[120px]">
              <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                Trả Phòng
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

            {/* Divider */}
            <div className="hidden lg:block w-[1px] h-9 bg-gray-200 mx-1" />

            {/* Adults */}
            <div className="flex-1 min-w-[95px]">
              <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                Số Khách
              </label>
              <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                <select
                  value={adults}
                  onChange={(e) => setAdults(e.target.value)}
                  className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none appearance-none cursor-pointer pr-5"
                >
                  <option value="1">1 Khách</option>
                  <option value="2">2 Khách</option>
                  <option value="3">3 Khách</option>
                  <option value="4">4 Khách</option>
                  <option value="5">5+ Khách</option>
                </select>
                <ChevronDown size={14} className="absolute right-0 top-1 text-gray-400 pointer-events-none" />
              </div>
            </div>

            {/* Divider */}
            <div className="hidden lg:block w-[1px] h-9 bg-gray-200 mx-1" />

            {/* Children */}
            <div className="flex-1 min-w-[95px]">
              <label className="block text-[10px] md:text-[11px] font-bold text-primary-gold uppercase tracking-wider mb-1">
                Số Trẻ Em
              </label>
              <div className="relative border-b border-gray-300 hover:border-primary-gold focus-within:border-primary-gold transition-colors pb-1">
                <select
                  value={children}
                  onChange={(e) => setChildren(e.target.value)}
                  className="w-full text-xs md:text-sm text-text-dark font-medium bg-transparent focus:outline-none appearance-none cursor-pointer pr-5"
                >
                  <option value="0">0 Trẻ em</option>
                  <option value="1">1 Trẻ em</option>
                  <option value="2">2 Trẻ em</option>
                  <option value="3">3+ Trẻ em</option>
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
              Kiểm Tra
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
