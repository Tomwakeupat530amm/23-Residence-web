'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import imageCompression from 'browser-image-compression';
import {
  Images,
  Upload,
  Star,
  Trash2,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ImagePlus,
} from 'lucide-react';
import {
  uploadRoomImage,
  setRoomCoverImage,
  deleteRoomImage,
} from '@/app/admin/actions';

export interface RoomImagesModalProps {
  roomId: string;
  roomName: string;
  initialImages: string[];
}

type FeedbackState = {
  type: 'success' | 'error';
  message: string;
} | null;

export default function RoomImagesModal({
  roomId,
  roomName,
  initialImages,
}: RoomImagesModalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const initialKey = initialImages.join('\n');
  const [prevInitialKey, setPrevInitialKey] = useState(initialKey);
  const [images, setImages] = useState<string[]>(initialImages);

  if (initialKey !== prevInitialKey) {
    setPrevInitialKey(initialKey);
    setImages(initialImages);
  }

  const [isOpen, setIsOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>('');
  const [busyUrl, setBusyUrl] = useState<string | null>(null);
  const [confirmDeleteUrl, setConfirmDeleteUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isUploading && !busyUrl) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isUploading, busyUrl]);

  const handleOpen = () => {
    setFeedback(null);
    setConfirmDeleteUrl(null);
    setIsOpen(true);
  };

  const handleClose = () => {
    if (isUploading || busyUrl) return;
    setConfirmDeleteUrl(null);
    setIsOpen(false);
  };

  const processFiles = async (fileList: FileList | File[]) => {
    const selectedFiles = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/')
    );

    if (selectedFiles.length === 0) {
      setFeedback({
        type: 'error',
        message: 'Vui lòng chỉ chọn các tệp hình ảnh (JPG, PNG, WebP...).',
      });
      return;
    }

    setIsUploading(true);
    setFeedback(null);
    setConfirmDeleteUrl(null);

    let successCount = 0;
    const failedNames: string[] = [];

    for (let i = 0; i < selectedFiles.length; i++) {
      const file = selectedFiles[i];
      setUploadProgress(
        `Đang nén & tải ảnh ${i + 1}/${selectedFiles.length}...`
      );

      try {
        let fileToUpload: File | Blob = file;
        try {
          fileToUpload = await imageCompression(file, {
            maxSizeMB: 1,
            maxWidthOrHeight: 1920,
            useWebWorker: true,
          });
        } catch (compressErr) {
          console.error('Image compression fallback:', compressErr);
        }

        const formData = new FormData();
        formData.append('file', fileToUpload, file.name);

        const uploadedUrl = await uploadRoomImage(roomId, formData);
        setImages((prev) => [...prev, uploadedUrl]);
        successCount += 1;
      } catch (err) {
        console.error(`Failed uploading ${file.name}:`, err);
        failedNames.push(file.name);
      }
    }

    setUploadProgress('');
    setIsUploading(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (successCount > 0) {
      router.refresh();
    }

    if (failedNames.length === 0) {
      setFeedback({
        type: 'success',
        message: `Đã tải lên thành công ${successCount} ảnh.`,
      });
    } else if (successCount > 0) {
      setFeedback({
        type: 'error',
        message: `Tải thành công ${successCount} ảnh, lỗi ${failedNames.length} ảnh (${failedNames.join(', ')}).`,
      });
    } else {
      setFeedback({
        type: 'error',
        message: `Không thể tải ảnh lên (${failedNames.join(', ')}). Vui lòng thử lại.`,
      });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void processFiles(e.target.files);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void processFiles(e.dataTransfer.files);
    }
  };

  const handleSetCover = async (imageUrl: string) => {
    if (busyUrl || isUploading) return;
    setBusyUrl(imageUrl);
    setFeedback(null);
    setConfirmDeleteUrl(null);

    try {
      await setRoomCoverImage(roomId, imageUrl);
      setImages((prev) => [
        imageUrl,
        ...prev.filter((item) => item !== imageUrl),
      ]);
      router.refresh();
      setFeedback({
        type: 'success',
        message: 'Đã cập nhật ảnh bìa cho phòng.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Không thể đặt ảnh bìa. Vui lòng thử lại.',
      });
    } finally {
      setBusyUrl(null);
    }
  };

  const handleConfirmDelete = async (imageUrl: string) => {
    if (busyUrl || isUploading) return;
    setBusyUrl(imageUrl);
    setFeedback(null);

    try {
      await deleteRoomImage(roomId, imageUrl);
      setImages((prev) => prev.filter((item) => item !== imageUrl));
      setConfirmDeleteUrl(null);
      router.refresh();
      setFeedback({
        type: 'success',
        message: 'Đã xóa ảnh khỏi phòng.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Không thể xóa ảnh. Vui lòng thử lại.',
      });
    } finally {
      setBusyUrl(null);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-[#171310] transition-colors hover:border-[#cba858] hover:bg-[#cba858]/10 cursor-pointer"
        title={`Quản lý thư viện ảnh của ${roomName}`}
      >
        <Images className="h-3.5 w-3.5 text-[#a68536]" />
        <span className="tabular-nums">Ảnh ({images.length})</span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171310]/65 p-4 backdrop-blur-xs text-left"
          role="dialog"
          aria-modal="true"
          aria-label={`Quản lý ảnh — ${roomName}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#cba858]/40 bg-[#FDFBF7] shadow-2xl">
            {/* Boutique Dark Espresso Header */}
            <div className="flex items-center justify-between gap-4 border-b border-[#cba858]/30 bg-[#171310] px-6 py-4">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#cba858]/80">
                  Thư viện phòng
                </p>
                <h2 className="mt-0.5 truncate font-heading text-lg font-semibold tracking-wide text-[#cba858]">
                  ẢNH PHÒNG — {roomName}
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full border border-[#cba858]/40 bg-[#cba858]/15 px-2.5 py-1 text-xs font-semibold text-[#e8cf8f] tabular-nums">
                  {images.length} ảnh
                </span>
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={isUploading || Boolean(busyUrl)}
                  aria-label="Đóng cửa sổ quản lý ảnh"
                  className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {/* Feedback banner */}
              {feedback && (
                <div
                  className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
                    feedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  )}
                  <span className="flex-1">{feedback.message}</span>
                  <button
                    type="button"
                    onClick={() => setFeedback(null)}
                    className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Multi-image upload dropzone */}
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isUploading) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-6 text-center transition-all ${
                  isUploading
                    ? 'cursor-wait border-[#cba858] bg-[#cba858]/10'
                    : isDragging
                      ? 'cursor-pointer border-[#cba858] bg-[#cba858]/15'
                      : 'cursor-pointer border-stone-300 bg-white hover:border-[#cba858] hover:bg-[#cba858]/5'
                }`}
              >
                {isUploading ? (
                  <>
                    <Loader2 className="mb-2.5 h-7 w-7 animate-spin text-[#cba858]" />
                    <p className="text-sm font-semibold text-[#171310]">
                      {uploadProgress || 'Đang tải ảnh lên...'}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">
                      Ảnh được tự động nén (tối đa 1MB / 1920px) và tải tuần tự.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-[#171310] text-[#cba858] shadow-xs">
                      <Upload className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-semibold text-[#171310]">
                      Nhấn để chọn nhiều ảnh hoặc kéo thả vào đây
                    </p>
                    <p className="mt-1 text-xs text-stone-500">
                      Tự động nén tối ưu (≤ 1MB, tối đa 1920px) • Ảnh đầu tiên là
                      Ảnh bìa hiển thị trên website
                    </p>
                  </>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={isUploading}
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {/* Thumbnail grid */}
              {images.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-stone-200/80 bg-white py-12 text-center">
                  <ImagePlus className="mb-3 h-10 w-10 text-stone-300" />
                  <p className="text-sm font-medium text-stone-700">
                    Phòng này chưa có ảnh nào
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    Hãy tải lên ít nhất 1 ảnh để hiển thị đẹp trên trang đặt
                    phòng.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                  {images.map((url, idx) => {
                    const isCover = idx === 0;
                    const isBusy = busyUrl === url;
                    const isConfirming = confirmDeleteUrl === url;

                    return (
                      <div
                        key={`${url}-${idx}`}
                        className={`flex flex-col overflow-hidden rounded-xl border bg-white shadow-xs transition-all ${
                          isCover
                            ? 'border-[#cba858] ring-1 ring-[#cba858]/40'
                            : 'border-stone-200/90 hover:border-stone-300'
                        }`}
                      >
                        <div className="relative aspect-[4/3] w-full bg-stone-100">
                          <Image
                            src={url}
                            alt={`${roomName} - ảnh ${idx + 1}`}
                            fill
                            sizes="(max-width: 640px) 90vw, 240px"
                            className="object-cover"
                          />

                          {isCover && (
                            <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-[#cba858]/70 bg-[#171310]/90 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#cba858] shadow-sm backdrop-blur-xs">
                              <Star className="h-3 w-3 fill-[#cba858] text-[#cba858]" />
                              Ảnh bìa
                            </span>
                          )}

                          <span className="absolute bottom-2 right-2 rounded bg-[#171310]/70 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
                            #{idx + 1}
                          </span>

                          {isBusy && (
                            <div className="absolute inset-0 flex items-center justify-center bg-[#171310]/45 backdrop-blur-[1px]">
                              <Loader2 className="h-6 w-6 animate-spin text-[#cba858]" />
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-stone-100 bg-[#FDFBF7] px-3 py-2">
                          {isConfirming ? (
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="text-xs font-medium text-rose-700">
                                Xóa ảnh này?
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteUrl(null)}
                                  className="rounded-md border border-stone-200 bg-white px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleConfirmDelete(url)}
                                  className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                                >
                                  Xóa
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              {isCover ? (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#8c6f2b]">
                                  <Star className="h-3.5 w-3.5 fill-[#cba858] text-[#cba858]" />
                                  Ảnh đại diện
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy || isUploading}
                                  onClick={() => handleSetCover(url)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#cba858]/50 bg-white px-2.5 py-1 text-xs font-medium text-[#171310] transition-colors hover:bg-[#171310] hover:text-[#cba858] disabled:opacity-40 cursor-pointer"
                                >
                                  <Star className="h-3 w-3" />
                                  Đặt bìa
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isBusy || isUploading}
                                onClick={() => setConfirmDeleteUrl(url)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Xóa
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-stone-200 bg-white px-6 py-3.5">
              <p className="text-xs text-stone-500">
                Thay đổi được lưu trực tiếp lên máy chủ.
              </p>
              <button
                type="button"
                onClick={handleClose}
                disabled={isUploading || Boolean(busyUrl)}
                className="rounded-lg bg-[#171310] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#cba858] hover:text-[#171310] disabled:opacity-50 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
