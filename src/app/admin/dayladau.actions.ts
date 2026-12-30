'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { buildActiveBookingOverlapWhere } from '@/lib/booking';
import { syncDayladauToDb, type DayladauSyncSummary } from '@/lib/dayladau';

const ALLOWED_BOOKING_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'CHECKED_IN',
  'CHECKED_OUT',
  'CANCELLED',
  'NO_SHOW',
] as const;

const ALLOWED_PAYMENT_STATUSES = ['UNPAID', 'PARTIAL', 'PAID'] as const;

const STATUSES_CLEARING_EXPIRY = new Set([
  'CONFIRMED',
  'CHECKED_IN',
  'CHECKED_OUT',
]);

class ActionValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ActionValidationError';
  }
}

function isSerializationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === 'P2034' || code === '40001';
}

function sanitizeErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ActionValidationError) {
    return error.message;
  }
  if (error instanceof Error) {
    const cleaned = error.message
      .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
      .replace(/x_access_token=[^&\s]+/gi, 'x_access_token=[REDACTED]')
      .trim();
    if (cleaned && cleaned.length <= 200 && !cleaned.includes('\n')) {
      return cleaned;
    }
  }
  return fallback;
}

function revalidateCalendarAndBookingPaths(includeHousekeeping = false) {
  revalidatePath('/admin', 'layout');
  revalidatePath('/admin');
  revalidatePath('/admin/calendar');
  revalidatePath('/admin/bookings');
  revalidatePath('/admin/rooms');
  if (includeHousekeeping) {
    revalidatePath('/admin/housekeeping');
  }
  revalidatePath('/search');
}

export async function syncDayladauNow(): Promise<{
  ok: boolean;
  summary?: DayladauSyncSummary;
  error?: string;
}> {
  await requireAdmin();

  try {
    const summary = await syncDayladauToDb({
      mode: 'manual',
      daysBack: 35,
      daysAhead: 60,
    });
    revalidateCalendarAndBookingPaths(false);
    return { ok: true, summary };
  } catch (error) {
    const message = sanitizeErrorMessage(
      error,
      'Không thể đồng bộ lịch Dayladau. Vui lòng thử lại.'
    );
    console.error('syncDayladauNow failed:', message);
    return { ok: false, error: message };
  }
}

export async function moveBookingRoom(
  bookingId: string,
  newRoomId: string
): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();

  const trimmedBookingId = (bookingId ?? '').trim();
  const trimmedNewRoomId = (newRoomId ?? '').trim();
  if (!trimmedBookingId || !trimmedNewRoomId) {
    return { ok: false, error: 'Thiếu mã đơn đặt phòng hoặc phòng đích.' };
  }

  try {
    const MAX_RETRIES = 2;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        await prisma.$transaction(
          async (tx) => {
            const txNow = new Date();
            const [booking, newRoom] = await Promise.all([
              tx.booking.findUnique({
                where: { id: trimmedBookingId },
                select: {
                  id: true,
                  roomId: true,
                  checkIn: true,
                  checkOut: true,
                },
              }),
              tx.room.findUnique({
                where: { id: trimmedNewRoomId },
                select: {
                  id: true,
                  status: true,
                },
              }),
            ]);

            if (!booking) {
              throw new ActionValidationError('Không tìm thấy đơn đặt phòng.');
            }
            if (!newRoom) {
              throw new ActionValidationError('Không tìm thấy phòng đích.');
            }
            if (newRoom.status === 'MAINTENANCE') {
              throw new ActionValidationError(
                'Phòng đích đang bảo trì, không thể chuyển đơn.'
              );
            }
            if (booking.roomId === newRoom.id) {
              return;
            }

            const [bookingConflict, blockConflict] = await Promise.all([
              tx.booking.findFirst({
                where: {
                  roomId: newRoom.id,
                  id: { not: booking.id },
                  ...buildActiveBookingOverlapWhere(
                    booking.checkIn,
                    booking.checkOut,
                    txNow
                  ),
                },
                select: { id: true },
              }),
              tx.roomBlock.findFirst({
                where: {
                  roomId: newRoom.id,
                  startAt: { lt: booking.checkOut },
                  endAt: { gt: booking.checkIn },
                },
                select: { id: true },
              }),
            ]);

            if (bookingConflict) {
              throw new ActionValidationError(
                'Phòng đích đã có đơn đặt phòng trùng khung giờ này.'
              );
            }
            if (blockConflict) {
              throw new ActionValidationError(
                'Phòng đích đang bị khóa lịch trong khung giờ này.'
              );
            }

            await tx.booking.update({
              where: { id: booking.id },
              data: { roomId: newRoom.id },
            });
          },
          { isolationLevel: 'Serializable' }
        );
        break;
      } catch (err) {
        if (isSerializationError(err) && attempt < MAX_RETRIES) {
          continue;
        }
        throw err;
      }
    }

    revalidateCalendarAndBookingPaths(false);
    return { ok: true };
  } catch (error) {
    const message = sanitizeErrorMessage(
      error,
      'Không thể chuyển phòng cho đơn đặt phòng.'
    );
    return { ok: false, error: message };
  }
}

export async function updateBookingTimes(
  bookingId: string,
  startAtIso: string,
  endAtIso: string
): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();

  const trimmedBookingId = (bookingId ?? '').trim();
  if (!trimmedBookingId) {
    return { ok: false, error: 'Thiếu mã đơn đặt phòng.' };
  }

  const startAt = new Date(startAtIso);
  const endAt = new Date(endAtIso);
  if (
    Number.isNaN(startAt.getTime()) ||
    Number.isNaN(endAt.getTime()) ||
    endAt.getTime() <= startAt.getTime()
  ) {
    return {
      ok: false,
      error: 'Thời gian nhận phòng / trả phòng không hợp lệ.',
    };
  }

  try {
    const MAX_RETRIES = 2;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        await prisma.$transaction(
          async (tx) => {
            const txNow = new Date();
            const booking = await tx.booking.findUnique({
              where: { id: trimmedBookingId },
              select: { id: true, roomId: true },
            });

            if (!booking) {
              throw new ActionValidationError('Không tìm thấy đơn đặt phòng.');
            }

            const [bookingConflict, blockConflict] = await Promise.all([
              tx.booking.findFirst({
                where: {
                  roomId: booking.roomId,
                  id: { not: booking.id },
                  ...buildActiveBookingOverlapWhere(startAt, endAt, txNow),
                },
                select: { id: true },
              }),
              tx.roomBlock.findFirst({
                where: {
                  roomId: booking.roomId,
                  startAt: { lt: endAt },
                  endAt: { gt: startAt },
                },
                select: { id: true },
              }),
            ]);

            if (bookingConflict) {
              throw new ActionValidationError(
                'Khung giờ mới bị trùng với đơn đặt phòng khác trên cùng phòng.'
              );
            }
            if (blockConflict) {
              throw new ActionValidationError(
                'Khung giờ mới bị trùng với lịch khóa phòng.'
              );
            }

            await tx.booking.update({
              where: { id: booking.id },
              data: {
                checkIn: startAt,
                checkOut: endAt,
              },
            });
          },
          { isolationLevel: 'Serializable' }
        );
        break;
      } catch (err) {
        if (isSerializationError(err) && attempt < MAX_RETRIES) {
          continue;
        }
        throw err;
      }
    }

    revalidateCalendarAndBookingPaths(false);
    return { ok: true };
  } catch (error) {
    const message = sanitizeErrorMessage(
      error,
      'Không thể cập nhật thời gian đơn đặt phòng.'
    );
    return { ok: false, error: message };
  }
}

export async function quickUpdateBooking(
  bookingId: string,
  patch: { status?: string; paymentStatus?: string; note?: string | null }
): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();

  const trimmedBookingId = (bookingId ?? '').trim();
  if (!trimmedBookingId) {
    return { ok: false, error: 'Thiếu mã đơn đặt phòng.' };
  }

  if (
    patch.status !== undefined &&
    !ALLOWED_BOOKING_STATUSES.includes(
      patch.status as (typeof ALLOWED_BOOKING_STATUSES)[number]
    )
  ) {
    return { ok: false, error: 'Trạng thái đơn đặt phòng không hợp lệ.' };
  }

  if (
    patch.paymentStatus !== undefined &&
    !ALLOWED_PAYMENT_STATUSES.includes(
      patch.paymentStatus as (typeof ALLOWED_PAYMENT_STATUSES)[number]
    )
  ) {
    return { ok: false, error: 'Trạng thái thanh toán không hợp lệ.' };
  }

  const shouldClearExpiry =
    (patch.status !== undefined && STATUSES_CLEARING_EXPIRY.has(patch.status)) ||
    patch.paymentStatus === 'PAID';

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findUnique({
        where: { id: trimmedBookingId },
        select: { id: true, roomId: true, status: true },
      });

      if (!existing) {
        throw new ActionValidationError('Không tìm thấy đơn đặt phòng.');
      }

      const data: {
        status?: string;
        paymentStatus?: string;
        note?: string | null;
        expiresAt?: null;
      } = {};

      if (patch.status !== undefined) {
        data.status = patch.status;
      }
      if (patch.paymentStatus !== undefined) {
        data.paymentStatus = patch.paymentStatus;
      }
      if (patch.note !== undefined) {
        data.note = patch.note === null ? null : patch.note.trim() || null;
      }
      if (shouldClearExpiry) {
        data.expiresAt = null;
      }

      if (Object.keys(data).length > 0) {
        await tx.booking.update({
          where: { id: existing.id },
          data,
        });
      }

      if (patch.status === 'CHECKED_OUT' && existing.status !== 'CHECKED_OUT') {
        await tx.room.update({
          where: { id: existing.roomId },
          data: { status: 'CLEANING' },
        });
      }
    });

    revalidateCalendarAndBookingPaths(true);
    return { ok: true };
  } catch (error) {
    const message = sanitizeErrorMessage(
      error,
      'Không thể cập nhật thông tin đơn đặt phòng.'
    );
    return { ok: false, error: message };
  }
}
