'use client';

import React, { useState } from 'react';
import { createManualBooking } from '../../actions';

type RoomOption = {
  id: string;
  name: string;
  property: {
    name: string;
  };
};

export default function AddBookingModal({ rooms }: { rooms: RoomOption[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    try {
      await createManualBooking(formData);
      setIsOpen(false);
    } catch (err: any) {
      setError(err.message || 'Đã có lỗi xảy ra');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="px-4 py-2 bg-text-dark text-white rounded text-sm font-semibold hover:bg-primary-gold transition-colors"
      >
        + Đặt phòng thủ công
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h2 className="text-xl font-bold text-gray-900 font-playfair">Tạo đơn Đặt phòng thủ công</h2>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto">
              <form id="add-booking-form" onSubmit={handleSubmit} className="space-y-6">
                {error && (
                  <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-100">
                    {error}
                  </div>
                )}
                
                <div className="bg-gray-50 p-4 rounded-lg border border-gray-100 space-y-4">
                  <h3 className="font-semibold text-gray-900">1. Thông tin Khách hàng</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="lastName" className="block text-sm font-medium text-gray-700 mb-1">
                        Họ <span className="text-red-500">*</span>
                      </label>
                      <input type="text" id="lastName" name="lastName" required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                    </div>
                    <div>
                      <label htmlFor="firstName" className="block text-sm font-medium text-gray-700 mb-1">
                        Tên <span className="text-red-500">*</span>
                      </label>
                      <input type="text" id="firstName" name="firstName" required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
                        Số điện thoại <span className="text-red-500">*</span>
                      </label>
                      <input type="tel" id="phone" name="phone" required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                    </div>
                    <div>
                      <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                        Email (nếu có)
                      </label>
                      <input type="email" id="email" name="email" className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                    </div>
                  </div>
                </div>

                <div className="bg-gray-50 p-4 rounded-lg border border-gray-100 space-y-4">
                  <h3 className="font-semibold text-gray-900">2. Chi tiết Đặt phòng</h3>
                  <div>
                    <label htmlFor="roomId" className="block text-sm font-medium text-gray-700 mb-1">
                      Phòng <span className="text-red-500">*</span>
                    </label>
                    <select id="roomId" name="roomId" required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none">
                      <option value="">-- Chọn phòng --</option>
                      {rooms.map(r => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.property.name})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="checkIn" className="block text-sm font-medium text-gray-700 mb-1">
                        Ngày nhận phòng <span className="text-red-500">*</span>
                      </label>
                      <input type="datetime-local" id="checkIn" name="checkIn" required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                    </div>
                    <div>
                      <label htmlFor="checkOut" className="block text-sm font-medium text-gray-700 mb-1">
                        Ngày trả phòng <span className="text-red-500">*</span>
                      </label>
                      <input type="datetime-local" id="checkOut" name="checkOut" required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="totalPrice" className="block text-sm font-medium text-gray-700 mb-1">
                        Tổng tiền (VNĐ) <span className="text-red-500">*</span>
                      </label>
                      <input type="number" id="totalPrice" name="totalPrice" required min="0" step="1000" className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                    </div>
                    <div>
                      <label htmlFor="paymentStatus" className="block text-sm font-medium text-gray-700 mb-1">
                        Trạng thái thanh toán
                      </label>
                      <select id="paymentStatus" name="paymentStatus" className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none">
                        <option value="UNPAID">Chưa thanh toán</option>
                        <option value="PARTIAL">Đã cọc</option>
                        <option value="PAID">Đã thanh toán đủ</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="specialReq" className="block text-sm font-medium text-gray-700 mb-1">
                      Ghi chú
                    </label>
                    <textarea id="specialReq" name="specialReq" rows={2} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none resize-none" placeholder="Ví dụ: Cần dọn phòng sớm, extra bed..." />
                  </div>
                </div>
              </form>
            </div>

            <div className="p-6 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 text-gray-600 hover:text-gray-900 font-medium transition-colors"
                disabled={isLoading}
              >
                Hủy
              </button>
              <button
                type="submit"
                form="add-booking-form"
                disabled={isLoading}
                className="px-6 py-2 bg-text-dark text-white rounded font-medium hover:bg-primary-gold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isLoading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></span>
                    Đang xử lý...
                  </>
                ) : (
                  'Tạo Booking'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
