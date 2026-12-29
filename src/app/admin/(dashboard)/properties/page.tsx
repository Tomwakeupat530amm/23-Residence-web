import { prisma } from '@/lib/prisma';
import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Building2, ExternalLink } from 'lucide-react';
import AddPropertyModal from './AddPropertyModal';

export default async function PropertiesPage() {
  const properties = await prisma.property.findMany({
    include: {
      rooms: true,
    },
    orderBy: {
      name: 'asc',
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Cơ sở</h1>
          <p className="text-sm text-gray-500 mt-1">
            Tổng cộng {properties.length} cơ sở lưu trú
          </p>
        </div>
        <AddPropertyModal />
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 font-medium">Cơ sở</th>
                <th className="px-6 py-3 font-medium">Địa chỉ</th>
                <th className="px-6 py-3 font-medium">Phòng</th>
                <th className="px-6 py-3 font-medium">Trạng thái</th>
                <th className="px-6 py-3 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {properties.map((p) => {
                const totalRooms = p.rooms.length;
                const availableCount = p.rooms.filter(
                  (r) => r.status === 'AVAILABLE'
                ).length;
                const occupiedCount = p.rooms.filter(
                  (r) => r.status === 'OCCUPIED'
                ).length;
                const cleaningCount = p.rooms.filter(
                  (r) => r.status === 'CLEANING'
                ).length;
                const maintenanceCount = p.rooms.filter(
                  (r) => r.status === 'MAINTENANCE'
                ).length;

                return (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {p.coverImage ? (
                          <div className="relative w-16 h-12 rounded-md overflow-hidden border border-gray-200 bg-gray-100 shrink-0">
                            <Image
                              src={p.coverImage}
                              alt={p.name}
                              fill
                              sizes="64px"
                              className="object-cover"
                            />
                          </div>
                        ) : (
                          <div
                            className="w-16 h-12 rounded-md border border-gray-200 bg-gray-100 flex items-center justify-center text-gray-400 shrink-0"
                            aria-label="Chưa có ảnh bìa"
                          >
                            <Building2 className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-gray-900">
                            {p.name}
                          </div>
                          {p.nameEn && (
                            <div className="text-xs text-gray-400 truncate">
                              {p.nameEn}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-gray-500">{p.address}</td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900">
                        {totalRooms} phòng
                      </div>
                      {totalRooms > 0 ? (
                        <div className="flex flex-wrap gap-1.5 mt-1 text-xs">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {availableCount} sẵn sàng
                          </span>
                          {occupiedCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                              {occupiedCount} đang ở
                            </span>
                          )}
                          {cleaningCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                              {cleaningCount} đang dọn
                            </span>
                          )}
                          {maintenanceCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                              {maintenanceCount} bảo trì
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs text-gray-400 mt-0.5">
                          Chưa có phòng
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2 py-1 text-xs rounded-full font-medium ${
                          p.status === 'ACTIVE'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-gray-100 text-gray-800'
                        }`}
                      >
                        {p.status === 'ACTIVE'
                          ? 'Đang hoạt động'
                          : 'Ngưng hoạt động'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <Link
                          href={`/search?location=${encodeURIComponent(p.slug)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-gray-600 hover:text-gray-900 text-sm font-medium"
                        >
                          <span>Xem trên web</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                        <Link
                          href={`/admin/properties/${p.id}`}
                          className="text-primary-gold hover:underline text-sm font-medium"
                        >
                          Sửa
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {properties.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-8 text-center text-gray-500"
                  >
                    Chưa có cơ sở nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
