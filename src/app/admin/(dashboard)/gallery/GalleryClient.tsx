'use client';

import React, { useState } from 'react';
import { Upload, Trash2, Loader2 } from 'lucide-react';
import Image from 'next/image';
import { uploadGalleryImages, deleteGalleryImage } from '../../gallery.actions';

import imageCompression from 'browser-image-compression';

type GalleryImage = {
  id: string;
  url: string;
  title: string | null;
  order: number;
};

export default function GalleryClient({ initialImages }: { initialImages: GalleryImage[] }) {
  const [images, setImages] = useState(initialImages);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    
    setIsUploading(true);
    setError(null);
    setUploadStatus('Đang nén ảnh (bước 1/2)...');
    
    try {
      const formData = new FormData();
      const filesArray = Array.from(e.target.files);
      
      const compressPromises = filesArray.map(async (file) => {
        try {
          return await imageCompression(file, {
            maxSizeMB: 1,
            maxWidthOrHeight: 1920,
            useWebWorker: true,
            fileType: 'image/jpeg'
          });
        } catch (err) {
          console.error("Compression error:", err);
          return file; // Fallback to original if compression fails
        }
      });
      
      const compressedFiles = await Promise.all(compressPromises);
      
      compressedFiles.forEach((file) => {
        formData.append('images', file);
      });

      const result = await uploadGalleryImages(formData);
      
      if (result.success) {
        // Reload page to get fresh data
        window.location.reload();
      } else {
        setError(result.error || 'Upload failed');
        setIsUploading(false);
      }
    } catch (err) {
      console.error(err);
      setError('Đã xảy ra lỗi hệ thống khi tải ảnh.');
      setIsUploading(false);
    }
  };

  const handleDelete = async (id: string, url: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa ảnh này?')) return;
    
    // Optimistic UI update
    setImages(images.filter(img => img.id !== id));
    
    const result = await deleteGalleryImage(id, url);
    if (!result.success) {
      alert(result.error);
      // Revert if failed
      window.location.reload();
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Section */}
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer bg-gray-50 hover:bg-gray-100 transition-colors">
          <div className="flex flex-col items-center justify-center pt-5 pb-6">
            {isUploading ? (
              <>
                <Loader2 className="w-8 h-8 mb-3 text-primary-gold animate-spin" />
                <p className="mb-2 text-sm text-gray-500 font-medium">{uploadStatus || 'Đang tải ảnh lên (vui lòng chờ)...'}</p>
              </>
            ) : (
              <>
                <Upload className="w-8 h-8 mb-3 text-gray-400" />
                <p className="mb-2 text-sm text-gray-500"><span className="font-semibold">Nhấn để tải lên</span> hoặc kéo thả</p>
                <p className="text-xs text-gray-500">Hỗ trợ chọn nhiều ảnh cùng lúc (Tối đa ~30 ảnh/lần)</p>
              </>
            )}
          </div>
          <input 
            type="file" 
            className="hidden" 
            multiple 
            accept="image/*" 
            onChange={handleUpload}
            disabled={isUploading}
          />
        </label>
        {error && <p className="mt-2 text-red-500 text-sm">{error}</p>}
      </div>

      {/* Gallery Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {images.map((img) => (
          <div key={img.id} className="relative group rounded-lg overflow-hidden border border-gray-200 aspect-square bg-gray-100">
            <Image
              src={img.url}
              alt={img.title || 'Gallery image'}
              fill
              className="object-cover transition-transform group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <button
                onClick={() => handleDelete(img.id, img.url)}
                className="p-2 bg-red-600 text-white rounded-full hover:bg-red-700 transition-colors"
                title="Xóa ảnh"
              >
                <Trash2 size={18} />
              </button>
            </div>
          </div>
        ))}
      </div>
      
      {images.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          Chưa có ảnh nào trong thư viện.
        </div>
      )}
    </div>
  );
}
