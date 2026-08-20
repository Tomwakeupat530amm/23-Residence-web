import { prisma } from '@/lib/prisma';
import React from 'react';
import Link from 'next/link';
import AddPropertyModal from './AddPropertyModal';

export default async function PropertiesPage() {
  const properties = await prisma.property.findMany({
    include: {
      rooms: true
    }
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Cơ sở</h1>
        <AddPropertyModal />
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 font-medium">Tên cơ sở</th>
                <th className="px-6 py-3 font-medium">Địa chỉ</th>
                <th className="px-6 py-3 font-medium">Số lượng phòng</th>
                <th className="px-6 py-3 font-medium">Trạng thái</th>
                <th className="px-6 py-3 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {properties.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 font-medium text-gray-900">{p.name}</td>
                  <td className="px-6 py-4 text-gray-500">{p.address}</td>
                  <td className="px-6 py-4 text-gray-900">{p.rooms.length} phòng</td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 text-xs rounded-full font-medium ${p.status === 'ACTIVE' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                      {p.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngưng hoạt động'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Link href={`/admin/properties/${p.id}`} className="text-primary-gold hover:underline text-sm font-medium">Sửa</Link>
                  </td>
                </tr>
              ))}
              {properties.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-gray-500">Chưa có cơ sở nào.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
