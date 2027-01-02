import React from 'react';
import { prisma } from '@/lib/prisma';
import { getSiteSettings } from '@/lib/settings';
import AddRoomModal from './AddRoomModal';
import RoomsFilterClient, {
  type SerializedRoomItem,
} from './RoomsFilterClient';

export const dynamic = 'force-dynamic';

export default async function RoomsPage() {
  const [rooms, pricingCombos, properties, siteSettings] = await Promise.all([
    prisma.room.findMany({
      include: {
        property: {
          select: {
            id: true,
            name: true,
          },
        },
        comboOverrides: {
          select: {
            comboId: true,
            weekdayPrice: true,
            weekendPrice: true,
          },
        },
        _count: {
          select: {
            bookings: true,
          },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),
    prisma.pricingCombo.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),
    prisma.property.findMany({
      select: {
        id: true,
        name: true,
      },
      orderBy: {
        name: 'asc',
      },
    }),
    getSiteSettings(),
  ]);

  const onlineCount = rooms.filter((r) => r.allowOnlineBooking).length;
  const customizedMatrixCount = rooms.filter(
    (r) => r.comboOverrides.length > 0
  ).length;
  const totalPhotos = rooms.reduce((sum, r) => sum + r.images.length, 0);

  const serializedCombos = pricingCombos.map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    nameEn: c.nameEn,
    kind: c.kind,
    durationMinutes: c.durationMinutes,
    startTime: c.startTime,
    endTime: c.endTime,
    crossDay: c.crossDay,
    weekdayMultiplier: c.weekdayMultiplier,
    weekendMultiplier: c.weekendMultiplier,
    defaultWeekdayPrice: c.defaultWeekdayPrice,
    defaultWeekendPrice: c.defaultWeekendPrice,
    propertyId: c.propertyId,
    roomType: c.roomType,
    roomId: c.roomId,
  }));

  const serializedRooms: SerializedRoomItem[] = rooms.map((r) => ({
    id: r.id,
    propertyId: r.propertyId,
    propertyName: r.property.name,
    name: r.name,
    roomType: r.roomType,
    price: r.price,
    price2h: r.price2h,
    price4h: r.price4h,
    priceDaytime: r.priceDaytime,
    priceOvernight: r.priceOvernight,
    weekendMultiplier: r.weekendMultiplier,
    hourlyRate: r.hourlyRate,
    weekendHourlyRate: r.weekendHourlyRate,
    cleaningBufferMinutes: r.cleaningBufferMinutes,
    capacity: r.capacity,
    description: r.description,
    status: r.status,
    images: r.images,
    area: r.area,
    bedType: r.bedType,
    amenities: r.amenities,
    allowOnlineBooking: r.allowOnlineBooking,
    bookingCount: r._count.bookings,
    comboOverrides: r.comboOverrides.map((ov) => ({
      comboId: ov.comboId,
      weekdayPrice: ov.weekdayPrice,
      weekendPrice: ov.weekendPrice,
    })),
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#a68536]">
            Quản trị sản phẩm lưu trú
          </p>
          <h1 className="mt-0.5 font-heading text-2xl font-bold text-[#171310]">
            Quản lý Phòng &amp; Bảng giá
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Cấu hình ma trận giá theo gói, thư viện ảnh bìa, trạng thái đặt
            online và thứ tự hiển thị.
          </p>
        </div>
        <AddRoomModal properties={properties} />
      </div>

      {/* Warm-Luxury Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#cba858]/25 bg-white px-4 py-3.5 shadow-xs">
          <span className="text-xs font-medium text-stone-500">
            Tổng số phòng
          </span>
          <p className="mt-1 text-xl font-bold text-[#171310] tabular-nums">
            {rooms.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#cba858]/25 bg-white px-4 py-3.5 shadow-xs">
          <span className="text-xs font-medium text-stone-500">
            Mở đặt online
          </span>
          <p className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
            {onlineCount}
            <span className="ml-1 text-xs font-normal text-stone-400">
              / {rooms.length}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-[#cba858]/25 bg-white px-4 py-3.5 shadow-xs">
          <span className="text-xs font-medium text-stone-500">
            Có bảng giá riêng
          </span>
          <p className="mt-1 text-xl font-bold text-[#8c6f2b] tabular-nums">
            {customizedMatrixCount}
            <span className="ml-1 text-xs font-normal text-stone-400">
              ({pricingCombos.length} gói active)
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-[#cba858]/25 bg-white px-4 py-3.5 shadow-xs">
          <span className="text-xs font-medium text-stone-500">
            Tổng ảnh phòng
          </span>
          <p className="mt-1 text-xl font-bold text-[#171310] tabular-nums">
            {totalPhotos}
          </p>
        </div>
      </div>

      {/* Filter Chips + Rooms Table */}
      <RoomsFilterClient
        rooms={serializedRooms}
        properties={properties}
        combos={serializedCombos}
        defaultCleaningBufferMinutes={siteSettings.cleaningBufferMinutes}
      />
    </div>
  );
}
