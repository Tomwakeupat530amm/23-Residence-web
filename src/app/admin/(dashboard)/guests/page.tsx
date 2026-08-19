import { prisma } from '@/lib/prisma';
import React from 'react';
import { format } from 'date-fns';

export default async function GuestsPage() {
  const guests = await prisma.guest.findMany({
    orderBy: { createdAt: 'desc' }
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Khách Hàng</h1>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 font-medium">Họ Tên</th>
                <th className="px-6 py-3 font-medium">Liên hệ</th>
                <th className="px-6 py-3 font-medium">Quốc tịch</th>
                <th className="px-6 py-3 font-medium">Tổng số lần nghỉ</th>
                <th className="px-6 py-3 font-medium">Ngày tạo</th>
                <th className="px-6 py-3 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {guests.map((g) => (
                <tr key={g.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 font-medium text-gray-900">{g.lastName} {g.firstName}</td>
                  <td className="px-6 py-4 text-gray-500">
                    <div>{g.email}</div>
                    <div>{g.phone}</div>
                  </td>
                  <td className="px-6 py-4 text-gray-500">{g.country || '-'}</td>
                  <td className="px-6 py-4 font-medium text-gray-900">{g.totalStays} lần</td>
                  <td className="px-6 py-4 text-gray-500">{format(new Date(g.createdAt), 'dd/MM/yyyy')}</td>
                  <td className="px-6 py-4 text-right">
                    <button className="text-primary-gold hover:underline text-sm font-medium">Xem lịch sử</button>
                  </td>
                </tr>
              ))}
              {guests.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-500">Chưa có dữ liệu khách hàng.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
