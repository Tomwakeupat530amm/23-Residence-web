'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { escapeTelegramHtml, sendTelegramMessage } from '@/lib/notify';
import { formatVietnamDateTime, VIETNAM_OFFSET } from '@/lib/booking';

export type RoomStatus = 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'MAINTENANCE';

export type CleaningTicketType = 'STAYOVER' | 'CHECKOUT' | 'DEEP';

export type CleaningTicketStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'DONE'
  | 'CANCELLED';

const ALLOWED_ROOM_STATUSES: readonly RoomStatus[] = [
  'AVAILABLE',
  'OCCUPIED',
  'CLEANING',
  'MAINTENANCE',
];

const ALLOWED_TICKET_TYPES: readonly CleaningTicketType[] = [
  'STAYOVER',
  'CHECKOUT',
  'DEEP',
];

const ALLOWED_TICKET_STATUSES: readonly CleaningTicketStatus[] = [
  'PENDING',
  'IN_PROGRESS',
  'DONE',
  'CANCELLED',
];

const TICKET_TYPE_LABELS: Record<CleaningTicketType, string> = {
  STAYOVER: 'Dọn lưu (khách đang ở)',
  CHECKOUT: 'Dọn trả phòng',
  DEEP: 'Dọn sâu',
};

function revalidateRoomStatusPaths() {
  revalidatePath('/admin/housekeeping');
  revalidatePath('/admin/rooms');
  revalidatePath('/admin');
  revalidatePath('/search');
  revalidatePath('/');
}

function revalidateCleaningTicketPaths() {
  revalidatePath('/admin/housekeeping');
  revalidatePath('/admin');
  revalidatePath('/admin/calendar');
}

function parseVietnamScheduledAt(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // HTML datetime-local format: YYYY-MM-DDTHH:mm or YYYY-MM-DDTHH:mm:ss
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
    const parsed = new Date(`${withSeconds}${VIETNAM_OFFSET}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // Space-separated VN datetime: YYYY-MM-DD HH:mm or YYYY-MM-DD HH:mm:ss
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const normalized = trimmed.replace(' ', 'T');
    const withSeconds =
      normalized.length === 16 ? `${normalized}:00` : normalized;
    const parsed = new Date(`${withSeconds}${VIETNAM_OFFSET}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // Date-only format: default to 11:00 VN
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T11:00:00${VIETNAM_OFFSET}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // ISO string with explicit timezone offset / Z
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function markRoomAsAvailable(roomId: string) {
  await requireAdmin();

  try {
    await prisma.room.update({
      where: { id: roomId },
      data: { status: 'AVAILABLE' },
    });
    revalidateRoomStatusPaths();
    return { success: true };
  } catch (error) {
    console.error('Lỗi khi cập nhật trạng thái phòng:', error);
    return { success: false, error: 'Không thể cập nhật trạng thái' };
  }
}

export async function updateRoomStatus(
  roomId: string,
  status: RoomStatus
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  if (!roomId || typeof roomId !== 'string') {
    return { success: false, error: 'Mã phòng không hợp lệ' };
  }

  if (!ALLOWED_ROOM_STATUSES.includes(status)) {
    return { success: false, error: 'Trạng thái phòng không hợp lệ' };
  }

  try {
    await prisma.room.update({
      where: { id: roomId },
      data: { status },
    });
    revalidateRoomStatusPaths();
    return { success: true };
  } catch (error) {
    console.error('Lỗi khi cập nhật trạng thái phòng:', error);
    return { success: false, error: 'Không thể cập nhật trạng thái phòng' };
  }
}

export async function createCleaningTicket(
  formData: FormData
): Promise<{ ok: boolean; error?: string; id?: string }> {
  await requireAdmin();

  const roomId = String(formData.get('roomId') ?? '').trim();
  if (!roomId) {
    return { ok: false, error: 'Vui lòng chọn phòng cần dọn.' };
  }

  const rawType = String(formData.get('type') ?? 'STAYOVER')
    .trim()
    .toUpperCase();
  if (!ALLOWED_TICKET_TYPES.includes(rawType as CleaningTicketType)) {
    return { ok: false, error: 'Loại ticket dọn phòng không hợp lệ.' };
  }
  const type = rawType as CleaningTicketType;

  const rawBookingId = String(formData.get('bookingId') ?? '').trim();
  const bookingId = rawBookingId || null;

  const rawAssignee = String(formData.get('assignee') ?? '').trim();
  const assignee = rawAssignee || null;

  const rawFee = String(formData.get('fee') ?? '').trim();
  let fee = 0;
  if (rawFee !== '') {
    const cleanedFee = rawFee.replace(/[\s,._₫]/g, '');
    const parsedFee = Number(cleanedFee);
    if (!Number.isFinite(parsedFee) || parsedFee < 0) {
      return { ok: false, error: 'Tiền công phải là số lớn hơn hoặc bằng 0.' };
    }
    fee = Math.round(parsedFee);
  }

  const rawScheduledAt = String(formData.get('scheduledAt') ?? '').trim();
  let scheduledAt: Date | null = null;
  if (rawScheduledAt) {
    scheduledAt = parseVietnamScheduledAt(rawScheduledAt);
    if (!scheduledAt) {
      return { ok: false, error: 'Giờ hẹn không hợp lệ.' };
    }
  }

  const rawNote = String(formData.get('note') ?? '').trim();
  const note = rawNote || null;

  try {
    const room = await prisma.room.findUnique({
      where: { id: roomId },
      select: {
        id: true,
        name: true,
        property: { select: { name: true } },
      },
    });

    if (!room) {
      return { ok: false, error: 'Không tìm thấy phòng đã chọn.' };
    }

    let guestName: string | null = null;
    if (bookingId) {
      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: {
          id: true,
          roomId: true,
          guest: { select: { firstName: true, lastName: true } },
        },
      });
      if (!booking) {
        return { ok: false, error: 'Không tìm thấy đơn đặt phòng đã liên kết.' };
      }
      if (booking.roomId !== room.id) {
        return {
          ok: false,
          error: 'Đơn đặt phòng đã chọn không thuộc phòng này.',
        };
      }
      guestName =
        `${booking.guest.lastName} ${booking.guest.firstName}`.trim() || null;
    }

    const ticket = await prisma.cleaningTicket.create({
      data: {
        roomId: room.id,
        bookingId,
        type,
        status: 'PENDING',
        assignee,
        fee,
        scheduledAt,
        note,
      },
    });

    const typeLabel = TICKET_TYPE_LABELS[type];
    const telegramLines = [
      type === 'STAYOVER'
        ? '<b>🧹 Ticket Dọn lưu mới — 23 Residence</b>'
        : `<b>🧹 Ticket ${escapeTelegramHtml(typeLabel)} — 23 Residence</b>`,
      `<b>Cơ sở:</b> ${escapeTelegramHtml(room.property.name)}`,
      `<b>Phòng:</b> ${escapeTelegramHtml(room.name)}`,
      `<b>Loại:</b> ${escapeTelegramHtml(typeLabel)}`,
    ];

    if (guestName) {
      telegramLines.push(
        `<b>Khách lưu trú:</b> ${escapeTelegramHtml(guestName)}`
      );
    }
    if (assignee) {
      telegramLines.push(`<b>Nhân viên:</b> ${escapeTelegramHtml(assignee)}`);
    }
    if (fee > 0) {
      telegramLines.push(
        `<b>Tiền công:</b> ${escapeTelegramHtml(fee.toLocaleString('vi-VN'))} ₫`
      );
    }
    if (scheduledAt) {
      telegramLines.push(
        `<b>Giờ hẹn (VN):</b> ${escapeTelegramHtml(formatVietnamDateTime(scheduledAt, 'vi'))}`
      );
    }
    if (note) {
      telegramLines.push(`<b>Ghi chú:</b> ${escapeTelegramHtml(note)}`);
    }

    void sendTelegramMessage(telegramLines.join('\n')).catch((err) => {
      console.error('Telegram cleaning ticket notification error:', err);
    });

    revalidateCleaningTicketPaths();
    return { ok: true, id: ticket.id };
  } catch (error) {
    console.error('Lỗi khi tạo ticket dọn phòng:', error);
    return { ok: false, error: 'Không thể tạo ticket dọn phòng.' };
  }
}

export async function updateCleaningTicketStatus(
  ticketId: string,
  status: string,
  assignee?: string | null
): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();

  if (!ticketId || typeof ticketId !== 'string') {
    return { ok: false, error: 'Mã ticket không hợp lệ.' };
  }

  const normalizedStatus = String(status ?? '')
    .trim()
    .toUpperCase();
  if (
    !ALLOWED_TICKET_STATUSES.includes(
      normalizedStatus as CleaningTicketStatus
    )
  ) {
    return { ok: false, error: 'Trạng thái ticket không hợp lệ.' };
  }
  const nextStatus = normalizedStatus as CleaningTicketStatus;

  try {
    const existing = await prisma.cleaningTicket.findUnique({
      where: { id: ticketId },
      include: {
        room: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

    if (!existing) {
      return { ok: false, error: 'Không tìm thấy ticket dọn phòng.' };
    }

    const updateData: {
      status: CleaningTicketStatus;
      completedAt: Date | null;
      assignee?: string | null;
    } = {
      status: nextStatus,
      completedAt:
        nextStatus === 'DONE'
          ? existing.status === 'DONE' && existing.completedAt
            ? existing.completedAt
            : new Date()
          : null,
    };

    if (assignee !== undefined) {
      const trimmedAssignee = assignee === null ? '' : assignee.trim();
      updateData.assignee = trimmedAssignee || null;
    }

    const shouldMarkRoomAvailable =
      existing.type === 'CHECKOUT' &&
      nextStatus === 'DONE' &&
      existing.room.status === 'CLEANING';

    if (shouldMarkRoomAvailable) {
      await prisma.$transaction([
        prisma.cleaningTicket.update({
          where: { id: ticketId },
          data: updateData,
        }),
        prisma.room.update({
          where: { id: existing.room.id },
          data: { status: 'AVAILABLE' },
        }),
      ]);
      revalidateRoomStatusPaths();
      revalidateCleaningTicketPaths();
    } else {
      await prisma.cleaningTicket.update({
        where: { id: ticketId },
        data: updateData,
      });
      revalidateCleaningTicketPaths();
    }

    return { ok: true };
  } catch (error) {
    console.error('Lỗi khi cập nhật ticket dọn phòng:', error);
    return { ok: false, error: 'Không thể cập nhật ticket dọn phòng.' };
  }
}

export async function deleteCleaningTicket(
  ticketId: string
): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();

  if (!ticketId || typeof ticketId !== 'string') {
    return { ok: false, error: 'Mã ticket không hợp lệ.' };
  }

  try {
    await prisma.cleaningTicket.delete({
      where: { id: ticketId },
    });
    revalidateCleaningTicketPaths();
    return { ok: true };
  } catch (error) {
    console.error('Lỗi khi xóa ticket dọn phòng:', error);
    return { ok: false, error: 'Không thể xóa ticket dọn phòng.' };
  }
}
