'use client';

import React, { useState } from 'react';
import { updatePropertyDetails, uploadPropertyImage, deletePropertyImage } from '../../../actions';
import Image from 'next/image';
import imageCompression from 'browser-image-compression';

type PropertyProps = {
  id: string;
  name: string;
  address: string;
  description: string | null;
  status: string;
  coverImage: string | null;
  galleryImages: string[];
  priceRange: string | null;
  area: string | null;
  capacityRange: string | null;
  badge: string | null;
  amenities: any;
  nearby: string[];
};

export default function EditPropertyForm({ property }: { property: PropertyProps }) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const defaultAmenities = property.amenities 
    ? (property.amenities as any[]).map(a => `${a.name}|${a.icon}`).join('\n')
    : '';
  
  const defaultNearby = property.nearby ? property.nearby.join('\n') : '';

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    const formData = new FormData(e.currentTarget);
    
    // Parse amenities
    const amenitiesText = formData.get('amenitiesText') as string;
    const amenities = amenitiesText.split('\n').filter(a => a.trim() !== '').map(a => {
      const parts = a.split('|');
      return { name: parts[0].trim(), icon: parts[1] ? parts[1].trim() : 'check' };
    });
    formData.set('amenities', JSON.stringify(amenities));

    // Parse nearby
    const nearbyText = formData.get('nearbyText') as string;
    const nearby = nearbyText.split('\n').filter(n => n.trim() !== '').map(n => n.trim());
    formData.set('nearby', JSON.stringify(nearby));

    try {
      await updatePropertyDetails(property.id, formData);
      setSuccess('Đã cập nhật thông tin thành công!');
    } catch (err: any) {
      setError(err.message || 'Đã có lỗi xảy ra');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsLoading(true);
      const compressedFile = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
      });

      const data = new FormData();
      data.append('file', compressedFile, file.name);
      data.append('propertyId', property.id);
      data.append('type', 'cover');
      await uploadPropertyImage(data);
      window.location.reload();
    } catch (err: any) {
      alert(err.message);
      setIsLoading(false);
    }
  }

  async function handleGalleryUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsLoading(true);
      const compressedFile = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
      });

      const data = new FormData();
      data.append('file', compressedFile, file.name);
      data.append('propertyId', property.id);
      data.append('type', 'gallery');
      await uploadPropertyImage(data);
      window.location.reload();
    } catch (err: any) {
      alert(err.message);
      setIsLoading(false);
    }
  }

  async function handleDeleteImage(url: string, type: 'cover' | 'gallery') {
    if (!confirm('Bạn có chắc chắn muốn xóa ảnh này?')) return;
    try {
      setIsLoading(true);
      await deletePropertyImage(property.id, url, type);
      window.location.reload();
    } catch (err: any) {
      alert(err.message);
      setIsLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden p-6 font-sans">
      <form onSubmit={handleSubmit} className="space-y-8">
        
        {/* Cover Image Section */}
        <section className="space-y-4">
          <h3 className="text-lg font-bold border-b pb-2">1. Ảnh bìa (Hiển thị thẻ)</h3>
          <div className="flex gap-4 items-start">
            {property.coverImage ? (
              <div className="relative w-64 h-40 group rounded-lg overflow-hidden border">
                <Image src={property.coverImage} alt="Cover" fill sizes="(max-width: 768px) 100vw, 300px" className="object-cover" />
                <button
                  type="button"
                  onClick={() => handleDeleteImage(property.coverImage!, 'cover')}
                  className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  Xóa ảnh
                </button>
              </div>
            ) : (
              <div className="w-64 h-40 bg-gray-100 rounded-lg border flex items-center justify-center text-gray-400">
                Chưa có ảnh bìa
              </div>
            )}
            
            <div>
              <label className={`block px-4 py-2 bg-gray-100 rounded text-sm font-medium transition-colors ${isLoading ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-200 cursor-pointer'}`}>
                {isLoading ? 'Đang xử lý...' : 'Tải ảnh lên'}
                <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} disabled={isLoading} />
              </label>
              <p className="text-xs text-gray-500 mt-2">Tỉ lệ khuyên dùng: 4:3 hoặc 3:2.</p>
            </div>
          </div>
        </section>

        {/* Info Section */}
        <section className="space-y-4">
          <h3 className="text-lg font-bold border-b pb-2">2. Thông tin chung</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tên cơ sở *</label>
              <input type="text" name="name" defaultValue={property.name} required className="w-full px-3 py-2 border rounded-md" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Địa chỉ *</label>
              <input type="text" name="address" defaultValue={property.address} required className="w-full px-3 py-2 border rounded-md" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Giá hiển thị (chỉ từ)</label>
              <input type="text" name="priceRange" defaultValue={property.priceRange || ''} placeholder="VD: 600.000" className="w-full px-3 py-2 border rounded-md" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Diện tích</label>
              <input type="text" name="area" defaultValue={property.area || ''} placeholder="VD: 25 - 50 m²" className="w-full px-3 py-2 border rounded-md" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Sức chứa</label>
              <input type="text" name="capacityRange" defaultValue={property.capacityRange || ''} placeholder="VD: 1 - 2 Khách" className="w-full px-3 py-2 border rounded-md" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nhãn dán (Badge)</label>
              <input type="text" name="badge" defaultValue={property.badge || ''} placeholder="VD: Cơ sở mới" className="w-full px-3 py-2 border rounded-md" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Trạng thái</label>
              <select name="status" defaultValue={property.status} className="w-full px-3 py-2 border rounded-md">
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="INACTIVE">Ngưng hoạt động</option>
              </select>
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Mô tả (Giới thiệu không gian)</label>
            <textarea name="description" defaultValue={property.description || ''} rows={4} className="w-full px-3 py-2 border rounded-md"></textarea>
          </div>
        </section>

        {/* Lists Section */}
        <section className="space-y-4">
          <h3 className="text-lg font-bold border-b pb-2">3. Tiện ích & Vị trí lân cận</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tiện ích (Mỗi dòng 1 cái, định dạng: Tên | icon)</label>
              <p className="text-xs text-gray-500 mb-2">Các icon hỗ trợ: wifi, wind, tv, coffee, utensils, key, sparkles, check.</p>
              <textarea name="amenitiesText" defaultValue={defaultAmenities} rows={6} className="w-full px-3 py-2 border rounded-md font-mono text-sm" placeholder="Wifi Tốc Độ Cao | wifi&#10;Điều Hòa 2 Chiều | wind"></textarea>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Điểm đến lân cận (Mỗi dòng 1 điểm)</label>
              <textarea name="nearbyText" defaultValue={defaultNearby} rows={7} className="w-full px-3 py-2 border rounded-md font-mono text-sm" placeholder="Trung tâm thương mại Lotte&#10;Hồ Tây"></textarea>
            </div>
          </div>
        </section>

        {/* Gallery Section */}
        <section className="space-y-4">
          <h3 className="text-lg font-bold border-b pb-2">4. Thư viện ảnh chi tiết</h3>
          <div className="flex gap-4 items-center">
            <label className={`block px-4 py-2 bg-gray-100 rounded text-sm font-medium transition-colors ${isLoading ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-200 cursor-pointer'}`}>
              {isLoading ? 'Đang xử lý...' : '+ Tải thêm ảnh'}
              <input type="file" accept="image/*" className="hidden" onChange={handleGalleryUpload} disabled={isLoading} />
            </label>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {(property.galleryImages || []).map((img, idx) => (
              <div key={idx} className="relative aspect-square group rounded-lg overflow-hidden border">
                <Image src={img} alt={`Gallery ${idx}`} fill sizes="(max-width: 768px) 50vw, 200px" className="object-cover" />
                <button
                  type="button"
                  onClick={() => handleDeleteImage(img, 'gallery')}
                  className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  Xóa
                </button>
              </div>
            ))}
          </div>
        </section>

        {error && <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded">{error}</div>}
        {success && <div className="p-3 bg-green-50 text-green-700 border border-green-200 rounded">{success}</div>}

        <div className="pt-6 border-t flex justify-end">
          <button type="submit" disabled={isLoading} className="px-6 py-2 bg-primary-gold hover:bg-[#b09349] text-white rounded font-medium disabled:opacity-50 transition-colors">
            {isLoading ? 'Đang lưu...' : 'Lưu Thay Đổi'}
          </button>
        </div>
      </form>
    </div>
  );
}
