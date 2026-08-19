'use client';

import React from 'react';
import { format, addDays, isSameDay } from 'date-fns';

type Booking = {
  id: string;
  checkIn: Date;
  checkOut: Date;
  status: string;
  guest: {
    firstName: string;
    lastName: string;
  }
};

type Room = {
  id: string;
  name: string;
  bookings: Booking[];
};

type Property = {
  id: string;
  name: string;
  rooms: Room[];
};

type Props = {
  properties: Property[];
  startDate: Date;
};

export default function CalendarGrid({ properties, startDate }: Props) {
  const days = Array.from({ length: 15 }).map((_, i) => addDays(startDate, i));

  const getBookingForDay = (bookings: Booking[], day: Date) => {
    return bookings.find(b => {
      const checkIn = new Date(b.checkIn);
      const checkOut = new Date(b.checkOut);
      // We consider the room occupied on a day if:
      // - The day is >= checkIn
      // - The day is < checkOut
      // Except if the booking is same-day check-in/out, then day === checkIn
      const isCheckInDay = isSameDay(day, checkIn);
      const isDuringStay = day >= checkIn && day < checkOut;
      return isDuringStay || (isCheckInDay && checkIn.getTime() === checkOut.getTime());
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'CONFIRMED': return 'bg-blue-200 border-blue-400 text-blue-900';
      case 'CHECKED_IN': return 'bg-green-200 border-green-400 text-green-900';
      case 'PENDING': return 'bg-amber-200 border-amber-400 text-amber-900';
      default: return 'bg-gray-200 border-gray-400 text-gray-900';
    }
  };

  const translateStatus = (status: string) => {
    switch (status) {
      case 'PENDING': return 'Chờ xác nhận';
      case 'CONFIRMED': return 'Đã xác nhận';
      case 'CHECKED_IN': return 'Đã check-in';
      case 'CHECKED_OUT': return 'Đã check-out';
      case 'CANCELLED': return 'Đã hủy';
      case 'NO_SHOW': return 'No-show';
      default: return status;
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-x-auto">
      <table className="w-full text-sm text-left border-collapse min-w-[1000px]">
        <thead>
          <tr>
            <th className="p-3 border-b border-r border-gray-200 bg-gray-50 w-48 sticky left-0 z-10">Cơ sở / Phòng</th>
            {days.map((day, i) => (
              <th key={i} className="p-2 border-b border-r border-gray-200 bg-gray-50 min-w-[80px] text-center">
                <div className="font-medium text-gray-900">{format(day, 'dd/MM')}</div>
                <div className="text-xs text-gray-500 font-normal">{format(day, 'EEE')}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {properties.map(property => (
            <React.Fragment key={property.id}>
              {/* Property Header */}
              <tr className="bg-gray-100">
                <td colSpan={16} className="p-2 font-bold text-gray-900 border-b border-gray-200 sticky left-0">
                  {property.name}
                </td>
              </tr>
              {/* Rooms */}
              {property.rooms.map(room => (
                <tr key={room.id} className="border-b border-gray-100 last:border-b-0 hover:bg-gray-50">
                  <td className="p-3 font-medium text-gray-700 border-r border-gray-200 sticky left-0 bg-white">
                    {room.name}
                  </td>
                  {days.map((day, i) => {
                    const booking = getBookingForDay(room.bookings, day);
                    const isCheckInDay = booking ? isSameDay(day, new Date(booking.checkIn)) : false;
                    const isCheckOutDay = booking ? isSameDay(day, new Date(booking.checkOut)) : false;

                    return (
                      <td key={i} className="p-1 border-r border-gray-100 text-center relative h-12">
                        {booking ? (
                          <div className={`
                            absolute inset-y-1 mx-0.5 px-2 py-1 text-xs font-semibold rounded overflow-hidden truncate border
                            ${getStatusColor(booking.status)}
                            ${isCheckInDay ? 'left-1 rounded-l' : 'left-0 rounded-l-none border-l-0'}
                            ${isCheckOutDay ? 'right-1 rounded-r' : 'right-0 rounded-r-none border-r-0'}
                            ${!isCheckInDay && !isCheckOutDay ? 'w-full' : ''}
                          `}
                          style={{ zIndex: 1 }}
                          title={`${booking.guest.lastName} ${booking.guest.firstName} (${translateStatus(booking.status)})`}
                          >
                            {isCheckInDay ? `${booking.guest.lastName} ${booking.guest.firstName}` : ''}
                          </div>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
