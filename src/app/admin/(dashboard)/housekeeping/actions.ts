'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

export async function markRoomAsAvailable(roomId: string) {
  await requireAdmin();

  try {
    await prisma.room.update({
      where: { id: roomId },
      data: { status: 'AVAILABLE' },
    });
    revalidatePath('/admin');
    revalidatePath('/admin/housekeeping');
    revalidatePath('/admin/rooms');
    return { success: true };
  } catch (error) {
    console.error('Lỗi khi cập nhật trạng thái phòng:', error);
    return { success: false, error: 'Không thể cập nhật trạng thái' };
  }
}
