'use client';

import { useTransition } from 'react';
import { markAsRead, deleteMessage } from './actions';

export default function MessageRowActions({ id, status }: { id: string; status: string }) {
  const [isPending, startTransition] = useTransition();

  const handleMarkAsRead = () => {
    startTransition(async () => {
      await markAsRead(id);
    });
  };

  const handleDelete = () => {
    if (confirm('Bạn có chắc chắn muốn xóa tin nhắn này?')) {
      startTransition(async () => {
        await deleteMessage(id);
      });
    }
  };

  return (
    <div className="flex gap-2">
      {status === 'UNREAD' && (
        <button
          onClick={handleMarkAsRead}
          disabled={isPending}
          className="text-xs px-3 py-1 bg-brand-50 text-brand-700 rounded hover:bg-brand-100 disabled:opacity-50"
        >
          Đã đọc
        </button>
      )}
      <button
        onClick={handleDelete}
        disabled={isPending}
        className="text-xs px-3 py-1 bg-red-50 text-red-600 rounded hover:bg-red-100 disabled:opacity-50"
      >
        Xóa
      </button>
    </div>
  );
}
