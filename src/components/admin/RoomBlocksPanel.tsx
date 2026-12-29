'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Plus,
  Unlock,
  Wrench,
} from 'lucide-react';
import { createRoomBlock, deleteRoomBlock } from '@/app/admin/deep.actions';
import {
  formatVietnamDateTime,
  getVietnamDateParts,
} from '@/lib/booking';

export interface RoomBlockItem {
  id: string;
  roomId: string;
  startAt: string;
  endAt: string;
  reason: string | null;
  createdAt: string;
  room: {
    id: string;
    name: string;
    property: {
      id: string;
      name: string;
    };
  };
}

export interface RoomBlockRoomOption {
  id: string;
  name: string;
  status: string;
  property: {
    id: string;
    name: string;
  };
}

export interface RoomBlocksPanelProps {
  blocks: RoomBlockItem[];
  rooms: RoomBlockRoomOption[];
  nowIso?: string;
}

function getDefaultVietnamDateTimeRange(baseIso?: string): {
  start: string;
  end: string;
} {
  const baseDate = baseIso ? new Date(baseIso) : new Date();
  const nextHour = new Date(baseDate.getTime() + 60 * 60 * 1000);
  const startParts = getVietnamDateParts(nextHour);
  const startStr = `${startParts.dateStr}T${String(startParts.hour).padStart(2, '0')}:00`;

  const endDate = new Date(nextHour.getTime() + 2 * 60 * 60 * 1000);
  const endParts = getVietnamDateParts(endDate);
  const endStr = `${endParts.dateStr}T${String(endParts.hour).padStart(2, '0')}:00`;

  return { start: startStr, end: endStr };
}

function formatBlockDuration(startIso: string, endIso: string): string {
  const mins = Math.max(
    0,
    Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000)
  );
  const days = Math.floor(mins / 1440);
  const rem = mins % 1440;
  const hours = Math.floor(rem / 60);
  const m = rem % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} ngày`);
  if (hours > 0) parts.push(`${hours} giờ`);
  if (m > 0) parts.push(`${m} phút`);
  return parts.length > 0 ? parts.join(' ') : '< 1 phút';
}

export default function RoomBlocksPanel({
  blocks,
  rooms,
  nowIso,
}: RoomBlocksPanelProps) {
  const router = useRouter();
  const [initialState] = useState(() => ({
    range: getDefaultVietnamDateTimeRange(nowIso),
    nowMs: nowIso ? new Date(nowIso).getTime() : Date.now(),
  }));

  const [roomId, setRoomId] = useState<string>(rooms[0]?.id ?? '');
  const [startAt, setStartAt] = useState<string>(initialState.range.start);
  const [endAt, setEndAt] = useState<string>(initialState.range.end);
  const [reason, setReason] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const roomsByProperty = useMemo(() => {
    const grouped = new Map<
      string,
      { propertyName: string; rooms: RoomBlockRoomOption[] }
    >();
    for (const room of rooms) {
      const existing = grouped.get(room.property.id);
      if (existing) {
        existing.rooms.push(room);
      } else {
        grouped.set(room.property.id, {
          propertyName: room.property.name,
          rooms: [room],
        });
      }
    }
    return Array.from(grouped.entries()).map(([propertyId, value]) => ({
      propertyId,
      propertyName: value.propertyName,
      rooms: value.rooms,
    }));
  }, [rooms]);

  const effectiveRoomId =
    rooms.some((r) => r.id === roomId) ? roomId : (rooms[0]?.id ?? '');

  async function handleCreateBlock(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    if (!effectiveRoomId) {
      setFeedback({
        type: 'error',
        message: 'Vui lòng chọn phòng cần khóa lịch.',
      });
      return;
    }

    if (!startAt || !endAt) {
      setFeedback({
        type: 'error',
        message: 'Vui lòng chọn đầy đủ thời gian bắt đầu và kết thúc.',
      });
      return;
    }

    if (endAt <= startAt) {
      setFeedback({
        type: 'error',
        message: 'Thời điểm kết thúc phải sau thời điểm bắt đầu.',
      });
      return;
    }

    const fd = new FormData();
    fd.set('roomId', effectiveRoomId);
    fd.set('startAt', startAt);
    fd.set('endAt', endAt);
    fd.set('reason', reason.trim());

    setSubmitting(true);
    try {
      const res = await createRoomBlock(fd);
      if (!res.success) {
        setFeedback({
          type: 'error',
          message: res.error || 'Không thể tạo khóa giờ cho phòng.',
        });
        return;
      }

      setReason('');
      setFeedback({
        type: 'success',
        message: 'Đã khóa khung giờ phòng thành công.',
      });
      router.refresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Đã xảy ra lỗi khi tạo khóa phòng.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteBlock(block: RoomBlockItem) {
    setUnlockingId(block.id);
    setFeedback(null);
    try {
      const res = await deleteRoomBlock(block.id);
      if (!res.success) {
        setFeedback({
          type: 'error',
          message: res.error || 'Không thể mở khóa phòng.',
        });
        return;
      }
      setFeedback({
        type: 'success',
        message: `Đã mở khóa phòng ${block.room.name}.`,
      });
      router.refresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Lỗi hệ thống khi mở khóa.',
      });
    } finally {
      setUnlockingId(null);
    }
  }

  const nowMs = nowIso ? new Date(nowIso).getTime() : initialState.nowMs;

  return (
    <section
      id="room-blocks"
      className="rounded-2xl border border-stone-200/90 bg-white shadow-xs overflow-hidden"
    >
      {/* Boutique Espresso Header */}
      <div className="bg-[#171310] px-5 py-4 text-[#FDFBF7] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#cba858]/20 text-[#cba858] ring-1 ring-[#cba858]/30">
            <Wrench className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-heading font-semibold text-[#FDFBF7]">
              Khóa phòng bảo trì / chặn giờ thủ công
            </h2>
            <p className="text-xs text-[#FDFBF7]/65">
              Chặn nhận khách theo khung giờ cụ thể (giờ Việt Nam) mà không cần
              đóng cả phòng
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cba858]/40 bg-[#cba858]/15 px-3 py-1 text-xs font-semibold text-[#e3c882] tabular-nums">
          <Lock className="h-3.5 w-3.5" />
          <span>{blocks.length} khung giờ đang khóa</span>
        </span>
      </div>

      {/* Quick Create Block Form */}
      <form
        onSubmit={handleCreateBlock}
        className="border-b border-stone-200/80 bg-[#FDFBF7] p-4 sm:p-5 space-y-3"
      >
        {feedback && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3">
            <label
              htmlFor="block-room"
              className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1"
            >
              Phòng <span className="text-rose-500">*</span>
            </label>
            <select
              id="block-room"
              value={effectiveRoomId}
              onChange={(e) => setRoomId(e.target.value)}
              disabled={rooms.length === 0}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs sm:text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
            >
              {roomsByProperty.map((group) => (
                <optgroup key={group.propertyId} label={group.propertyName}>
                  {group.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </optgroup>
              ))}
              {rooms.length === 0 && (
                <option value="">Không có phòng hoạt động</option>
              )}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="block-start"
              className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1"
            >
              Bắt đầu (Giờ VN) <span className="text-rose-500">*</span>
            </label>
            <input
              id="block-start"
              type="datetime-local"
              required
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs sm:text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
            />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="block-end"
              className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1"
            >
              Kết thúc (Giờ VN) <span className="text-rose-500">*</span>
            </label>
            <input
              id="block-end"
              type="datetime-local"
              required
              min={startAt}
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs sm:text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
            />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="block-reason"
              className="block text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1"
            >
              Lý do khóa
            </label>
            <div className="flex items-center gap-2">
              <input
                id="block-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="VD: Sửa điều hòa"
                className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs sm:text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
              />
              <button
                type="submit"
                disabled={submitting || rooms.length === 0}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#cba858] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#171310] hover:bg-[#d8b86a] transition-colors disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>Khóa</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Upcoming Room Blocks List */}
      {blocks.length === 0 ? (
        <div className="px-6 py-8 text-center text-stone-500">
          <p className="text-sm font-medium text-stone-700">
            Hiện không có khung giờ khóa bảo trì nào
          </p>
          <p className="text-xs text-stone-500 mt-0.5">
            Sử dụng biểu mẫu phía trên để chặn nhanh khung giờ sửa chữa hoặc giữ
            phòng nội bộ.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-stone-100">
          {blocks.map((block) => {
            const startObj = new Date(block.startAt);
            const endObj = new Date(block.endAt);
            const isActiveNow =
              startObj.getTime() <= nowMs && endObj.getTime() > nowMs;
            const isUnlocking = unlockingId === block.id;

            return (
              <div
                key={block.id}
                className="px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FDFBF7]/70 transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-[#171310]">
                      {block.room.name}
                    </span>
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                      {block.room.property.name}
                    </span>
                    {isActiveNow ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                        <Lock className="h-3 w-3" />
                        Đang khóa
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <Clock className="h-3 w-3" />
                        Sắp khóa
                      </span>
                    )}
                    <span className="text-[11px] font-medium text-stone-500">
                      ({formatBlockDuration(block.startAt, block.endAt)})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600">
                    <span className="font-mono font-medium text-[#171310]">
                      {formatVietnamDateTime(startObj)} →{' '}
                      {formatVietnamDateTime(endObj)}
                    </span>
                    <span className="text-stone-300">•</span>
                    <span className="text-stone-600">
                      {block.reason?.trim() || 'Khóa phòng thủ công'}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center justify-end">
                  <button
                    type="button"
                    disabled={isUnlocking}
                    onClick={() => handleDeleteBlock(block)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#cba858]/50 bg-[#FDFBF7] px-3 py-1.5 text-xs font-semibold text-[#7c6122] hover:bg-[#171310] hover:text-[#e3c882] hover:border-[#171310] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isUnlocking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Unlock className="h-3.5 w-3.5" />
                    )}
                    <span>Mở khóa</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
