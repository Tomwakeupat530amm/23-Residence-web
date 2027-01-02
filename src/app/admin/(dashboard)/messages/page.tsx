import React from 'react';
import { prisma } from '@/lib/prisma';
import MessagesClient from './MessagesClient';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;

export default async function AdminMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const resolvedParams = await searchParams;
  const parsedPage = Number.parseInt(resolvedParams?.page ?? '1', 10);
  const requestedPage =
    Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const [totalCount, totalUnreadCount] = await Promise.all([
    prisma.contactMessage.count(),
    prisma.contactMessage.count({ where: { status: 'UNREAD' } }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const messages = await prisma.contactMessage.findMany({
    orderBy: { createdAt: 'desc' },
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  const serializedMessages = messages.map((msg) => ({
    id: msg.id,
    name: msg.name,
    phone: msg.phone,
    email: msg.email,
    message: msg.message,
    status: msg.status,
    createdAt: msg.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#a68536]">
            Chăm sóc khách hàng
          </p>
          <h1 className="mt-0.5 font-heading text-2xl font-bold text-[#171310]">
            Hộp thư Liên hệ
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Theo dõi tin nhắn từ biểu mẫu liên hệ, đánh dấu đã đọc và phản hồi
            nhanh qua điện thoại, Zalo hoặc email.
          </p>
        </div>
      </div>

      <MessagesClient
        messages={serializedMessages}
        totalCount={totalCount}
        totalUnreadCount={totalUnreadCount}
        currentPage={currentPage}
        pageSize={PAGE_SIZE}
      />
    </div>
  );
}
