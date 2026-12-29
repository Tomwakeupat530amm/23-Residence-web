import React from 'react';
import Image from 'next/image';
import {
  BedDouble,
  Clock,
  Globe,
  EyeOff,
  CalendarCheck2,
  Sparkles,
} from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getSiteSettings } from '@/lib/settings';
import AddRoomModal from './AddRoomModal';
import EditRoomModal from './EditRoomModal';
import RoomImagesModal from '@/components/admin/RoomImagesModal';
import RoomPricingMatrixModal, {
  RoomRowControls,
} from '@/components/admin/RoomPricingMatrixModal';

export const dynamic = 'force-dynamic';

function formatCompactVnd(amount: number): string {
  if (amount >= 1000 && amount % 1000 === 0) {
    return `${(amount / 1000).toLocaleString('vi-VN')}k`;
  }
  return `${Math.round(amount).toLocaleString('vi-VN')}₫`;
}

function getPricingSubline(room: {
  price2h?: number | null;
  price4h?: number | null;
  priceDaytime?: number | null;
  priceOvernight?: number | null;
  weekendMultiplier?: number | null;
  hourlyRate?: number | null;
  weekendHourlyRate?: number | null;
}): string[] {
  const parts: string[] = [];
  if (room.price2h != null) parts.push(`2h: ${formatCompactVnd(room.price2h)}`);
  if (room.price4h != null) parts.push(`4h: ${formatCompactVnd(room.price4h)}`);
  if (room.priceDaytime != null)
    parts.push(`Ngày: ${formatCompactVnd(room.priceDaytime)}`);
  if (room.priceOvernight != null)
    parts.push(`Qua đêm: ${formatCompactVnd(room.priceOvernight)}`);
  if (room.hourlyRate != null)
    parts.push(`Giờ lẻ: ${formatCompactVnd(room.hourlyRate)}`);
  if (room.weekendHourlyRate != null)
    parts.push(`Giờ CT: ${formatCompactVnd(room.weekendHourlyRate)}`);
  if (room.weekendMultiplier != null && room.weekendMultiplier > 1) {
    const pct = Math.round((room.weekendMultiplier - 1) * 100);
    parts.push(`Cuối tuần +${pct}%`);
  }
  return parts;
}

function getRoomTypeLabel(roomType: string): string {
  switch (roomType) {
    case 'STANDARD':
      return 'Tiêu chuẩn';
    case 'DELUXE':
      return 'Deluxe';
    case 'SUITE':
      return 'Suite';
    case 'STUDIO':
      return 'Studio';
    default:
      return roomType;
  }
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'AVAILABLE':
      return (
        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
          Đang trống
        </span>
      );
    case 'OCCUPIED':
      return (
        <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800">
          Đang ở
        </span>
      );
    case 'CLEANING':
      return (
        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
          Đang dọn dẹp
        </span>
      );
    case 'MAINTENANCE':
      return (
        <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-800">
          Bảo trì
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
          {status}
        </span>
      );
  }
}

export default async function RoomsPage() {
  const [rooms, pricingCombos, properties, siteSettings] = await Promise.all([
    prisma.room.findMany({
      include: {
        property: true,
        comboOverrides: true,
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

  const orderedRoomIds = rooms.map((r) => r.id);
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
          <span className="text-xs font-medium text-stone-500">Tổng số phòng</span>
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

      {/* Main Rooms Table */}
      <div className="overflow-hidden rounded-2xl border border-[#cba858]/30 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#cba858]/30 bg-[#171310] text-[11px] font-semibold uppercase tracking-[0.12em] text-[#e8cf8f]">
              <tr>
                <th className="px-5 py-3.5">Phòng</th>
                <th className="px-5 py-3.5">Cơ sở</th>
                <th className="px-5 py-3.5">Bảng giá &amp; Đệm dọn</th>
                <th className="px-5 py-3.5">Sức chứa</th>
                <th className="px-5 py-3.5">Trạng thái</th>
                <th className="px-5 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200/80">
              {rooms.map((r, index) => {
                const pricingParts = getPricingSubline(r);
                const coverUrl = r.images[0] || null;
                const serializedOverrides = r.comboOverrides.map((ov) => ({
                  comboId: ov.comboId,
                  weekdayPrice: ov.weekdayPrice,
                  weekendPrice: ov.weekendPrice,
                }));

                return (
                  <tr
                    key={r.id}
                    className={`transition-colors hover:bg-[#FDFBF7] ${
                      !r.allowOnlineBooking ? 'bg-stone-50/70' : ''
                    }`}
                  >
                    {/* Room Thumbnail + Identity */}
                    <td className="px-5 py-4 align-top">
                      <div className="flex items-start gap-3">
                        {coverUrl ? (
                          <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-[#cba858]/35 bg-stone-100">
                            <Image
                              src={coverUrl}
                              alt={r.name}
                              fill
                              sizes="64px"
                              className="object-cover"
                            />
                          </div>
                        ) : (
                          <div
                            className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-[#FDFBF7] text-stone-400"
                            aria-label="Chưa có ảnh"
                          >
                            <BedDouble className="h-5 w-5" />
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#171310]">
                              {r.name}
                            </span>
                            <span className="rounded-md bg-[#FDFBF7] px-1.5 py-0.5 text-[11px] font-medium text-stone-600 ring-1 ring-stone-200">
                              {getRoomTypeLabel(r.roomType)}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-500">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <CalendarCheck2 className="h-3 w-3 text-[#a68536]" />
                              {r._count.bookings} đơn
                            </span>
                            {r.area && <span>• {r.area}</span>}
                            {r.allowOnlineBooking ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <Globe className="h-3 w-3" />
                                Online
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-stone-400">
                                <EyeOff className="h-3 w-3" />
                                Ẩn web
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Property */}
                    <td className="px-5 py-4 align-top text-stone-600">
                      <span className="font-medium text-[#171310]">
                        {r.property.name}
                      </span>
                    </td>

                    {/* Pricing Summary */}
                    <td className="px-5 py-4 align-top">
                      <div className="font-semibold text-[#8c6f2b] tabular-nums">
                        {r.price.toLocaleString('vi-VN')} ₫
                        <span className="ml-1 text-xs font-normal text-stone-400">
                          /đêm
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {r.comboOverrides.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#cba858]/40 bg-[#cba858]/15 px-2 py-0.5 text-[11px] font-medium text-[#8c6f2b]">
                            <Sparkles className="h-3 w-3" />
                            {r.comboOverrides.length} gói giá riêng
                          </span>
                        )}
                        {r.cleaningBufferMinutes != null && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-[#FDFBF7] px-2 py-0.5 text-[11px] font-medium text-stone-600">
                            <Clock className="h-3 w-3 text-[#a68536]" />
                            Dọn {r.cleaningBufferMinutes}p
                          </span>
                        )}
                      </div>

                      {pricingParts.length > 0 && (
                        <div className="mt-1 text-xs text-stone-500">
                          {pricingParts.join(' · ')}
                        </div>
                      )}
                    </td>

                    {/* Capacity */}
                    <td className="px-5 py-4 align-top text-stone-600 tabular-nums whitespace-nowrap">
                      {r.capacity} người
                    </td>

                    {/* Status */}
                    <td className="px-5 py-4 align-top whitespace-nowrap">
                      {getStatusBadge(r.status)}
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4 align-top text-right">
                      <div className="flex flex-col items-end gap-2">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <RoomPricingMatrixModal
                            room={{
                              id: r.id,
                              name: r.name,
                              propertyId: r.propertyId,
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
                            }}
                            combos={serializedCombos}
                            overrides={serializedOverrides}
                            defaultCleaningBufferMinutes={
                              siteSettings.cleaningBufferMinutes
                            }
                          />

                          <RoomImagesModal
                            roomId={r.id}
                            roomName={r.name}
                            initialImages={r.images}
                          />

                          <div className="inline-flex items-center rounded-lg border border-stone-200 bg-white px-2.5 py-1 hover:border-[#cba858]">
                            <EditRoomModal room={r} properties={properties} />
                          </div>
                        </div>

                        <RoomRowControls
                          roomId={r.id}
                          roomName={r.name}
                          allowOnlineBooking={r.allowOnlineBooking}
                          bookingCount={r._count.bookings}
                          orderedRoomIds={orderedRoomIds}
                          index={index}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}

              {rooms.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-12 text-center text-stone-500"
                  >
                    Chưa có phòng nào. Nhấn &ldquo;+ Thêm phòng&rdquo; để tạo
                    phòng đầu tiên.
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
