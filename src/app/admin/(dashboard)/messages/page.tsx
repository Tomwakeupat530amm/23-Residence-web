import React from 'react';
import { prisma } from '@/lib/prisma';
import MessagesClient from './MessagesClient';

export const dynamic = 'force-dynamic';

export default async function AdminMessagesPage() {
  const messages = await prisma.contactMessage.findMany({
    orderBy: { createdAt: 'desc' },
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
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-heading text-text-dark uppercase tracking-wider">
          Hộp thư Liên hệ
        </h2>
      </div>

      <MessagesClient messages={serializedMessages} />
    </div>
  );
}
