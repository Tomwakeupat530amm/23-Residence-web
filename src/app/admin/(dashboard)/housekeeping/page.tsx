import React from 'react';
import { prisma } from '@/lib/prisma';
import HousekeepingRowActions from './HousekeepingRowActions';

export const dynamic = 'force-dynamic';

export default async function HousekeepingPage() {
  const roomsToClean = await prisma.room.findMany({
    where: { status: 'CLEANING' },
    include: { property: true },
    orderBy: { name: 'asc' },
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-heading text-text-dark uppercase tracking-wider">
          Phân hệ Buồng phòng
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {roomsToClean.length === 0 ? (
          <div className="col-span-full p-8 text-center bg-green-50 rounded-lg border border-green-200">
            <span className="text-4xl block mb-2">🎉</span>
            <h3 className="text-lg font-medium text-green-800">Tuyệt vời!</h3>
            <p className="text-green-600">Hiện không có phòng nào cần dọn dẹp.</p>
          </div>
        ) : (
          roomsToClean.map((room) => (
            <div key={room.id} className="bg-white rounded-lg shadow-sm border border-red-200 p-5 flex flex-col">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-xl font-bold text-gray-900">{room.name}</h3>
                  <p className="text-sm text-gray-500">{room.property.name}</p>
                </div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                  Cần dọn dẹp
                </span>
              </div>
              
              <div className="text-sm text-gray-600 mb-6 flex-1">
                <p><strong>Loại phòng:</strong> {room.roomType}</p>
                {room.bedType && <p><strong>Loại giường:</strong> {room.bedType}</p>}
              </div>

              <div className="mt-auto pt-4 border-t border-gray-100 flex justify-end">
                <HousekeepingRowActions roomId={room.id} />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
