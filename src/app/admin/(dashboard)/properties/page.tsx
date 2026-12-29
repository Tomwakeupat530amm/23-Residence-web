import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Building2, ExternalLink, CalendarCheck2, BedDouble } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import AddPropertyModal from './AddPropertyModal';
import PropertyDeleteButton from '@/components/admin/PropertyDeleteButton';

export const dynamic = 'force-dynamic';

export default async function PropertiesPage() {
  const properties = await prisma.property.findMany({
    include: {
      rooms: {
        select: {
          id: true,
          status: true,
          _count: {
            select: {
              bookings: true,
            },
          },
        },
      },
      _count: {
        select: {
          rooms: true,
        },
      },
    },
    orderBy: {
      name: 'asc',
    },
  });

  const totalRoomsAll = properties.reduce((sum, p) => sum + p._count.rooms, 0);
  const totalBookingsAll = properties.reduce(
    (sum, p) => sum + p.rooms.reduce((rSum, r) => rSum + r._count.bookings, 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#a68536]">
            Hệ thống lưu trú
          </p>
          <h1 className="mt-0.5 font-heading text-2xl font-bold text-[#171310]">
            Quản lý Cơ sở
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Tổng cộng {properties.length} cơ sở · {totalRoomsAll} phòng ·{' '}
            {totalBookingsAll} đơn đặt phòng
          </p>
        </div>
        <AddPropertyModal />
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#cba858]/30 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#cba858]/30 bg-[#171310] text-[11px] font-semibold uppercase tracking-[0.12em] text-[#e8cf8f]">
              <tr>
                <th className="px-6 py-3.5">Cơ sở</th>
                <th className="px-6 py-3.5">Địa chỉ</th>
                <th className="px-6 py-3.5">Phòng &amp; Đặt phòng</th>
                <th className="px-6 py-3.5">Trạng thái</th>
                <th className="px-6 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200/80">
              {properties.map((p) => {
                const totalRooms = p._count.rooms;
                const totalBookings = p.rooms.reduce(
                  (sum, r) => sum + r._count.bookings,
                  0
                );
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
                  <tr
                    key={p.id}
                    className="transition-colors hover:bg-[#FDFBF7]"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {p.coverImage ? (
                          <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-[#cba858]/35 bg-stone-100">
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
                            className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-[#FDFBF7] text-stone-400"
                            aria-label="Chưa có ảnh bìa"
                          >
                            <Building2 className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-[#171310]">
                            {p.name}
                          </div>
                          {p.nameEn && (
                            <div className="truncate text-xs text-stone-400">
                              {p.nameEn}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-stone-600">{p.address}</td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#171310] tabular-nums">
                          <BedDouble className="h-3.5 w-3.5 text-[#a68536]" />
                          {totalRooms} phòng
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#cba858]/35 bg-[#FDFBF7] px-2 py-0.5 text-xs font-medium text-[#8c6f2b] tabular-nums">
                          <CalendarCheck2 className="h-3 w-3" />
                          {totalBookings} đơn đặt
                        </span>
                      </div>

                      {totalRooms > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700">
                            {availableCount} sẵn sàng
                          </span>
                          {occupiedCount > 0 && (
                            <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-700">
                              {occupiedCount} đang ở
                            </span>
                          )}
                          {cleaningCount > 0 && (
                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700">
                              {cleaningCount} đang dọn
                            </span>
                          )}
                          {maintenanceCount > 0 && (
                            <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-rose-700">
                              {maintenanceCount} bảo trì
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="mt-0.5 text-xs text-stone-400">
                          Chưa có phòng
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          p.status === 'ACTIVE'
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border border-stone-200 bg-stone-100 text-stone-700'
                        }`}
                      >
                        {p.status === 'ACTIVE'
                          ? 'Đang hoạt động'
                          : 'Ngưng hoạt động'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`/search?location=${encodeURIComponent(p.slug)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-600 transition-colors hover:border-[#cba858] hover:text-[#171310]"
                        >
                          <span>Xem trên web</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                          href={`/admin/properties/${p.id}`}
                          className="inline-flex items-center rounded-lg border border-[#cba858]/50 bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#8c6f2b] transition-colors hover:bg-[#171310] hover:text-[#cba858]"
                        >
                          Sửa
                        </Link>
                        <PropertyDeleteButton
                          propertyId={p.id}
                          propertyName={p.name}
                          roomCount={totalRooms}
                          bookingCount={totalBookings}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {properties.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-12 text-center text-stone-500"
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
