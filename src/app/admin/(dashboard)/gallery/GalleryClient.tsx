'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Upload,
  Trash2,
  Loader2,
  ArrowLeft,
  ArrowRight,
  Pencil,
  Check,
  X,
  Images,
} from 'lucide-react';
import Image from 'next/image';
import {
  uploadGalleryImages,
  deleteGalleryImage,
  updateGalleryOrder,
  updateGalleryImageTitle,
} from '../../gallery.actions';
import imageCompression from 'browser-image-compression';

type GalleryImage = {
  id: string;
  url: string;
  title: string | null;
  order: number;
};

export default function GalleryClient({
  initialImages,
}: {
  initialImages: GalleryImage[];
}) {
  const router = useRouter();
  const [images, setImages] = useState<GalleryImage[]>(initialImages);
  const [prevInitialImages, setPrevInitialImages] =
    useState<GalleryImage[]>(initialImages);

  // Sync local state cleanly when server re-renders after router.refresh()
  if (initialImages !== prevInitialImages) {
    setPrevInitialImages(initialImages);
    setImages(initialImages);
  }

  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isReordering, setIsReordering] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState<string>('');
  const [savingTitleId, setSavingTitleId] = useState<string | null>(null);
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
            fileType: 'image/jpeg',
          });
        } catch (err) {
          console.error('Compression error:', err);
          return file; // Fallback to original if compression fails
        }
      });

      const compressedFiles = await Promise.all(compressPromises);

      setUploadStatus('Đang tải ảnh lên máy chủ (bước 2/2)...');
      compressedFiles.forEach((file) => {
        formData.append('images', file);
      });

      const result = await uploadGalleryImages(formData);

      if (result.success) {
        router.refresh();
      } else {
        setError(result.error || 'Upload failed');
      }
    } catch (err) {
      console.error(err);
      setError('Đã xảy ra lỗi hệ thống khi tải ảnh.');
    } finally {
      e.target.value = '';
      setUploadStatus('');
      setIsUploading(false);
    }
  };

  const handleDelete = async (id: string, url: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa ảnh này?')) return;

    setError(null);
    const previousImages = images;
    setImages((prev) => prev.filter((img) => img.id !== id));

    const result = await deleteGalleryImage(id, url);
    if (!result.success) {
      setError(result.error || 'Không thể xóa ảnh.');
      setImages(previousImages);
    } else {
      router.refresh();
    }
  };

  const handleMove = async (index: number, direction: 'left' | 'right') => {
    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= images.length || isReordering) {
      return;
    }

    setError(null);
    setIsReordering(true);

    const previousImages = images;
    const swapped = [...images];
    [swapped[index], swapped[targetIndex]] = [
      swapped[targetIndex],
      swapped[index],
    ];
    const reindexed = swapped.map((img, idx) => ({
      ...img,
      order: idx + 1,
    }));

    setImages(reindexed);

    try {
      const result = await updateGalleryOrder(
        reindexed.map((img) => ({ id: img.id, order: img.order }))
      );
      if (!result.success) {
        setImages(previousImages);
        setError(result.error || 'Không thể cập nhật thứ tự ảnh.');
      } else {
        router.refresh();
      }
    } catch {
      setImages(previousImages);
      setError('Đã xảy ra lỗi khi sắp xếp ảnh.');
    } finally {
      setIsReordering(false);
    }
  };

  const startEditingTitle = (img: GalleryImage) => {
    setError(null);
    setEditingId(img.id);
    setEditingTitle(img.title || '');
  };

  const cancelEditingTitle = () => {
    setEditingId(null);
    setEditingTitle('');
  };

  const handleSaveTitle = async (id: string) => {
    const trimmed = editingTitle.trim();
    setSavingTitleId(id);
    setError(null);

    try {
      const result = await updateGalleryImageTitle(id, trimmed);
      if (result.success) {
        setImages((prev) =>
          prev.map((img) => (img.id === id ? { ...img, title: trimmed } : img))
        );
        setEditingId(null);
        setEditingTitle('');
        router.refresh();
      } else {
        setError(result.error || 'Không thể cập nhật tiêu đề ảnh.');
      }
    } catch {
      setError('Đã xảy ra lỗi khi cập nhật tiêu đề ảnh.');
    } finally {
      setSavingTitleId(null);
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
                <p className="mb-2 text-sm text-gray-500 font-medium">
                  {uploadStatus || 'Đang tải ảnh lên (vui lòng chờ)...'}
                </p>
              </>
            ) : (
              <>
                <Upload className="w-8 h-8 mb-3 text-gray-400" />
                <p className="mb-2 text-sm text-gray-500">
                  <span className="font-semibold">Nhấn để tải lên</span> hoặc
                  kéo thả
                </p>
                <p className="text-xs text-gray-500">
                  Hỗ trợ chọn nhiều ảnh cùng lúc (Tối đa ~30 ảnh/lần)
                </p>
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
        {error && <p className="mt-3 text-red-600 text-sm">{error}</p>}
      </div>

      {/* Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600">
        <div className="inline-flex items-center gap-2 font-medium text-gray-800">
          <Images className="w-4 h-4 text-primary-gold" />
          <span>Tổng cộng {images.length} ảnh</span>
        </div>
        {images.length > 1 && (
          <p className="text-xs text-gray-500">
            Dùng nút ← / → trên từng ảnh để thay đổi thứ tự hiển thị.
          </p>
        )}
      </div>

      {/* Gallery Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {images.map((img, idx) => {
          const isEditing = editingId === img.id;
          const isSavingTitle = savingTitleId === img.id;

          return (
            <div
              key={img.id}
              className="bg-white rounded-lg overflow-hidden border border-gray-200 shadow-sm flex flex-col"
            >
              <div className="relative aspect-square bg-gray-100 group overflow-hidden">
                <Image
                  src={img.url}
                  alt={img.title || `Gallery image ${idx + 1}`}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 33vw, 20vw"
                  className="object-cover transition-transform group-hover:scale-105"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 text-xs font-semibold bg-black/65 text-white rounded">
                  #{idx + 1}
                </span>
              </div>

              <div className="p-2.5 space-y-2 border-t border-gray-100 flex-1 flex flex-col justify-between">
                {/* Inline Title / Alt Editor */}
                {isEditing ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveTitle(img.id);
                        } else if (e.key === 'Escape') {
                          cancelEditingTitle();
                        }
                      }}
                      placeholder="Nhập tiêu đề / alt ảnh..."
                      disabled={isSavingTitle}
                      autoFocus
                      className="flex-1 min-w-0 px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:border-primary-gold"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveTitle(img.id)}
                      disabled={isSavingTitle}
                      className="p-1 bg-emerald-600 text-white rounded hover:bg-emerald-700 disabled:opacity-50"
                      title="Lưu tiêu đề"
                      aria-label="Lưu tiêu đề"
                    >
                      {isSavingTitle ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditingTitle}
                      disabled={isSavingTitle}
                      className="p-1 bg-gray-100 text-gray-600 rounded hover:bg-gray-200 disabled:opacity-50"
                      title="Hủy"
                      aria-label="Hủy"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-1.5 min-h-[26px]">
                    <p
                      className={`text-xs truncate ${
                        img.title ? 'text-gray-700' : 'text-gray-400 italic'
                      }`}
                      title={img.title || 'Chưa có tiêu đề'}
                    >
                      {img.title || 'Chưa có tiêu đề'}
                    </p>
                    <button
                      type="button"
                      onClick={() => startEditingTitle(img)}
                      className="p-1 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded shrink-0 transition-colors"
                      title="Sửa tiêu đề / alt"
                      aria-label="Sửa tiêu đề / alt"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Order & Delete Controls */}
                <div className="flex items-center justify-between pt-1.5 border-t border-gray-100">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 'left')}
                      disabled={idx === 0 || isReordering}
                      className="p-1.5 text-gray-600 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                      title="Di chuyển sang trái"
                      aria-label="Di chuyển sang trái"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 'right')}
                      disabled={idx === images.length - 1 || isReordering}
                      className="p-1.5 text-gray-600 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                      title="Di chuyển sang phải"
                      aria-label="Di chuyển sang phải"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(img.id, img.url)}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
                    title="Xóa ảnh"
                    aria-label="Xóa ảnh"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {images.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          Chưa có ảnh nào trong thư viện.
        </div>
      )}
    </div>
  );
}
