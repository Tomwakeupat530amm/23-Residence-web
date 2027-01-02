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
  CheckCircle2,
  AlertCircle,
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
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;

    setIsUploading(true);
    setBanner(null);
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
        setBanner({
          type: 'success',
          message: `Đã tải lên thành công ${filesArray.length} ảnh vào thư viện.`,
        });
        router.refresh();
      } else {
        setBanner({
          type: 'error',
          message: result.error || 'Không thể tải ảnh lên.',
        });
      }
    } catch (err) {
      console.error(err);
      setBanner({
        type: 'error',
        message: 'Đã xảy ra lỗi hệ thống khi tải ảnh.',
      });
    } finally {
      e.target.value = '';
      setUploadStatus('');
      setIsUploading(false);
    }
  };

  const handleConfirmDelete = async (id: string, url: string) => {
    setBanner(null);
    setDeletingId(id);
    const previousImages = images;
    setImages((prev) => prev.filter((img) => img.id !== id));

    try {
      const result = await deleteGalleryImage(id, url);
      if (!result.success) {
        setBanner({
          type: 'error',
          message: result.error || 'Không thể xóa ảnh.',
        });
        setImages(previousImages);
      } else {
        setConfirmDeleteId(null);
        setBanner({
          type: 'success',
          message: 'Đã xóa ảnh khỏi thư viện.',
        });
        router.refresh();
      }
    } catch {
      setImages(previousImages);
      setBanner({
        type: 'error',
        message: 'Đã xảy ra lỗi hệ thống khi xóa ảnh.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleMove = async (index: number, direction: 'left' | 'right') => {
    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= images.length || isReordering) {
      return;
    }

    setBanner(null);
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
        setBanner({
          type: 'error',
          message: result.error || 'Không thể cập nhật thứ tự ảnh.',
        });
      } else {
        router.refresh();
      }
    } catch {
      setImages(previousImages);
      setBanner({
        type: 'error',
        message: 'Đã xảy ra lỗi khi sắp xếp ảnh.',
      });
    } finally {
      setIsReordering(false);
    }
  };

  const startEditingTitle = (img: GalleryImage) => {
    setBanner(null);
    setConfirmDeleteId(null);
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
    setBanner(null);

    try {
      const result = await updateGalleryImageTitle(id, trimmed);
      if (result.success) {
        setImages((prev) =>
          prev.map((img) => (img.id === id ? { ...img, title: trimmed } : img))
        );
        setEditingId(null);
        setEditingTitle('');
        setBanner({
          type: 'success',
          message: 'Đã cập nhật tiêu đề ảnh.',
        });
        router.refresh();
      } else {
        setBanner({
          type: 'error',
          message: result.error || 'Không thể cập nhật tiêu đề ảnh.',
        });
      }
    } catch {
      setBanner({
        type: 'error',
        message: 'Đã xảy ra lỗi khi cập nhật tiêu đề ảnh.',
      });
    } finally {
      setSavingTitleId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Inline Success / Error Banner */}
      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Đóng thông báo"
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Upload Section */}
      <div className="rounded-2xl border border-[#e8dfd0] bg-white p-6 shadow-xs">
        <label className="flex h-36 w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#cba858]/50 bg-[#FDFBF7] transition-colors hover:border-[#cba858] hover:bg-[#cba858]/5">
          <div className="flex flex-col items-center justify-center pb-6 pt-5">
            {isUploading ? (
              <>
                <Loader2 className="mb-3 h-8 w-8 animate-spin text-[#cba858]" />
                <p className="mb-2 text-sm font-medium text-[#171310]">
                  {uploadStatus || 'Đang tải ảnh lên (vui lòng chờ)...'}
                </p>
              </>
            ) : (
              <>
                <Upload className="mb-3 h-8 w-8 text-[#a68536]" />
                <p className="mb-1.5 text-sm text-[#171310]">
                  <span className="font-semibold text-[#8c6f2b]">
                    Nhấn để tải lên
                  </span>{' '}
                  hoặc kéo thả ảnh vào đây
                </p>
                <p className="text-xs text-stone-500">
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
      </div>

      {/* Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-stone-600">
        <div className="inline-flex items-center gap-2 font-semibold text-[#171310]">
          <Images className="h-4 w-4 text-[#cba858]" />
          <span className="tabular-nums">Tổng cộng {images.length} ảnh</span>
        </div>
        {images.length > 1 && (
          <p className="text-xs text-stone-500">
            Dùng nút ← / → trên từng ảnh để thay đổi thứ tự hiển thị.
          </p>
        )}
      </div>

      {/* Gallery Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {images.map((img, idx) => {
          const isEditing = editingId === img.id;
          const isSavingTitle = savingTitleId === img.id;
          const isConfirmingDelete = confirmDeleteId === img.id;
          const isDeleting = deletingId === img.id;

          return (
            <div
              key={img.id}
              className="flex flex-col overflow-hidden rounded-xl border border-[#e8dfd0] bg-white shadow-xs transition-colors hover:border-[#cba858]/70"
            >
              <div className="group relative aspect-square overflow-hidden bg-stone-100">
                <Image
                  src={img.url}
                  alt={img.title || `Gallery image ${idx + 1}`}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 33vw, 20vw"
                  className="object-cover transition-transform group-hover:scale-105"
                />
                <span className="absolute left-2 top-2 rounded-md border border-[#cba858]/40 bg-[#171310]/85 px-2 py-0.5 text-xs font-semibold text-[#e8cf8f] tabular-nums">
                  #{idx + 1}
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between space-y-2 border-t border-[#e8dfd0]/80 p-2.5">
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
                      className="min-w-0 flex-1 rounded-md border border-[#e8dfd0] px-2 py-1 text-xs text-[#171310] outline-none focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveTitle(img.id)}
                      disabled={isSavingTitle}
                      className="rounded-md bg-[#171310] p-1 text-[#cba858] hover:bg-[#cba858] hover:text-[#171310] disabled:opacity-50 cursor-pointer"
                      title="Lưu tiêu đề"
                      aria-label="Lưu tiêu đề"
                    >
                      {isSavingTitle ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditingTitle}
                      disabled={isSavingTitle}
                      className="rounded-md border border-[#e8dfd0] bg-[#FDFBF7] p-1 text-stone-600 hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
                      title="Hủy"
                      aria-label="Hủy"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex min-h-[26px] items-center justify-between gap-1.5">
                    <p
                      className={`truncate text-xs ${
                        img.title ? 'text-[#171310]' : 'italic text-stone-400'
                      }`}
                      title={img.title || 'Chưa có tiêu đề'}
                    >
                      {img.title || 'Chưa có tiêu đề'}
                    </p>
                    <button
                      type="button"
                      onClick={() => startEditingTitle(img)}
                      className="shrink-0 rounded-md p-1 text-stone-400 transition-colors hover:bg-[#FDFBF7] hover:text-[#171310] cursor-pointer"
                      title="Sửa tiêu đề / alt"
                      aria-label="Sửa tiêu đề / alt"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Order & Delete Controls */}
                <div className="flex items-center justify-between border-t border-[#e8dfd0]/70 pt-1.5">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 'left')}
                      disabled={idx === 0 || isReordering || isDeleting}
                      className="rounded-md border border-[#e8dfd0] bg-[#FDFBF7] p-1.5 text-[#171310] transition-colors hover:border-[#cba858] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                      title="Di chuyển sang trái"
                      aria-label="Di chuyển sang trái"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 'right')}
                      disabled={
                        idx === images.length - 1 || isReordering || isDeleting
                      }
                      className="rounded-md border border-[#e8dfd0] bg-[#FDFBF7] p-1.5 text-[#171310] transition-colors hover:border-[#cba858] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                      title="Di chuyển sang phải"
                      aria-label="Di chuyển sang phải"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {isConfirmingDelete ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleConfirmDelete(img.id, img.url)}
                        disabled={isDeleting}
                        className="rounded-md bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                      >
                        {isDeleting ? '...' : 'Xóa'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        disabled={isDeleting}
                        className="rounded-md border border-[#e8dfd0] bg-white px-2 py-1 text-[11px] font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(img.id)}
                      disabled={isDeleting}
                      className="rounded-md p-1.5 text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                      title="Xóa ảnh"
                      aria-label="Xóa ảnh"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {images.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#e8dfd0] bg-[#FDFBF7] py-12 text-center text-stone-500">
          Chưa có ảnh nào trong thư viện.
        </div>
      )}
    </div>
  );
}
