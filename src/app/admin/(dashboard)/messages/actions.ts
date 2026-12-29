'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

export async function markAsRead(id: string) {
  await requireAdmin();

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
  await requireAdmin();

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

export async function markAllMessagesRead(): Promise<{
  success: boolean;
  error?: string;
}> {
  await requireAdmin();

  try {
    await prisma.contactMessage.updateMany({
      where: { status: 'UNREAD' },
      data: { status: 'READ' },
    });
    revalidatePath('/admin/messages');
    revalidatePath('/admin');
    return { success: true };
  } catch (error) {
    console.error('Lỗi khi đánh dấu tất cả tin nhắn đã đọc:', error);
    return {
      success: false,
      error: 'Không thể đánh dấu tất cả tin nhắn đã đọc',
    };
  }
}
