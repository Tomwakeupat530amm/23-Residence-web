'use client';

import React, { useState, useEffect } from 'react';
import { format, differenceInDays, addDays, startOfDay } from 'date-fns';
import { X, Calendar, User, Phone, Mail, CreditCard, Loader2 } from 'lucide-react';
import { createManualBooking } from '../../actions';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  room: { id: string; name: string; price: number } | null;
  checkInDate: Date | null;
};

const SOURCES = [
  { value: 'WALK_IN', label: 'Khách vãng lai' },
  { value: 'ZALO', label: 'Zalo' },
  { value: 'FACEBOOK', label: 'Facebook' },
  { value: 'OTA', label: 'OTA (Agoda, Booking...)' },
  { value: 'MANUAL', label: 'Khác' },
];

export default function CreateBookingModal({ isOpen, onClose, room, checkInDate }: Props) {
  const [checkOut, setCheckOut] = useState<string>('');
  const [totalPrice, setTotalPrice] = useState<number>(0);
  const [isManualPrice, setIsManualPrice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Reset form when opened
  useEffect(() => {
    if (isOpen && checkInDate) {
      const nextDay = addDays(checkInDate, 1);
      setCheckOut(format(nextDay, 'yyyy-MM-dd'));
      setIsManualPrice(false);
      setError('');
    }
  }, [isOpen, checkInDate]);

  // Auto calculate price
  useEffect(() => {
    if (!isManualPrice && checkInDate && checkOut && room) {
      const outDate = new Date(checkOut);
      const nights = differenceInDays(startOfDay(outDate), startOfDay(checkInDate));
      if (nights > 0) {
        setTotalPrice(nights * room.price);
      } else {
        setTotalPrice(0);
      }
    }
  }, [checkOut, checkInDate, room, isManualPrice]);

  if (!isOpen || !room || !checkInDate) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError('');

    const formData = new FormData(e.currentTarget);
    formData.append('roomId', room!.id);
    formData.append('checkIn', checkInDate!.toISOString());
    formData.append('totalPrice', totalPrice.toString());

    try {
      await createManualBooking(formData);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Có lỗi xảy ra khi tạo đơn');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        <div className="sticky top-0 bg-white border-b border-gray-100 p-4 sm:p-6 flex justify-between items-start z-10">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Tạo đơn đặt phòng</h2>
            <p className="text-sm text-gray-500 mt-1">Phòng: <span className="font-semibold text-gray-900">{room.name}</span></p>
          </div>
          <button 
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-6">
          {error && (
            <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm border border-red-100">
              {error}
            </div>
          )}

          {/* Guest Info */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <User className="w-4 h-4 text-blue-600" />
              Thông tin khách hàng
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Họ và Tên lót</label>
                <input type="text" name="lastName" required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm" placeholder="VD: Nguyễn Văn" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Tên</label>
                <input type="text" name="firstName" required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm" placeholder="VD: A" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Số điện thoại</label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input type="tel" name="phone" required className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm" placeholder="09xxxx" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Email (Không bắt buộc)</label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input type="email" name="email" className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm" placeholder="email@example.com" />
                </div>
              </div>
            </div>
          </div>

          {/* Booking Info */}
          <div className="space-y-4 pt-4 border-t border-gray-100">
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-purple-600" />
              Thông tin lưu trú
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Ngày Check-in</label>
                <input type="text" value={format(checkInDate, 'dd/MM/yyyy')} disabled className="w-full px-3 py-2 border border-gray-200 bg-gray-50 rounded-lg text-sm text-gray-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Ngày Check-out</label>
                <input 
                  type="date" 
                  name="checkOut" 
                  required 
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  min={format(addDays(checkInDate, 1), 'yyyy-MM-dd')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 text-sm" 
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-700 mb-1">Yêu cầu đặc biệt (Ghi chú)</label>
                <textarea name="specialReq" rows={2} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 text-sm" placeholder="Ghi chú về khách hàng, bữa ăn..." />
              </div>
            </div>
          </div>

          {/* Financials & Source */}
          <div className="space-y-4 pt-4 border-t border-gray-100">
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-600" />
              Thanh toán & Nguồn
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Nguồn đơn</label>
                <select name="source" className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm bg-white">
                  {SOURCES.map(s => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Trạng thái thanh toán</label>
                <select name="paymentStatus" className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm bg-white">
                  <option value="UNPAID">Chưa thanh toán</option>
                  <option value="PARTIAL">Thanh toán 1 phần</option>
                  <option value="PAID">Đã tất toán</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Tổng tiền (VNĐ)</label>
                <input 
                  type="number" 
                  required 
                  value={totalPrice}
                  onChange={(e) => {
                    setTotalPrice(Number(e.target.value));
                    setIsManualPrice(true);
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm font-medium text-emerald-700" 
                />
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-gray-100 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed shadow-sm"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Đang tạo...' : 'Tạo đơn đặt phòng'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
