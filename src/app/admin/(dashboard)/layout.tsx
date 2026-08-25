import React from 'react';
import Link from 'next/link';
import { logout } from '../actions';

export default function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gray-50 flex font-sans text-gray-800">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-gray-200 flex flex-col fixed inset-y-0 left-0 z-20">
        <div className="h-16 flex items-center px-6 border-b border-gray-200">
          <h1 className="text-xl font-heading text-text-dark tracking-widest uppercase">
            23 Residence <span className="text-gray-400 font-normal">| CMS</span>
          </h1>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          <Link href="/admin" className="block px-3 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-text-dark">
            📊 Tổng quan (Dashboard)
          </Link>
          <Link href="/admin/bookings" className="block px-3 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-text-dark">
            📝 Quản lý Đặt phòng
          </Link>
          <Link href="/admin/calendar" className="block px-3 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-text-dark">
            📅 Lịch phòng
          </Link>
          <Link href="/admin/properties" className="block px-3 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-text-dark">
            🏢 Cơ sở
          </Link>
          <Link href="/admin/rooms" className="block px-3 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-text-dark">
            🛏️ Quản lý Phòng
          </Link>
          <Link href="/admin/guests" className="block px-3 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-text-dark">
            👥 Khách hàng
          </Link>
          <Link href="/admin/gallery" className="block px-3 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-text-dark">
            🖼️ Thư viện ảnh
          </Link>
          <Link href="/admin/housekeeping" className="block px-3 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-text-dark">
            🧹 Buồng phòng
          </Link>
          <Link href="/admin/messages" className="block px-3 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-text-dark">
            ✉️ Hộp thư
          </Link>
          <Link href="/admin/settings" className="block px-3 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-text-dark">
            ⚙️ Cài đặt
          </Link>
        </nav>

        <div className="p-4 border-t border-gray-200">
          <form action={logout}>
            <button type="submit" className="w-full text-left px-3 py-2 rounded-md text-sm font-medium text-red-600 hover:bg-red-50 transition-colors">
              Đăng xuất
            </button>
          </form>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 ml-64 flex flex-col min-h-screen">
        {/* Header (Optional, if we want a top bar too) */}
        <header className="h-16 bg-white border-b border-gray-200 flex items-center px-6 justify-end sticky top-0 z-10">
          <div className="text-sm text-gray-600">
            Xin chào, Admin
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
