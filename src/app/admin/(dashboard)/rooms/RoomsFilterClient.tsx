'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import {
  BedDouble,
  Clock,
  Globe,
  EyeOff,
  CalendarCheck2,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import EditRoomModal from './EditRoomModal';
import RoomImagesModal from '@/components/admin/RoomImagesModal';
import RoomPricingMatrixModal, {
  RoomRowControls,
  type PricingComboItem,
  type RoomPricingOverrideItem,
} from '@/components/admin/RoomPricingMatrixModal';

export type PropertyOption = {
  id: string;
  name: string;
};

export type SerializedRoomItem = {
  id: string;
  propertyId: string;
  propertyName: string;
  name: string;
  roomType: string;
  price: number;
  price2h: number | null;
  price4h: number | null;
  priceDaytime: number | null;
  priceOvernight: number | null;
  weekendMultiplier: number | null;
  hourlyRate: number | null;
  weekendHourlyRate: number | null;
  cleaningBufferMinutes: number | null;
  capacity: number;
  description: string;
  status: string;
  images: string[];
  area: string | null;
  bedType: string | null;
  amenities: unknown;
  allowOnlineBooking: boolean;
  bookingCount: number;
  comboOverrides: RoomPricingOverrideItem[];
};

type StatusFilter = 'ALL' | 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'MAINTENANCE';

const STATUS_OPTIONS: { key: StatusFilter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả trạng thái' },
  { key: 'AVAILABLE', label: 'Đang trống' },
  { key: 'OCCUPIED', label: 'Đang ở' },
  { key: 'CLEANING', label: 'Đang dọn dẹp' },
  { key: 'MAINTENANCE', label: 'Bảo trì' },
];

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

type Props = {
  rooms: SerializedRoomItem[];
  properties: PropertyOption[];
  combos: PricingComboItem[];
  defaultCleaningBufferMinutes: number;
};

export default function RoomsFilterClient({
  rooms,
  properties,
  combos,
  defaultCleaningBufferMinutes,
}: Props) {
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('ALL');

  const orderedRoomIds = useMemo(() => rooms.map((r) => r.id), [rooms]);

  const propertyRoomCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rooms) {
      map.set(r.propertyId, (map.get(r.propertyId) ?? 0) + 1);
    }
    return map;
  }, [rooms]);

  const propertyFilteredRooms = useMemo(() => {
    if (selectedPropertyId === 'ALL') return rooms;
    return rooms.filter((r) => r.propertyId === selectedPropertyId);
  }, [rooms, selectedPropertyId]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      ALL: propertyFilteredRooms.length,
      AVAILABLE: 0,
      OCCUPIED: 0,
      CLEANING: 0,
      MAINTENANCE: 0,
    };
    for (const r of propertyFilteredRooms) {
      if (
        r.status === 'AVAILABLE' ||
        r.status === 'OCCUPIED' ||
        r.status === 'CLEANING' ||
        r.status === 'MAINTENANCE'
      ) {
        counts[r.status] += 1;
      }
    }
    return counts;
  }, [propertyFilteredRooms]);

  const visibleRooms = useMemo(() => {
    if (selectedStatus === 'ALL') return propertyFilteredRooms;
    return propertyFilteredRooms.filter((r) => r.status === selectedStatus);
  }, [propertyFilteredRooms, selectedStatus]);

  const isFiltered =
    selectedPropertyId !== 'ALL' || selectedStatus !== 'ALL';

  return (
    <div className="space-y-4">
      {/* Property & Status Filter Bar */}
      <div className="rounded-2xl border border-[#e8dfd0] bg-white p-4 shadow-xs space-y-3">
        {/* Property Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">
            Cơ sở:
          </span>
          <button
            type="button"
            onClick={() => setSelectedPropertyId('ALL')}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              selectedPropertyId === 'ALL'
                ? 'border-[#171310] bg-[#171310] text-[#cba858]'
                : 'border-[#e8dfd0] bg-[#FDFBF7] text-[#171310] hover:border-[#cba858]'
            }`}
          >
            <span>Tất cả</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                selectedPropertyId === 'ALL'
                  ? 'bg-[#cba858]/20 text-[#e8cf8f]'
                  : 'bg-[#e8dfd0]/70 text-stone-700'
              }`}
            >
              {rooms.length}
            </span>
          </button>

          {properties.map((prop) => {
            const count = propertyRoomCounts.get(prop.id) ?? 0;
            const isActive = selectedPropertyId === prop.id;
            return (
              <button
                key={prop.id}
                type="button"
                onClick={() => setSelectedPropertyId(prop.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#171310] bg-[#171310] text-[#cba858]'
                    : 'border-[#e8dfd0] bg-[#FDFBF7] text-[#171310] hover:border-[#cba858]'
                }`}
              >
                <span>{prop.name}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    isActive
                      ? 'bg-[#cba858]/20 text-[#e8cf8f]'
                      : 'bg-[#e8dfd0]/70 text-stone-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Status Quick Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e8dfd0]/70 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">
              Trạng thái:
            </span>
            {STATUS_OPTIONS.map((opt) => {
              const isActive = selectedStatus === opt.key;
              const count = statusCounts[opt.key];
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSelectedStatus(opt.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#cba858] bg-[#cba858]/20 font-semibold text-[#171310]'
                      : 'border-[#e8dfd0] bg-white text-stone-600 hover:border-[#cba858]/60 hover:text-[#171310]'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className="text-[11px] text-stone-500 tabular-nums">
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-stone-500">
            <span>
              Hiển thị{' '}
              <strong className="text-[#171310] tabular-nums">
                {visibleRooms.length}
              </strong>{' '}
              / {rooms.length} phòng
            </span>
            {isFiltered && (
              <button
                type="button"
                onClick={() => {
                  setSelectedPropertyId('ALL');
                  setSelectedStatus('ALL');
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#e8dfd0] bg-[#FDFBF7] px-2 py-1 text-xs font-medium text-[#8c6f2b] hover:border-[#cba858] hover:text-[#171310] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Đặt lại
              </button>
            )}
          </div>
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
              {visibleRooms.map((r, index) => {
                const pricingParts = getPricingSubline(r);
                const coverUrl = r.images[0] || null;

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
                              {r.bookingCount} đơn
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
                        {r.propertyName}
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
                            combos={combos}
                            overrides={r.comboOverrides}
                            defaultCleaningBufferMinutes={
                              defaultCleaningBufferMinutes
                            }
                          />

                          <RoomImagesModal
                            roomId={r.id}
                            roomName={r.name}
                            initialImages={r.images}
                          />

                          <div className="inline-flex items-center rounded-lg border border-[#e8dfd0] bg-white px-2.5 py-1 hover:border-[#cba858]">
                            <EditRoomModal room={r} properties={properties} />
                          </div>
                        </div>

                        <RoomRowControls
                          roomId={r.id}
                          roomName={r.name}
                          allowOnlineBooking={r.allowOnlineBooking}
                          bookingCount={r.bookingCount}
                          orderedRoomIds={isFiltered ? [] : orderedRoomIds}
                          index={index}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}

              {visibleRooms.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-12 text-center text-stone-500"
                  >
                    {rooms.length === 0
                      ? 'Chưa có phòng nào. Nhấn "+ Thêm phòng" để tạo phòng đầu tiên.'
                      : 'Không có phòng nào phù hợp với bộ lọc hiện tại.'}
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
