'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  CheckCircle2,
  Clock,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { updateRoomStatus, type RoomStatus } from './actions';
import { formatVietnamDateTime } from '@/lib/booking';

export type HousekeepingBookingSummary = {
  id: string;
  checkIn: string;
  checkOut: string;
  status: string;
  bookingType: string;
  guestName: string;
};

export type HousekeepingRoomItem = {
  id: string;
  name: string;
  status: string;
  roomType: string;
  bedType: string | null;
  area: string | null;
  property: {
    id: string;
    name: string;
  };
  nextBooking: HousekeepingBookingSummary | null;
};

type StatusTab = 'CLEANING' | 'OCCUPIED' | 'AVAILABLE' | 'MAINTENANCE' | 'ALL';

type Props = {
  rooms: HousekeepingRoomItem[];
  properties: { id: string; name: string }[];
};

const STATUS_META: Record<
  RoomStatus,
  {
    label: string;
    badgeClass: string;
    cardBorderClass: string;
  }
> = {
  CLEANING: {
    label: 'Cần dọn',
    badgeClass: 'bg-red-100 text-red-800 border border-red-200',
    cardBorderClass: 'border-red-200',
  },
  OCCUPIED: {
    label: 'Đang ở',
    badgeClass: 'bg-blue-100 text-blue-800 border border-blue-200',
    cardBorderClass: 'border-blue-200',
  },
  AVAILABLE: {
    label: 'Sẵn sàng',
    badgeClass: 'bg-green-100 text-green-800 border border-green-200',
    cardBorderClass: 'border-green-200',
  },
  MAINTENANCE: {
    label: 'Bảo trì',
    badgeClass: 'bg-amber-100 text-amber-800 border border-amber-200',
    cardBorderClass: 'border-amber-200',
  },
};

function getBookingStatusLabel(status: string): string {
  switch (status) {
    case 'CHECKED_IN':
      return 'Đang lưu trú';
    case 'CONFIRMED':
      return 'Đã xác nhận';
    case 'PENDING':
      return 'Chờ xác nhận';
    default:
      return status;
  }
}

export default function HousekeepingClient({ rooms, properties }: Props) {
  const router = useRouter();
  const hasCleaning = rooms.some((r) => r.status === 'CLEANING');
  const [activeStatus, setActiveStatus] = useState<StatusTab>(
    hasCleaning ? 'CLEANING' : 'ALL'
  );
  const [selectedProperty, setSelectedProperty] = useState<string>('ALL');
  const [updatingRoomId, setUpdatingRoomId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const propertyScopedRooms = useMemo(() => {
    if (selectedProperty === 'ALL') return rooms;
    return rooms.filter((room) => room.property.id === selectedProperty);
  }, [rooms, selectedProperty]);

  const counts = useMemo(() => {
    const result = {
      CLEANING: 0,
      OCCUPIED: 0,
      AVAILABLE: 0,
      MAINTENANCE: 0,
      ALL: propertyScopedRooms.length,
    };
    for (const room of propertyScopedRooms) {
      if (room.status === 'CLEANING') result.CLEANING += 1;
      else if (room.status === 'OCCUPIED') result.OCCUPIED += 1;
      else if (room.status === 'AVAILABLE') result.AVAILABLE += 1;
      else if (room.status === 'MAINTENANCE') result.MAINTENANCE += 1;
    }
    return result;
  }, [propertyScopedRooms]);

  const visibleRooms = useMemo(() => {
    const filtered =
      activeStatus === 'ALL'
        ? propertyScopedRooms
        : propertyScopedRooms.filter((room) => room.status === activeStatus);

    return [...filtered].sort((a, b) => {
      // Prioritize rooms with upcoming bookings by earliest check-in when turnaround matters
      if (activeStatus === 'CLEANING') {
        const aTime = a.nextBooking ? Date.parse(a.nextBooking.checkIn) : Infinity;
        const bTime = b.nextBooking ? Date.parse(b.nextBooking.checkIn) : Infinity;
        if (aTime !== bTime) return aTime - bTime;
      }
      const propCmp = a.property.name.localeCompare(b.property.name, 'vi');
      if (propCmp !== 0) return propCmp;
      return a.name.localeCompare(b.name, 'vi');
    });
  }, [propertyScopedRooms, activeStatus]);

  const handleStatusUpdate = (
    room: HousekeepingRoomItem,
    targetStatus: RoomStatus,
    actionLabel: string
  ) => {
    setFeedback(null);
    setUpdatingRoomId(room.id);
    startTransition(async () => {
      try {
        const res = await updateRoomStatus(room.id, targetStatus);
        if (!res.success) {
          setFeedback({
            type: 'error',
            text: res.error || 'Không thể cập nhật trạng thái phòng.',
          });
          return;
        }
        setFeedback({
          type: 'success',
          text: `Đã cập nhật phòng ${room.name} (${actionLabel}).`,
        });
        router.refresh();
      } catch (err) {
        console.error(err);
        setFeedback({
          type: 'error',
          text: 'Có lỗi xảy ra khi cập nhật trạng thái phòng.',
        });
      } finally {
        setUpdatingRoomId(null);
      }
    });
  };

  const tabs: { key: StatusTab; label: string; count: number }[] = [
    { key: 'CLEANING', label: 'Cần dọn', count: counts.CLEANING },
    { key: 'OCCUPIED', label: 'Đang ở', count: counts.OCCUPIED },
    { key: 'AVAILABLE', label: 'Sẵn sàng', count: counts.AVAILABLE },
    { key: 'MAINTENANCE', label: 'Bảo trì', count: counts.MAINTENANCE },
    { key: 'ALL', label: 'Tất cả', count: counts.ALL },
  ];

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100"
            aria-label="Đóng thông báo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Status Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const isActive = activeStatus === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveStatus(tab.key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary-gold text-white shadow-sm'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : tab.key === 'CLEANING' && tab.count > 0
                        ? 'bg-red-100 text-red-800'
                        : 'bg-white text-gray-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Property Filter */}
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-gray-400 shrink-0" />
          <label htmlFor="housekeeping-property-filter" className="sr-only">
            Lọc theo cơ sở
          </label>
          <select
            id="housekeeping-property-filter"
            value={selectedProperty}
            onChange={(e) => setSelectedProperty(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:border-primary-gold focus:outline-none focus:ring-2 focus:ring-primary-gold/30 min-w-[200px]"
          >
            <option value="ALL">Tất cả cơ sở ({rooms.length})</option>
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Room Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {visibleRooms.length === 0 ? (
          <div className="col-span-full p-10 text-center bg-white rounded-lg border border-gray-200">
            {activeStatus === 'CLEANING' ? (
              <>
                <span className="text-4xl block mb-2">🎉</span>
                <h3 className="text-lg font-medium text-green-800">
                  Tuyệt vời!
                </h3>
                <p className="text-sm text-green-600 mt-1">
                  Hiện không có phòng nào cần dọn dẹp.
                </p>
              </>
            ) : (
              <>
                <h3 className="text-base font-medium text-gray-800">
                  Không có phòng nào phù hợp
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  Hãy thử chọn trạng thái hoặc cơ sở khác.
                </p>
              </>
            )}
          </div>
        ) : (
          visibleRooms.map((room) => {
            const statusKey = (
              room.status in STATUS_META ? room.status : 'AVAILABLE'
            ) as RoomStatus;
            const meta = STATUS_META[statusKey];
            const isBusy = isPending && updatingRoomId === room.id;
            const isUrgentTurnaround =
              room.status === 'CLEANING' && Boolean(room.nextBooking);

            return (
              <div
                key={room.id}
                className={`bg-white rounded-xl shadow-sm border ${meta.cardBorderClass} p-5 flex flex-col justify-between transition-shadow hover:shadow-md`}
              >
                <div>
                  {/* Header */}
                  <div className="flex justify-between items-start gap-3 mb-3">
                    <div>
                      <h3 className="text-lg font-bold text-gray-900">
                        {room.name}
                      </h3>
                      <p className="text-sm text-gray-500">
                        {room.property.name}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>

                  {/* Upcoming Booking Highlight */}
                  {room.nextBooking && (
                    <div
                      className={`mb-4 rounded-lg border px-3 py-2.5 text-xs ${
                        isUrgentTurnaround
                          ? 'border-amber-300 bg-amber-50 text-amber-950'
                          : 'border-sky-200 bg-sky-50/80 text-sky-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Khách kế tiếp:{' '}
                          {formatVietnamDateTime(
                            new Date(room.nextBooking.checkIn),
                            'vi'
                          )}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] opacity-85">
                        <span className="truncate">
                          {room.nextBooking.guestName}
                        </span>
                        <span className="shrink-0 font-medium">
                          {getBookingStatusLabel(room.nextBooking.status)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Room Details */}
                  <div className="text-sm text-gray-600 space-y-1 mb-5">
                    <p>
                      <span className="text-gray-400">Loại phòng:</span>{' '}
                      <span className="font-medium text-gray-800">
                        {room.roomType}
                      </span>
                    </p>
                    {room.bedType && (
                      <p>
                        <span className="text-gray-400">Loại giường:</span>{' '}
                        <span className="font-medium text-gray-800">
                          {room.bedType}
                        </span>
                      </p>
                    )}
                    {room.area && (
                      <p>
                        <span className="text-gray-400">Diện tích:</span>{' '}
                        <span className="font-medium text-gray-800">
                          {room.area}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {/* One-Tap Status Actions */}
                <div className="mt-auto pt-3.5 border-t border-gray-100 flex flex-wrap gap-2 justify-end">
                  {room.status === 'CLEANING' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleStatusUpdate(room, 'MAINTENANCE', 'Bảo trì')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 transition-colors"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        <span>Bảo trì</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleStatusUpdate(room, 'AVAILABLE', 'Đã dọn xong')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50 transition-colors shadow-sm"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isBusy ? 'Đang lưu...' : 'Đã dọn xong'}</span>
                      </button>
                    </>
                  )}

                  {room.status === 'MAINTENANCE' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleStatusUpdate(room, 'CLEANING', 'Cần dọn')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 transition-colors"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Cần dọn</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleStatusUpdate(room, 'AVAILABLE', 'Mở bán lại')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50 transition-colors shadow-sm"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isBusy ? 'Đang lưu...' : 'Mở bán lại'}</span>
                      </button>
                    </>
                  )}

                  {room.status === 'AVAILABLE' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleStatusUpdate(room, 'CLEANING', 'Cần dọn')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 transition-colors"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Cần dọn</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleStatusUpdate(room, 'MAINTENANCE', 'Bảo trì')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 transition-colors"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        <span>Bảo trì</span>
                      </button>
                    </>
                  )}

                  {room.status === 'OCCUPIED' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleStatusUpdate(room, 'CLEANING', 'Cần dọn')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 transition-colors"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Cần dọn</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleStatusUpdate(room, 'MAINTENANCE', 'Bảo trì')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 transition-colors"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        <span>Bảo trì</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleStatusUpdate(room, 'AVAILABLE', 'Mở bán lại')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-100 disabled:opacity-50 transition-colors"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Mở bán lại</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
