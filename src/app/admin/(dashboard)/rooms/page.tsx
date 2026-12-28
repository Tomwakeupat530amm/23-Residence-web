import { prisma } from '@/lib/prisma';
import React from 'react';
import AddRoomModal from './AddRoomModal';
import EditRoomModal from './EditRoomModal';

function formatCompactVnd(amount: number): string {
  if (amount >= 1000 && amount % 1000 === 0) {
    return `${(amount / 1000).toLocaleString('vi-VN')}k`;
  }
  return `${amount.toLocaleString('vi-VN')}₫`;
}

function getPricingSubline(room: {
  price2h?: number | null;
  price4h?: number | null;
  priceDaytime?: number | null;
  priceOvernight?: number | null;
  weekendMultiplier?: number | null;
}): string[] {
  const parts: string[] = [];
  if (room.price2h != null) parts.push(`2h: ${formatCompactVnd(room.price2h)}`);
  if (room.price4h != null) parts.push(`4h: ${formatCompactVnd(room.price4h)}`);
  if (room.priceDaytime != null) parts.push(`Ngày: ${formatCompactVnd(room.priceDaytime)}`);
  if (room.priceOvernight != null) parts.push(`Qua đêm: ${formatCompactVnd(room.priceOvernight)}`);
  if (room.weekendMultiplier != null && room.weekendMultiplier > 1) {
    const pct = Math.round((room.weekendMultiplier - 1) * 100);
    parts.push(`Cuối tuần +${pct}%`);
  }
  return parts;
}

export default async function RoomsPage() {
  const rooms = await prisma.room.findMany({
    include: {
      property: true
    },
    orderBy: {
      property: { name: 'asc' }
    }
  });

  const properties = await prisma.property.findMany({
    select: {
      id: true,
      name: true
    },
    orderBy: {
      name: 'asc'
    }
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Quản lý Phòng</h1>
        <AddRoomModal properties={properties} />
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 font-medium">Tên phòng</th>
                <th className="px-6 py-3 font-medium">Cơ sở</th>
                <th className="px-6 py-3 font-medium">Loại phòng</th>
                <th className="px-6 py-3 font-medium">Giá</th>
                <th className="px-6 py-3 font-medium">Sức chứa</th>
                <th className="px-6 py-3 font-medium">Trạng thái</th>
                <th className="px-6 py-3 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {rooms.map((r) => {
                const pricingParts = getPricingSubline(r);
                return (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 font-medium text-gray-900">{r.name}</td>
                  <td className="px-6 py-4 text-gray-500">{r.property.name}</td>
                  <td className="px-6 py-4 text-gray-500">
                    {r.roomType === 'STANDARD' ? 'Tiêu chuẩn' : r.roomType}
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-primary-gold">{r.price.toLocaleString('vi-VN')} ₫</div>
                    {pricingParts.length > 0 && (
                      <div className="text-xs text-gray-500 mt-0.5">
                        {pricingParts.join(' · ')}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-gray-500">{r.capacity} người</td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 text-xs rounded-full font-medium 
                      ${r.status === 'AVAILABLE' ? 'bg-green-100 text-green-800' : ''}
                      ${r.status === 'OCCUPIED' ? 'bg-blue-100 text-blue-800' : ''}
                      ${r.status === 'CLEANING' ? 'bg-amber-100 text-amber-800' : ''}
                      ${r.status === 'MAINTENANCE' ? 'bg-red-100 text-red-800' : ''}
                    `}>
                      {r.status === 'AVAILABLE' ? 'Đang trống' :
                       r.status === 'OCCUPIED' ? 'Đang ở' :
                       r.status === 'CLEANING' ? 'Đang dọn dẹp' :
                       r.status === 'MAINTENANCE' ? 'Bảo trì' : r.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <EditRoomModal room={r} properties={properties} />
                  </td>
                </tr>
                );
              })}
              {rooms.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-gray-500">Chưa có phòng nào.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
