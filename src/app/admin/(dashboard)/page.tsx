import React from 'react';
import { prisma } from '@/lib/prisma';
import Link from 'next/link';
import { startOfDay, endOfDay } from 'date-fns';

export default async function AdminDashboard() {
  const today = new Date();
  const start = startOfDay(today);
  const end = endOfDay(today);

  const [
    bookingsToday,
    checkInsToday,
    checkOutsToday,
    occupiedRooms,
    todayCheckInList,
    todayCheckOutList
  ] = await Promise.all([
    // Booking hôm nay (created today)
    prisma.booking.count({
      where: {
        createdAt: { gte: start, lte: end }
      }
    }),
    // Check-in hôm nay
    prisma.booking.count({
      where: {
        checkIn: { gte: start, lte: end }
      }
    }),
    // Check-out hôm nay
    prisma.booking.count({
      where: {
        checkOut: { gte: start, lte: end }
      }
    }),
    // Phòng đang ở
    prisma.room.count({
      where: { status: 'OCCUPIED' }
    }),
    // Danh sách Check-in hôm nay
    prisma.booking.findMany({
      where: { checkIn: { gte: start, lte: end } },
      include: { room: { include: { property: true } }, guest: true }
    }),
    // Danh sách Check-out hôm nay
    prisma.booking.findMany({
      where: { checkOut: { gte: start, lte: end } },
      include: { room: { include: { property: true } }, guest: true }
    })
  ]);

  const renderStatus = (status: string) => {
    switch (status) {
      case 'PENDING': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-amber-100 text-amber-800">Chờ xác nhận</span>;
      case 'CONFIRMED': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-blue-100 text-blue-800">Đã xác nhận</span>;
      case 'CHECKED_IN': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-green-100 text-green-800">Đã check-in</span>;
      case 'CHECKED_OUT': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-gray-100 text-gray-800">Đã check-out</span>;
      case 'CANCELLED': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-red-100 text-red-800">Đã hủy</span>;
      case 'NO_SHOW': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-purple-100 text-purple-800">No-show</span>;
      default: return <span className="px-2 py-1 text-xs rounded-full font-medium bg-gray-100 text-gray-800">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Tổng quan</h1>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <p className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-1">Booking hôm nay</p>
          <p className="text-3xl font-bold text-gray-900">{bookingsToday}</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <p className="text-sm font-medium text-amber-500 uppercase tracking-wider mb-1">Check-in hôm nay</p>
          <p className="text-3xl font-bold text-amber-600">{checkInsToday}</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <p className="text-sm font-medium text-blue-500 uppercase tracking-wider mb-1">Check-out hôm nay</p>
          <p className="text-3xl font-bold text-blue-600">{checkOutsToday}</p>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
          <p className="text-sm font-medium text-green-500 uppercase tracking-wider mb-1">Phòng đang ở</p>
          <p className="text-3xl font-bold text-green-600">{occupiedRooms}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Check-in Today */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900">Khách Check-in hôm nay</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-gray-500 uppercase text-xs">
                <tr>
                  <th className="px-6 py-3 font-medium">Khách hàng</th>
                  <th className="px-6 py-3 font-medium">Phòng / Cơ sở</th>
                  <th className="px-6 py-3 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {todayCheckInList.map((b) => (
                  <tr key={b.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900">{b.guest.lastName} {b.guest.firstName}</div>
                      <div className="text-gray-500 text-xs">{b.guest.phone}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium">{b.room.name}</div>
                      <div className="text-gray-500 text-xs">{b.room.property.name}</div>
                    </td>
                    <td className="px-6 py-4">{renderStatus(b.status)}</td>
                  </tr>
                ))}
                {todayCheckInList.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-6 py-8 text-center text-gray-500">Không có khách check-in hôm nay.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Check-out Today */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900">Khách Check-out hôm nay</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-gray-500 uppercase text-xs">
                <tr>
                  <th className="px-6 py-3 font-medium">Khách hàng</th>
                  <th className="px-6 py-3 font-medium">Phòng / Cơ sở</th>
                  <th className="px-6 py-3 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {todayCheckOutList.map((b) => (
                  <tr key={b.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900">{b.guest.lastName} {b.guest.firstName}</div>
                      <div className="text-gray-500 text-xs">{b.guest.phone}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium">{b.room.name}</div>
                      <div className="text-gray-500 text-xs">{b.room.property.name}</div>
                    </td>
                    <td className="px-6 py-4">{renderStatus(b.status)}</td>
                  </tr>
                ))}
                {todayCheckOutList.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-6 py-8 text-center text-gray-500">Không có khách check-out hôm nay.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
