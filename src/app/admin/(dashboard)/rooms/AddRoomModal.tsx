'use client';

import React, { useState } from 'react';
import { createRoom } from '../../actions';

type PropertyOption = {
  id: string;
  name: string;
};

export default function AddRoomModal({ properties }: { properties: PropertyOption[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    try {
      await createRoom(formData);
      setIsOpen(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Đã có lỗi xảy ra');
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
        + Thêm phòng
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h2 className="text-xl font-bold text-gray-900 font-playfair">Thêm phòng mới</h2>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto">
              <form id="add-room-form" onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-100">
                    {error}
                  </div>
                )}
                
                <div>
                  <label htmlFor="propertyId" className="block text-sm font-medium text-gray-700 mb-1">
                    Cơ sở <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="propertyId"
                    name="propertyId"
                    required
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold focus:border-transparent outline-none transition-all"
                  >
                    <option value="">-- Chọn cơ sở --</option>
                    {properties.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                    Tên phòng <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    required
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold focus:border-transparent outline-none transition-all"
                    placeholder="VD: Phòng 101"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="roomType" className="block text-sm font-medium text-gray-700 mb-1">
                      Loại phòng <span className="text-red-500">*</span>
                    </label>
                    <select
                      id="roomType"
                      name="roomType"
                      required
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold focus:border-transparent outline-none transition-all"
                    >
                      <option value="STANDARD">Tiêu chuẩn</option>
                      <option value="DELUXE">Deluxe</option>
                      <option value="SUITE">Suite</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="capacity" className="block text-sm font-medium text-gray-700 mb-1">
                      Sức chứa (người) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      id="capacity"
                      name="capacity"
                      required
                      min="1"
                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold focus:border-transparent outline-none transition-all"
                      placeholder="VD: 2"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="price" className="block text-sm font-medium text-gray-700 mb-1">
                    Giá phòng (VNĐ/đêm) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    id="price"
                    name="price"
                    required
                    min="0"
                    step="1000"
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold focus:border-transparent outline-none transition-all"
                    placeholder="VD: 500000"
                  />
                </div>

                {/* Package & Weekend Pricing */}
                <div className="pt-4 border-t border-gray-100 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">Giá theo gói & Cuối tuần</h3>
                    <p className="text-xs text-gray-500 mt-0.5">Để trống để hệ thống tự tính theo tỷ lệ mặc định từ giá đêm.</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="price2h" className="block text-xs font-medium text-gray-700 mb-1">
                        Gói 2 giờ (VNĐ)
                      </label>
                      <input
                        type="number"
                        id="price2h"
                        name="price2h"
                        min="0"
                        step="1000"
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold focus:border-transparent outline-none transition-all"
                        placeholder="Mặc định 40% giá đêm"
                      />
                    </div>
                    <div>
                      <label htmlFor="price4h" className="block text-xs font-medium text-gray-700 mb-1">
                        Gói 4 giờ (VNĐ)
                      </label>
                      <input
                        type="number"
                        id="price4h"
                        name="price4h"
                        min="0"
                        step="1000"
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold focus:border-transparent outline-none transition-all"
                        placeholder="Mặc định 60% giá đêm"
                      />
                    </div>
                    <div>
                      <label htmlFor="priceDaytime" className="block text-xs font-medium text-gray-700 mb-1">
                        Trong ngày (VNĐ)
                      </label>
                      <input
                        type="number"
                        id="priceDaytime"
                        name="priceDaytime"
                        min="0"
                        step="1000"
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold focus:border-transparent outline-none transition-all"
                        placeholder="Mặc định 70% giá đêm"
                      />
                    </div>
                    <div>
                      <label htmlFor="priceOvernight" className="block text-xs font-medium text-gray-700 mb-1">
                        Qua đêm (VNĐ)
                      </label>
                      <input
                        type="number"
                        id="priceOvernight"
                        name="priceOvernight"
                        min="0"
                        step="1000"
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold focus:border-transparent outline-none transition-all"
                        placeholder="Mặc định 80% giá đêm"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="weekendMultiplier" className="block text-xs font-medium text-gray-700 mb-1">
                      Hệ số cuối tuần
                    </label>
                    <input
                      type="number"
                      id="weekendMultiplier"
                      name="weekendMultiplier"
                      min="1"
                      step="0.05"
                      defaultValue="1.0"
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold focus:border-transparent outline-none transition-all"
                    />
                    <p className="text-[11px] text-gray-500 mt-1">vd: 1.2 = +20% T7/CN</p>
                  </div>
                </div>

                <div>
                  <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
                    Mô tả (không bắt buộc)
                  </label>
                  <textarea
                    id="description"
                    name="description"
                    rows={2}
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold focus:border-transparent outline-none transition-all resize-none"
                    placeholder="Nhập mô tả về phòng..."
                  />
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
                form="add-room-form"
                disabled={isLoading}
                className="px-6 py-2 bg-text-dark text-white rounded font-medium hover:bg-primary-gold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isLoading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></span>
                    Đang lưu...
                  </>
                ) : (
                  'Lưu phòng'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
