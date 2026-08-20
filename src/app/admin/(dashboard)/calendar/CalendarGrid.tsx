'use client';

import React, { useState } from 'react';
import { format, addDays, isSameDay, differenceInDays, isWeekend, isToday, startOfDay } from 'date-fns';
import BookingDetailsModal from './BookingDetailsModal';
import CreateBookingModal from './CreateBookingModal';

type Guest = {
  firstName: string;
  lastName: string;
};

type Booking = {
  id: string;
  checkIn: Date;
  checkOut: Date;
  status: string;
  paymentStatus: string;
  source: string;
  totalPrice: number;
  createdAt: Date;
  updatedAt?: Date;
  guest: Guest;
};

type Room = {
  id: string;
  name: string;
  price: number;
  bookings: Booking[];
  images: string[];
};

type Property = {
  id: string;
  name: string;
  rooms: Room[];
};

type Props = {
  properties: Property[];
  startDate: Date;
  daysCount?: number;
};

export default function CalendarGrid({ startDate, daysCount = 15, properties }: Props) {
  const [selectedBooking, setSelectedBooking] = useState<{
    booking: any;
    room: any;
  } | null>(null);

  // State for creating manual booking
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createModalRoom, setCreateModalRoom] = useState<{ id: string; name: string; price: number } | null>(null);
  const [createModalDate, setCreateModalDate] = useState<Date | null>(null);

  const days = Array.from({ length: daysCount }).map((_, i) => addDays(startDate, i));

  const getStatusColor = (status: string, paymentStatus: string) => {
    // Basic color coding based on status
    if (status === 'CONFIRMED' || status === 'CHECKED_IN') {
      return paymentStatus === 'PAID' 
        ? 'bg-blue-600 border-blue-700 text-white' 
        : 'bg-amber-500 border-amber-600 text-white';
    }
    if (status === 'PENDING') return 'bg-orange-400 border-orange-500 text-white';
    if (status === 'CHECKED_OUT') return 'bg-gray-500 border-gray-600 text-white';
    return 'bg-gray-300 border-gray-400 text-gray-800';
  };

  const CELL_WIDTH = 80; // Match min-w-[80px]

  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden flex flex-col">
      
      {/* Legend & Header Toolbar */}
      <div className="p-3 bg-gray-50 border-b border-gray-200 flex flex-wrap gap-4 items-center justify-between text-sm">
        <div className="flex gap-4 items-center">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-blue-600"></span>
            <span className="text-gray-600">Đã thanh toán</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-amber-500"></span>
            <span className="text-gray-600">Chưa thanh toán</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-orange-400"></span>
            <span className="text-gray-600">Chờ duyệt</span>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto relative">
        <table className="w-full text-sm text-left border-collapse" style={{ minWidth: `${200 + daysCount * CELL_WIDTH}px` }}>
          <thead>
            <tr>
              <th className="p-3 border-b border-r border-gray-200 bg-gray-50 w-[200px] sticky left-0 z-20">
                <div className="font-semibold text-gray-700">Phòng</div>
              </th>
              {days.map((day, i) => {
                const isWknd = isWeekend(day);
                const isCurr = isToday(day);
                return (
                  <th key={i} className={`p-2 border-b border-r border-gray-200 min-w-[80px] w-[80px] text-center ${isCurr ? 'bg-indigo-50 text-indigo-700' : isWknd ? 'bg-gray-100 text-gray-500' : 'bg-gray-50 text-gray-700'}`}>
                    <div className="font-semibold">{format(day, 'dd/MM')}</div>
                    <div className="text-xs font-normal">{format(day, 'EEE')}</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {properties.map(property => (
              <React.Fragment key={property.id}>
                {/* Property Header */}
                <tr className="bg-gray-100">
                  <td colSpan={daysCount + 1} className="px-3 py-2 font-bold text-gray-800 border-b border-gray-200 sticky left-0 z-10">
                    {property.name}
                  </td>
                </tr>
                {/* Rooms */}
                {property.rooms.map(room => (
                  <tr key={room.id} className="border-b border-gray-100 hover:bg-gray-50 relative group">
                    <td className="p-2 border-r border-gray-200 sticky left-0 bg-white z-10 group-hover:bg-gray-50 transition-colors">
                      <div className="flex items-center gap-2">
                        {room.images?.[0] ? (
                          <img src={room.images[0]} alt={room.name} className="w-8 h-8 rounded object-cover border border-gray-200" />
                        ) : (
                          <div className="w-8 h-8 rounded bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-500 font-bold text-xs">
                            {room.name.charAt(0)}
                          </div>
                        )}
                        <span className="font-medium text-gray-800 truncate">{room.name}</span>
                      </div>
                    </td>
                    
                    {/* Render the grid cells for background & empty click */}
                    {days.map((day, i) => {
                      const isWknd = isWeekend(day);
                      const isCurr = isToday(day);
                      return (
                        <td 
                          key={i} 
                          className={`p-0 border-r border-gray-100 relative cursor-pointer hover:bg-blue-50 transition-colors group/cell ${isCurr ? 'bg-indigo-50/30' : isWknd ? 'bg-gray-50/50' : ''}`}
                          onClick={() => {
                            setCreateModalRoom({ id: room.id, name: room.name, price: room.price });
                            setCreateModalDate(day);
                            setIsCreateModalOpen(true);
                          }}
                        >
                          <div className="h-12 w-full flex items-center justify-center group-hover/cell:opacity-0 transition-opacity">
                            <span className="text-[10px] text-gray-400 font-medium">
                              {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(room.price)}
                            </span>
                          </div>
                          {/* Hover Plus Icon */}
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/cell:opacity-100 transition-opacity">
                            <span className="text-xl text-blue-400 font-light">+</span>
                          </div>
                        </td>
                      );
                    })}

                    {/* Overlay Booking Bars */}
                    <td className="absolute inset-y-0 right-0 border-none pointer-events-none" style={{ left: '200px' }}>
                      {room.bookings.map(booking => {
                        const checkIn = startOfDay(new Date(booking.checkIn));
                        const checkOut = startOfDay(new Date(booking.checkOut));
                        const viewStart = startOfDay(new Date(startDate));
                        
                        // Compute indices relative to the 15-day view window
                        const startIdx = differenceInDays(checkIn, viewStart);
                        const duration = differenceInDays(checkOut, checkIn) || 1;
                        const endIdx = startIdx + duration;
                        
                        // Compute visible portion
                        const visibleStart = Math.max(0, startIdx);
                        const visibleEnd = Math.min(daysCount, endIdx);
                        const visibleDuration = visibleEnd - visibleStart;

                        // If booking is completely outside our view, skip it
                        if (visibleDuration <= 0) return null;

                        const left = visibleStart * CELL_WIDTH;
                        const width = visibleDuration * CELL_WIDTH;
                        
                        const isCutLeft = startIdx < 0;
                        const isCutRight = endIdx > daysCount;

                        return (
                          <div
                            key={booking.id}
                            onClick={() => setSelectedBooking({booking, room})}
                            className={`
                              absolute top-1.5 bottom-1.5 flex flex-col justify-center px-2 cursor-pointer
                              shadow-sm border pointer-events-auto transition-transform hover:scale-[1.02] hover:z-30
                              ${getStatusColor(booking.status, booking.paymentStatus)}
                              ${isCutLeft ? 'rounded-l-none border-l-0' : 'rounded-l-md'}
                              ${isCutRight ? 'rounded-r-none border-r-0' : 'rounded-r-md'}
                            `}
                            style={{ left: `${left}px`, width: `${width}px` }}
                            title={`${booking.guest.lastName} ${booking.guest.firstName} - ${booking.status}`}
                          >
                            <span className="text-xs font-semibold truncate leading-tight">
                              {booking.guest.lastName} {booking.guest.firstName}
                            </span>
                            <span className="text-[10px] truncate opacity-90 leading-tight">
                              {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(booking.totalPrice)}
                            </span>
                          </div>
                        );
                      })}
                    </td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <BookingDetailsModal 
        isOpen={!!selectedBooking} 
        onClose={() => setSelectedBooking(null)} 
        booking={selectedBooking?.booking || null} 
        room={selectedBooking?.room || null} 
      />
      <CreateBookingModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        room={createModalRoom}
        checkInDate={createModalDate}
      />
    </div>
  );
}
