'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { updateBookingStatus, updatePaymentStatus } from '../../actions';
import {
  formatVietnamDateTime,
  getPackageLabel,
  getVietnamDateParts,
  isHoldExpired,
} from '@/lib/booking';

type BookingWithRelations = {
  id: string;
  createdAt: Date;
  status: string;
  paymentStatus: string;
  bookingType?: string;
  expiresAt?: Date | string | null;
  totalPrice: number;
  checkIn: Date;
  checkOut: Date;
  specialReq: string | null;
  guest: {
    firstName: string;
    lastName: string;
    phone: string;
    email: string;
  };
  room: {
    name: string;
    property: {
      id: string;
      name: string;
    }
  };
};

function formatHoldTime(expiresAt: Date | string): string {
  const parts = getVietnamDateParts(new Date(expiresAt));
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

const renderHoldBadge = (booking: { status: string; expiresAt?: Date | string | null }) => {
  if (booking.status !== 'PENDING') return null;
  if (isHoldExpired(booking)) {
    return (
      <span className="inline-block px-2 py-0.5 text-[11px] rounded-full font-medium bg-red-50 text-red-700 border border-red-200">
        Hết hạn giữ chỗ
      </span>
    );
  }
  if (booking.expiresAt) {
    return (
      <span className="inline-block px-2 py-0.5 text-[11px] rounded-full font-medium bg-amber-50 text-amber-800 border border-amber-200">
        Giữ đến {formatHoldTime(booking.expiresAt)}
      </span>
    );
  }
  return null;
};

type Props = {
  initialBookings: BookingWithRelations[];
  properties: { id: string; name: string }[];
  currentStatus: string;
  currentProperty: string;
  currentTime: string;
};

const renderStatus = (status: string) => {
  switch (status) {
    case 'PENDING': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-amber-100 text-amber-800">Chờ xác nhận</span>;
    case 'CONFIRMED': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-blue-100 text-blue-800">Đã xác nhận</span>;
    case 'CHECKED_IN': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-green-100 text-green-800">Đã check-in</span>;
    case 'CHECKED_OUT': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-gray-100 text-gray-800">Đã check-out</span>;
    case 'CANCELLED': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-red-100 text-red-800">Đã hủy</span>;
    case 'NO_SHOW': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-purple-100 text-purple-800">No-show</span>;
    default: return <span className="px-2 py-1 text-xs rounded-full font-medium bg-gray-100 text-gray-800">{status}</span>;
  }
};

const renderPaymentStatus = (status: string) => {
  switch (status) {
    case 'UNPAID': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-red-100 text-red-800">Chưa thanh toán</span>;
    case 'PARTIAL': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-blue-100 text-blue-800">Đã cọc</span>;
    case 'PAID': return <span className="px-2 py-1 text-xs rounded-full font-medium bg-green-100 text-green-800">Đã thanh toán đủ</span>;
    default: return <span className="px-2 py-1 text-xs rounded-full font-medium bg-gray-100 text-gray-800">{status}</span>;
  }
};

export default function BookingTable({ initialBookings, properties, currentStatus, currentProperty, currentTime }: Props) {
  const router = useRouter();
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<BookingWithRelations | null>(null);

  const handleFilterChange = (key: string, value: string) => {
    const params = new URLSearchParams(window.location.search);
    if (value === 'ALL') {
      params.delete(key);
    } else {
      params.set(key, value);
    }
    router.push(`/admin/bookings?${params.toString()}`);
  };

  const handleStatusChange = async (bookingId: string, newStatus: string) => {
    const confirmMsg =
      newStatus === 'CHECKED_OUT'
        ? 'Xác nhận Check-out? Phòng sẽ tự động chuyển sang trạng thái Đang dọn dẹp (Housekeeping).'
        : `Bạn có chắc chắn muốn chuyển sang trạng thái: ${newStatus}?`;
    if (!confirm(confirmMsg)) return;
    
    setIsUpdating(bookingId);
    try {
      await updateBookingStatus(bookingId, newStatus);
      if (selectedBooking && selectedBooking.id === bookingId) {
        setSelectedBooking(null); // Close modal on success for simplicity
      }
    } catch (error) {
      console.error(error);
      alert('Có lỗi xảy ra khi cập nhật trạng thái');
    } finally {
      setIsUpdating(null);
    }
  };

  const handlePaymentChange = async (bookingId: string, newPaymentStatus: string) => {
    setIsUpdating(`payment-${bookingId}`);
    try {
      await updatePaymentStatus(bookingId, newPaymentStatus);
      if (selectedBooking && selectedBooking.id === bookingId) {
        setSelectedBooking(prev => prev ? { ...prev, paymentStatus: newPaymentStatus } : null);
      }
    } catch (error) {
      console.error(error);
      alert('Có lỗi xảy ra khi cập nhật thanh toán');
    } finally {
      setIsUpdating(null);
    }
  };

  return (
    <>
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
        {/* Filters */}
        <div className="p-4 border-b border-gray-200 bg-gray-50 flex gap-4 flex-wrap">
          <div>
            <label className="block text-xs text-gray-500 uppercase font-semibold mb-1">Thời gian đặt</label>
            <select 
              className="border-gray-300 rounded text-sm focus:ring-primary-gold min-w-[150px]"
              value={currentTime}
              onChange={(e) => handleFilterChange('time', e.target.value)}
            >
              <option value="ALL">Tất cả thời gian</option>
              <option value="THIS_MONTH">Tháng này</option>
              <option value="LAST_MONTH">Tháng trước</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 uppercase font-semibold mb-1">Trạng thái</label>
            <select 
              className="border-gray-300 rounded text-sm focus:ring-primary-gold min-w-[150px]"
              value={currentStatus}
              onChange={(e) => handleFilterChange('status', e.target.value)}
            >
              <option value="ALL">Tất cả</option>
              <option value="PENDING">Chờ xác nhận</option>
              <option value="CONFIRMED">Đã xác nhận</option>
              <option value="CHECKED_IN">Đã Check-in</option>
              <option value="CHECKED_OUT">Đã Check-out</option>
              <option value="CANCELLED">Đã Hủy</option>
              <option value="NO_SHOW">No-show</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 uppercase font-semibold mb-1">Cơ sở</label>
            <select 
              className="border-gray-300 rounded text-sm focus:ring-primary-gold min-w-[150px]"
              value={currentProperty}
              onChange={(e) => handleFilterChange('property', e.target.value)}
            >
              <option value="ALL">Tất cả</option>
              {properties.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 font-medium">Mã / Ngày đặt</th>
                <th className="px-6 py-3 font-medium">Khách hàng</th>
                <th className="px-6 py-3 font-medium">Phòng / Cơ sở</th>
                <th className="px-6 py-3 font-medium">Thời gian</th>
                <th className="px-6 py-3 font-medium">Tổng tiền</th>
                <th className="px-6 py-3 font-medium">Thanh toán</th>
                <th className="px-6 py-3 font-medium">Trạng thái</th>
                <th className="px-6 py-3 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {initialBookings.map((b) => (
                <tr key={b.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setSelectedBooking(b)}>
                  <td className="px-6 py-4">
                    <div className="font-mono text-gray-900 font-medium">{b.id.slice(0, 8)}</div>
                    <div className="text-gray-500 text-xs">{formatVietnamDateTime(new Date(b.createdAt), 'vi')}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-gray-900">{b.guest.lastName} {b.guest.firstName}</div>
                    <div className="text-gray-500 text-xs">{b.guest.phone}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium">{b.room.name}</div>
                    <div className="text-gray-500 text-xs">{b.room.property.name}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-xs font-medium text-gray-900">
                      {formatVietnamDateTime(new Date(b.checkIn), 'vi')}
                    </div>
                    <div className="text-xs text-gray-500">
                      ➔ {formatVietnamDateTime(new Date(b.checkOut), 'vi')}
                    </div>
                    <span className="inline-block mt-1 px-2 py-0.5 text-[11px] rounded bg-amber-50 text-amber-900 border border-amber-200/70 font-medium">
                      {getPackageLabel(b.bookingType || 'DAILY', 'vi')}
                    </span>
                  </td>
                  <td className="px-6 py-4 font-bold text-primary-gold">
                    {b.totalPrice.toLocaleString('vi-VN')} ₫
                  </td>
                  <td className="px-6 py-4">
                    {renderPaymentStatus(b.paymentStatus)}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col items-start gap-1">
                      {renderStatus(b.status)}
                      {renderHoldBadge(b)}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button 
                      className="text-primary-gold hover:underline text-sm font-medium"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedBooking(b);
                      }}
                    >
                      Chi tiết
                    </button>
                  </td>
                </tr>
              ))}
              {initialBookings.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-gray-500">
                    Không tìm thấy đơn đặt phòng nào phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Booking Details Modal */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Chi tiết Đặt phòng</h3>
                <p className="text-sm font-mono text-gray-500">{selectedBooking.id}</p>
              </div>
              <button 
                onClick={() => setSelectedBooking(null)}
                className="text-gray-400 hover:text-gray-600 p-2"
              >
                ✕
              </button>
            </div>
            
            <div className="p-6">
              <div className="grid grid-cols-2 gap-6 mb-8">
                <div>
                  <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">Thông tin Khách</h4>
                  <div className="space-y-2 text-sm">
                    <p><span className="text-gray-500 w-20 inline-block">Họ tên:</span> <span className="font-medium text-gray-900">{selectedBooking.guest.lastName} {selectedBooking.guest.firstName}</span></p>
                    <p><span className="text-gray-500 w-20 inline-block">SĐT:</span> <span className="font-medium text-gray-900">{selectedBooking.guest.phone}</span></p>
                    <p><span className="text-gray-500 w-20 inline-block">Email:</span> <span className="font-medium text-gray-900">{selectedBooking.guest.email}</span></p>
                  </div>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">Thông tin Lưu trú</h4>
                  <div className="space-y-2 text-sm">
                    <p><span className="text-gray-500 w-24 inline-block">Cơ sở:</span> <span className="font-medium text-gray-900">{selectedBooking.room.property.name}</span></p>
                    <p><span className="text-gray-500 w-24 inline-block">Phòng:</span> <span className="font-medium text-gray-900">{selectedBooking.room.name}</span></p>
                    <p>
                      <span className="text-gray-500 w-24 inline-block">Gói:</span>
                      <span className="inline-block px-2 py-0.5 text-xs rounded bg-amber-50 text-amber-900 border border-amber-200/70 font-medium">
                        {getPackageLabel(selectedBooking.bookingType || 'DAILY', 'vi')}
                      </span>
                    </p>
                    <p><span className="text-gray-500 w-24 inline-block">Check-in:</span> <span className="font-medium text-gray-900">{formatVietnamDateTime(new Date(selectedBooking.checkIn), 'vi')}</span></p>
                    <p><span className="text-gray-500 w-24 inline-block">Check-out:</span> <span className="font-medium text-gray-900">{formatVietnamDateTime(new Date(selectedBooking.checkOut), 'vi')}</span></p>
                  </div>
                </div>
              </div>

              <div className="bg-gray-50 p-4 rounded-lg mb-8">
                <div className="flex justify-between items-center gap-2 flex-wrap">
                  <span className="text-gray-600 font-medium">Trạng thái hiện tại:</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {renderStatus(selectedBooking.status)}
                    {renderHoldBadge(selectedBooking)}
                  </div>
                </div>
                <div className="flex justify-between items-center mt-3">
                  <span className="text-gray-600 font-medium">Tổng tiền phòng:</span>
                  <span className="text-xl font-bold text-primary-gold">{selectedBooking.totalPrice.toLocaleString('vi-VN')} ₫</span>
                </div>
                <div className="flex justify-between items-center mt-3 pt-3 border-t border-gray-200">
                  <span className="text-gray-600 font-medium">Thanh toán:</span>
                  <div className="flex items-center gap-3">
                    {renderPaymentStatus(selectedBooking.paymentStatus)}
                    {selectedBooking.paymentStatus !== 'PAID' && (
                      <div className="flex gap-2 ml-2">
                        {selectedBooking.paymentStatus === 'UNPAID' && (
                          <button 
                            onClick={() => handlePaymentChange(selectedBooking.id, 'PARTIAL')}
                            disabled={isUpdating === `payment-${selectedBooking.id}`}
                            className="px-3 py-1 bg-blue-50 text-blue-600 rounded text-xs font-semibold hover:bg-blue-100 border border-blue-200"
                          >
                            Thu cọc
                          </button>
                        )}
                        <button 
                          onClick={() => handlePaymentChange(selectedBooking.id, 'PAID')}
                          disabled={isUpdating === `payment-${selectedBooking.id}`}
                          className="px-3 py-1 bg-green-50 text-green-600 rounded text-xs font-semibold hover:bg-green-100 border border-green-200"
                        >
                          Thu đủ
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                {selectedBooking.specialReq && (
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <span className="text-gray-600 font-medium block mb-1">Ghi chú của khách:</span>
                    <p className="text-sm text-gray-800 italic">&ldquo;{selectedBooking.specialReq}&rdquo;</p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-3 justify-end border-t border-gray-100 pt-6">
                {selectedBooking.status === 'PENDING' && (
                  <>
                    <button 
                      onClick={() => handleStatusChange(selectedBooking.id, 'CANCELLED')}
                      disabled={isUpdating === selectedBooking.id}
                      className="px-4 py-2 border border-red-200 text-red-600 rounded-lg text-sm font-semibold hover:bg-red-50"
                    >
                      Hủy đặt phòng
                    </button>
                    <button 
                      onClick={() => handleStatusChange(selectedBooking.id, 'CONFIRMED')}
                      disabled={isUpdating === selectedBooking.id}
                      className="px-4 py-2 bg-primary-gold text-white rounded-lg text-sm font-semibold hover:bg-primary-gold/90"
                    >
                      Xác nhận Booking
                    </button>
                  </>
                )}
                
                {selectedBooking.status === 'CONFIRMED' && (
                  <>
                    <button 
                      onClick={() => handleStatusChange(selectedBooking.id, 'CANCELLED')}
                      disabled={isUpdating === selectedBooking.id}
                      className="px-4 py-2 border border-red-200 text-red-600 rounded-lg text-sm font-semibold hover:bg-red-50"
                    >
                      Hủy đặt phòng
                    </button>
                    <button 
                      onClick={() => handleStatusChange(selectedBooking.id, 'NO_SHOW')}
                      disabled={isUpdating === selectedBooking.id}
                      className="px-4 py-2 border border-purple-200 text-purple-600 rounded-lg text-sm font-semibold hover:bg-purple-50"
                    >
                      Khách không đến (No-show)
                    </button>
                    <button 
                      onClick={() => handleStatusChange(selectedBooking.id, 'CHECKED_IN')}
                      disabled={isUpdating === selectedBooking.id}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-semibold hover:bg-green-700"
                    >
                      Check-in
                    </button>
                  </>
                )}

                {selectedBooking.status === 'CHECKED_IN' && (
                  <div className="w-full flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      Check-out sẽ tự động chuyển phòng sang trạng thái <strong>Đang dọn dẹp (Housekeeping)</strong>.
                    </p>
                    <button 
                      onClick={() => handleStatusChange(selectedBooking.id, 'CHECKED_OUT')}
                      disabled={isUpdating === selectedBooking.id}
                      title="Check-out và chuyển phòng sang trạng thái Đang dọn dẹp (CLEANING / Housekeeping)"
                      className="px-4 py-2 bg-gray-800 text-white rounded-lg text-sm font-semibold hover:bg-gray-900"
                    >
                      Check-out
                    </button>
                  </div>
                )}

                {(selectedBooking.status === 'CANCELLED' || selectedBooking.status === 'CHECKED_OUT' || selectedBooking.status === 'NO_SHOW') && (
                  <button 
                    onClick={() => setSelectedBooking(null)}
                    className="px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-50"
                  >
                    Đóng
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
