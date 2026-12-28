'use client';

import React, { useState } from 'react';
import { updateRoom, uploadRoomImage, deleteRoomImage, setRoomCoverImage } from '../../actions';
import imageCompression from 'browser-image-compression';

type PropertyOption = {
  id: string;
  name: string;
};

type Room = {
  id: string;
  name: string;
  roomType: string;
  price: number;
  price2h?: number | null;
  price4h?: number | null;
  priceDaytime?: number | null;
  priceOvernight?: number | null;
  weekendMultiplier?: number | null;
  capacity: number;
  description: string;
  status: string;
  images: string[];
  area?: string | null;
  bedType?: string | null;
  amenities?: unknown;
};

export default function EditRoomModal({ 
  room,
  properties 
}: { 
  room: Room;
  properties: PropertyOption[] 
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [priceStr, setPriceStr] = useState(new Intl.NumberFormat('en-US').format(room.price || 0));

  // Image management state
  const [images, setImages] = useState<string[]>(room.images || []);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    try {
      await updateRoom(room.id, formData);
      setIsOpen(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Đã có lỗi xảy ra');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadError(null);
    
    try {
      const compressedFile = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
      });

      const formData = new FormData();
      formData.append('file', compressedFile, file.name);

      const url = await uploadRoomImage(room.id, formData);
      setImages((prev) => [...prev, url]);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Lỗi khi upload ảnh');
    } finally {
      setIsUploading(false);
      // Reset input
      e.target.value = '';
    }
  }

  async function handleDeleteImage(imageUrl: string) {
    if (!confirm('Bạn có chắc chắn muốn xóa ảnh này?')) return;
    
    try {
      await deleteRoomImage(room.id, imageUrl);
      setImages((prev) => prev.filter((url) => url !== imageUrl));
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Lỗi khi xóa ảnh');
    }
  }

  async function handleSetCover(imageUrl: string) {
    try {
      await setRoomCoverImage(room.id, imageUrl);
      setImages((prev) => {
        const others = prev.filter((url) => url !== imageUrl);
        return [imageUrl, ...others];
      });
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Lỗi khi đổi ảnh đại diện');
    }
  }

  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/[^0-9]/g, '');
    if (val) {
      setPriceStr(new Intl.NumberFormat('en-US').format(parseInt(val, 10)));
    } else {
      setPriceStr('');
    }
  };

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="text-primary-gold hover:underline text-sm font-medium"
      >
        Sửa
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm text-left">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h2 className="text-xl font-bold text-gray-900 font-playfair">Sửa thông tin phòng</h2>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              
              {/* IMAGE UPLOAD SECTION */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wider">Hình ảnh phòng</h3>
                
                {uploadError && (
                  <div className="p-2 bg-red-50 text-red-700 text-xs rounded border border-red-100">
                    {uploadError}
                  </div>
                )}
                
                <div className="grid grid-cols-3 gap-2">
                  {images.map((imgUrl, idx) => (
                    <div key={idx} className="relative aspect-square rounded-md overflow-hidden bg-gray-100 border border-gray-200 group">
                      <img src={imgUrl} alt={`Room image ${idx}`} className="w-full h-full object-cover" />
                      
                      {idx > 0 && (
                        <button 
                          type="button"
                          onClick={() => handleSetCover(imgUrl)}
                          className="absolute top-1 left-1 w-6 h-6 bg-blue-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Đặt làm ảnh đại diện"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
                            <path fillRule="evenodd" d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" clipRule="evenodd" />
                          </svg>
                        </button>
                      )}

                      <button 
                        type="button"
                        onClick={() => handleDeleteImage(imgUrl)}
                        className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Xóa ảnh"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  
                  <label className="relative aspect-square rounded-md border-2 border-dashed border-gray-300 hover:border-primary-gold bg-gray-50 flex flex-col items-center justify-center cursor-pointer transition-colors">
                    {isUploading ? (
                      <span className="w-5 h-5 border-2 border-gray-300 border-t-primary-gold rounded-full animate-spin"></span>
                    ) : (
                      <>
                        <span className="text-2xl text-gray-400 mb-1">+</span>
                        <span className="text-xs text-gray-500 font-medium">Tải lên</span>
                      </>
                    )}
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      onChange={handleFileUpload}
                      disabled={isUploading}
                    />
                  </label>
                </div>
                <p className="text-[11px] text-gray-500">Hệ thống sẽ tự động nén và tối ưu ảnh. Ảnh đầu tiên là ảnh đại diện.</p>
              </div>

              <div className="w-full h-px bg-gray-100"></div>

              {/* FORM SECTION */}
              <form id={`edit-room-form-${room.id}`} onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-100">
                    {error}
                  </div>
                )}
                
                <div>
                  <label htmlFor={`name-${room.id}`} className="block text-sm font-medium text-gray-700 mb-1">
                    Tên phòng <span className="text-red-500">*</span>
                  </label>
                  <input type="text" id={`name-${room.id}`} name="name" defaultValue={room.name} required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor={`roomType-${room.id}`} className="block text-sm font-medium text-gray-700 mb-1">
                      Loại phòng <span className="text-red-500">*</span>
                    </label>
                    <select id={`roomType-${room.id}`} name="roomType" defaultValue={room.roomType} required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none">
                      <option value="STANDARD">Tiêu chuẩn</option>
                      <option value="DELUXE">Deluxe</option>
                      <option value="SUITE">Suite</option>
                      <option value="STUDIO">Studio</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`status-${room.id}`} className="block text-sm font-medium text-gray-700 mb-1">
                      Trạng thái <span className="text-red-500">*</span>
                    </label>
                    <select id={`status-${room.id}`} name="status" defaultValue={room.status} required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none">
                      <option value="AVAILABLE">Đang trống</option>
                      <option value="OCCUPIED">Đang ở</option>
                      <option value="CLEANING">Đang dọn dẹp</option>
                      <option value="MAINTENANCE">Bảo trì</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor={`price-${room.id}`} className="block text-sm font-medium text-gray-700 mb-1">
                      Giá theo đêm (VNĐ) <span className="text-red-500">*</span>
                    </label>
                    <input type="text" id={`price-${room.id}`} name="price" value={priceStr} onChange={handlePriceChange} required className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                  </div>
                  <div>
                    <label htmlFor={`capacity-${room.id}`} className="block text-sm font-medium text-gray-700 mb-1">
                      Sức chứa (người) <span className="text-red-500">*</span>
                    </label>
                    <input type="number" id={`capacity-${room.id}`} name="capacity" defaultValue={room.capacity} required min="1" className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                  </div>
                </div>

                {/* Package & Weekend Pricing */}
                <div className="pt-4 border-t border-gray-100 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">Giá theo gói & Cuối tuần</h3>
                    <p className="text-xs text-gray-500 mt-0.5">Để trống để hệ thống tự tính theo tỷ lệ mặc định từ giá đêm.</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor={`price2h-${room.id}`} className="block text-xs font-medium text-gray-700 mb-1">
                        Gói 2 giờ (VNĐ)
                      </label>
                      <input
                        type="number"
                        id={`price2h-${room.id}`}
                        name="price2h"
                        min="0"
                        step="1000"
                        defaultValue={room.price2h ?? ''}
                        placeholder="Mặc định 40% giá đêm"
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor={`price4h-${room.id}`} className="block text-xs font-medium text-gray-700 mb-1">
                        Gói 4 giờ (VNĐ)
                      </label>
                      <input
                        type="number"
                        id={`price4h-${room.id}`}
                        name="price4h"
                        min="0"
                        step="1000"
                        defaultValue={room.price4h ?? ''}
                        placeholder="Mặc định 60% giá đêm"
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor={`priceDaytime-${room.id}`} className="block text-xs font-medium text-gray-700 mb-1">
                        Trong ngày (VNĐ)
                      </label>
                      <input
                        type="number"
                        id={`priceDaytime-${room.id}`}
                        name="priceDaytime"
                        min="0"
                        step="1000"
                        defaultValue={room.priceDaytime ?? ''}
                        placeholder="Mặc định 70% giá đêm"
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor={`priceOvernight-${room.id}`} className="block text-xs font-medium text-gray-700 mb-1">
                        Qua đêm (VNĐ)
                      </label>
                      <input
                        type="number"
                        id={`priceOvernight-${room.id}`}
                        name="priceOvernight"
                        min="0"
                        step="1000"
                        defaultValue={room.priceOvernight ?? ''}
                        placeholder="Mặc định 80% giá đêm"
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor={`weekendMultiplier-${room.id}`} className="block text-xs font-medium text-gray-700 mb-1">
                      Hệ số cuối tuần
                    </label>
                    <input
                      type="number"
                      id={`weekendMultiplier-${room.id}`}
                      name="weekendMultiplier"
                      min="1"
                      step="0.05"
                      defaultValue={room.weekendMultiplier ?? 1.0}
                      className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none"
                    />
                    <p className="text-[11px] text-gray-500 mt-1">vd: 1.2 = +20% T7/CN</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor={`area-${room.id}`} className="block text-sm font-medium text-gray-700 mb-1">
                      Diện tích
                    </label>
                    <input type="text" id={`area-${room.id}`} name="area" defaultValue={room.area || ''} placeholder="vd: 35m2" className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                  </div>
                  <div>
                    <label htmlFor={`bedType-${room.id}`} className="block text-sm font-medium text-gray-700 mb-1">
                      Loại giường
                    </label>
                    <input type="text" id={`bedType-${room.id}`} name="bedType" defaultValue={room.bedType || ''} placeholder="vd: 1 Giường đôi lớn" className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                  </div>
                </div>

                <div>
                  <label htmlFor={`amenities-${room.id}`} className="block text-sm font-medium text-gray-700 mb-1">
                    Tiện ích <span className="font-normal text-gray-500">(cách nhau bằng dấu phẩy)</span>
                  </label>
                  <input type="text" id={`amenities-${room.id}`} name="amenities" defaultValue={(Array.isArray(room.amenities) ? room.amenities : []).join(', ')} placeholder="vd: Bồn tắm, Ban công, Bếp riêng" className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none" />
                </div>

                <div>
                  <label htmlFor={`description-${room.id}`} className="block text-sm font-medium text-gray-700 mb-1">
                    Mô tả
                  </label>
                  <textarea id={`description-${room.id}`} name="description" defaultValue={room.description} rows={3} className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-gold outline-none resize-none" />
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
                form={`edit-room-form-${room.id}`}
                disabled={isLoading}
                className="px-6 py-2 bg-text-dark text-white rounded font-medium hover:bg-primary-gold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isLoading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></span>
                    Đang lưu...
                  </>
                ) : (
                  'Lưu thay đổi'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
