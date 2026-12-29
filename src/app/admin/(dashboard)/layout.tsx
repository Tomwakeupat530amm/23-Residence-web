import React from 'react';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { verifyToken } from '@/lib/auth';
import AdminShell from '@/components/admin/AdminShell';
import { logout } from '../actions';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get('admin_token')?.value;
  const session = token ? await verifyToken(token) : null;

  const userName = session?.name?.trim() || 'Admin';
  const userEmail = session?.email || '';

  const now = new Date();

  const [pendingBookings, cleaningRooms, unreadMessages] = await Promise.all([
    prisma.booking.count({
      where: {
        status: 'PENDING',
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    }),
    prisma.room.count({
      where: { status: 'CLEANING' },
    }),
    prisma.contactMessage.count({
      where: { status: 'UNREAD' },
    }),
  ]);

  return (
    <AdminShell
      userName={userName}
      userEmail={userEmail}
      counts={{
        pendingBookings,
        cleaningRooms,
        unreadMessages,
      }}
      logoutAction={logout}
    >
      {children}
    </AdminShell>
  );
}
