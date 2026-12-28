'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';

export async function markAsRead(id: string) {
  try {
    await prisma.contactMessage.update({
      where: { id },
      data: { status: 'READ' },
    });
    revalidatePath('/admin/messages');
    return { success: true };
  } catch (error) {
    console.error('Lỗi khi cập nhật trạng thái:', error);
    return { success: false, error: 'Không thể cập nhật trạng thái' };
  }
}

export async function deleteMessage(id: string) {
  try {
    await prisma.contactMessage.delete({
      where: { id },
    });
    revalidatePath('/admin/messages');
    return { success: true };
  } catch (error) {
    console.error('Lỗi khi xóa tin nhắn:', error);
    return { success: false, error: 'Không thể xóa tin nhắn' };
  }
}
