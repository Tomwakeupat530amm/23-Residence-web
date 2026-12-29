'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

export type RoomStatus = 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'MAINTENANCE';

const ALLOWED_ROOM_STATUSES: readonly RoomStatus[] = [
  'AVAILABLE',
  'OCCUPIED',
  'CLEANING',
  'MAINTENANCE',
];

function revalidateRoomStatusPaths() {
  revalidatePath('/admin/housekeeping');
  revalidatePath('/admin/rooms');
  revalidatePath('/admin');
  revalidatePath('/search');
  revalidatePath('/');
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
