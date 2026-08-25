'use client';

import { useTransition } from 'react';
import { markRoomAsAvailable } from './actions';

export default function HousekeepingRowActions({ roomId }: { roomId: string }) {
  const [isPending, startTransition] = useTransition();

  const handleDone = () => {
    startTransition(async () => {
      await markRoomAsAvailable(roomId);
    });
  };

  return (
    <button
      onClick={handleDone}
      disabled={isPending}
      className="text-sm px-4 py-2 bg-green-500 text-white font-medium rounded hover:bg-green-600 disabled:opacity-50 transition-colors shadow-sm"
    >
      {isPending ? 'Đang xử lý...' : '✓ Đã dọn xong'}
    </button>
  );
}
