'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  updatePropertyDetails,
  uploadPropertyImage,
  deletePropertyImage,
} from '../../../actions';
import Image from 'next/image';
import imageCompression from 'browser-image-compression';
import {
  Wifi,
  Wind,
  Tv,
  Coffee,
  Utensils,
  Key,
  Sparkles,
  Check,
  Trash2,
  ChevronDown,
  ChevronUp,
  Globe,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';

type AmenityIconKey =
  | 'wifi'
  | 'wind'
  | 'tv'
  | 'coffee'
  | 'utensils'
  | 'key'
  | 'sparkles'
  | 'check';

type AmenityItem = {
  name: string;
  icon: AmenityIconKey;
};

const AMENITY_ICON_OPTIONS: {
  value: AmenityIconKey;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: 'wifi', label: 'Wifi (wifi)', Icon: Wifi },
  { value: 'wind', label: 'Điều hòa (wind)', Icon: Wind },
  { value: 'tv', label: 'TV (tv)', Icon: Tv },
  { value: 'coffee', label: 'Cà phê / Trà (coffee)', Icon: Coffee },
  { value: 'utensils', label: 'Bếp / Ăn uống (utensils)', Icon: Utensils },
  { value: 'key', label: 'Khóa thông minh (key)', Icon: Key },
  { value: 'sparkles', label: 'Nổi bật (sparkles)', Icon: Sparkles },
  { value: 'check', label: 'Mặc định (check)', Icon: Check },
];

const ALLOWED_ICON_SET = new Set<string>(
  AMENITY_ICON_OPTIONS.map((opt) => opt.value)
);

function parseInitialAmenities(raw: unknown): AmenityItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' && item !== null
    )
    .map((item) => {
      const name = typeof item.name === 'string' ? item.name : '';
      const rawIcon = typeof item.icon === 'string' ? item.icon.trim() : 'check';
      const icon: AmenityIconKey = ALLOWED_ICON_SET.has(rawIcon)
        ? (rawIcon as AmenityIconKey)
        : 'check';
      return { name, icon };
    });
}

type PropertyProps = {
  id: string;
  name: string;
  nameEn?: string | null;
  address: string;
  description: string | null;
  descriptionEn?: string | null;
  status: string;
  coverImage: string | null;
  galleryImages: string[];
  priceRange: string | null;
  priceRangeEn?: string | null;
  area: string | null;
  capacityRange: string | null;
  badge: string | null;
  badgeEn?: string | null;
  amenities: unknown;
  nearby: string[];
};

export default function EditPropertyForm({
  property,
}: {
  property: PropertyProps;
}) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    url: string;
    type: 'cover' | 'gallery';
  } | null>(null);

  const [coverImage, setCoverImage] = useState<string | null>(
    property.coverImage
  );
  const [galleryImages, setGalleryImages] = useState<string[]>(
    property.galleryImages || []
  );

  const [amenities, setAmenities] = useState<AmenityItem[]>(() =>
    parseInitialAmenities(property.amenities)
  );

  const hasEnglishContent = Boolean(
    property.nameEn ||
      property.descriptionEn ||
      property.priceRangeEn ||
      property.badgeEn
  );
  const [showEnglishSection, setShowEnglishSection] =
    useState<boolean>(hasEnglishContent);

  const defaultNearby = property.nearby ? property.nearby.join('\n') : '';

  const inputClass =
    'w-full rounded-lg border border-[#e8dfd0] bg-white px-3 py-2 text-sm text-[#171310] outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25';

  function handleAddAmenity() {
    setAmenities((prev) => [...prev, { name: '', icon: 'check' }]);
  }

  function handleAmenityChange(
    index: number,
    field: 'name' | 'icon',
    value: string
  ) {
    setAmenities((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (field === 'icon') {
          const safeIcon: AmenityIconKey = ALLOWED_ICON_SET.has(value)
            ? (value as AmenityIconKey)
            : 'check';
          return { ...item, icon: safeIcon };
        }
        return { ...item, name: value };
      })
    );
  }

  function handleRemoveAmenity(index: number) {
    setAmenities((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    const formData = new FormData(e.currentTarget);

    // Serialize visual amenities list cleanly
    const serializedAmenities = amenities
      .map((a) => ({
        name: a.name.trim(),
        icon: ALLOWED_ICON_SET.has(a.icon) ? a.icon : 'check',
      }))
      .filter((a) => a.name !== '');
    formData.set('amenities', JSON.stringify(serializedAmenities));

    // Parse nearby
    const nearbyText = (formData.get('nearbyText') as string) || '';
    const nearby = nearbyText
      .split('\n')
      .map((n) => n.trim())
      .filter((n) => n !== '');
    formData.set('nearby', JSON.stringify(nearby));

    try {
      await updatePropertyDetails(property.id, formData);
      setSuccess('Đã cập nhật thông tin cơ sở thành công!');
      router.refresh();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Đã có lỗi xảy ra';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsLoading(true);
      setError(null);
      setSuccess(null);
      const compressedFile = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
      });

      const data = new FormData();
      data.append('file', compressedFile, file.name);
      data.append('propertyId', property.id);
      data.append('type', 'cover');
      const uploadedUrl = await uploadPropertyImage(data);
      if (uploadedUrl) {
        setCoverImage(uploadedUrl);
      }
      setSuccess('Đã cập nhật ảnh bìa thành công!');
      router.refresh();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không thể tải ảnh bìa lên';
      setError(message);
    } finally {
      e.target.value = '';
      setIsLoading(false);
    }
  }

  async function handleGalleryUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsLoading(true);
      setError(null);
      setSuccess(null);
      const compressedFile = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
      });

      const data = new FormData();
      data.append('file', compressedFile, file.name);
      data.append('propertyId', property.id);
      data.append('type', 'gallery');
      const uploadedUrl = await uploadPropertyImage(data);
      if (uploadedUrl) {
        setGalleryImages((prev) => [...prev, uploadedUrl]);
      }
      setSuccess('Đã tải thêm ảnh vào thư viện cơ sở.');
      router.refresh();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không thể tải ảnh thư viện lên';
      setError(message);
    } finally {
      e.target.value = '';
      setIsLoading(false);
    }
  }

  async function handleConfirmDeleteImage(
    url: string,
    type: 'cover' | 'gallery'
  ) {
    try {
      setIsLoading(true);
      setError(null);
      setSuccess(null);
      await deletePropertyImage(property.id, url, type);
      if (type === 'cover') {
        setCoverImage(null);
      } else {
        setGalleryImages((prev) => prev.filter((img) => img !== url));
      }
      setPendingDelete(null);
      setSuccess(
        type === 'cover' ? 'Đã xóa ảnh bìa.' : 'Đã xóa ảnh khỏi thư viện.'
      );
      router.refresh();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không thể xóa ảnh';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }

  const isDeletingTarget = (url: string, type: 'cover' | 'gallery') =>
    pendingDelete?.url === url && pendingDelete?.type === type;

  return (
    <div className="overflow-hidden rounded-2xl border border-[#e8dfd0] bg-white p-6 font-sans shadow-xs">
      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Top Inline Status Banners */}
        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Đóng thông báo lỗi"
              className="text-rose-500 hover:text-rose-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {success && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{success}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccess(null)}
              aria-label="Đóng thông báo thành công"
              className="text-emerald-600 hover:text-emerald-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Cover Image Section */}
        <section className="space-y-4">
          <h3 className="border-b border-[#e8dfd0] pb-2 font-heading text-lg font-bold text-[#171310]">
            1. Ảnh bìa (Hiển thị thẻ)
          </h3>
          <div className="flex flex-wrap items-start gap-4">
            {coverImage ? (
              <div className="group relative h-40 w-64 overflow-hidden rounded-xl border border-[#e8dfd0]">
                <Image
                  src={coverImage}
                  alt="Cover"
                  fill
                  sizes="(max-width: 768px) 100vw, 300px"
                  className="object-cover"
                />
                {isDeletingTarget(coverImage, 'cover') ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#171310]/85 p-3 text-center text-white">
                    <span className="text-xs font-medium">Xóa ảnh bìa?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() =>
                          handleConfirmDeleteImage(coverImage, 'cover')
                        }
                        className="rounded-md bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                      >
                        Xác nhận
                      </button>
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => setPendingDelete(null)}
                        className="rounded-md border border-white/30 bg-white/10 px-3 py-1 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() =>
                      setPendingDelete({ url: coverImage, type: 'cover' })
                    }
                    className="absolute inset-0 flex items-center justify-center bg-[#171310]/60 text-sm font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Xóa ảnh
                  </button>
                )}
              </div>
            ) : (
              <div className="flex h-40 w-64 items-center justify-center rounded-xl border border-dashed border-[#e8dfd0] bg-[#FDFBF7] text-sm text-stone-400">
                Chưa có ảnh bìa
              </div>
            )}

            <div>
              <label
                className={`inline-block rounded-lg border border-[#e8dfd0] bg-[#FDFBF7] px-4 py-2 text-sm font-semibold text-[#171310] transition-colors ${
                  isLoading
                    ? 'cursor-not-allowed opacity-50'
                    : 'cursor-pointer hover:border-[#cba858] hover:bg-[#171310] hover:text-[#cba858]'
                }`}
              >
                {isLoading ? 'Đang xử lý...' : 'Tải ảnh lên'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleCoverUpload}
                  disabled={isLoading}
                />
              </label>
              <p className="mt-2 text-xs text-stone-500">
                Tỉ lệ khuyên dùng: 4:3 hoặc 3:2.
              </p>
            </div>
          </div>
        </section>

        {/* Info Section */}
        <section className="space-y-4">
          <h3 className="border-b border-[#e8dfd0] pb-2 font-heading text-lg font-bold text-[#171310]">
            2. Thông tin chung
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-[#171310]">
                Tên cơ sở *
              </label>
              <input
                type="text"
                name="name"
                defaultValue={property.name}
                required
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[#171310]">
                Địa chỉ *
              </label>
              <input
                type="text"
                name="address"
                defaultValue={property.address}
                required
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[#171310]">
                Giá hiển thị (chỉ từ)
              </label>
              <input
                type="text"
                name="priceRange"
                defaultValue={property.priceRange || ''}
                placeholder="VD: 600.000"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[#171310]">
                Diện tích
              </label>
              <input
                type="text"
                name="area"
                defaultValue={property.area || ''}
                placeholder="VD: 25 - 50 m²"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[#171310]">
                Sức chứa
              </label>
              <input
                type="text"
                name="capacityRange"
                defaultValue={property.capacityRange || ''}
                placeholder="VD: 1 - 2 Khách"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[#171310]">
                Nhãn dán (Badge)
              </label>
              <input
                type="text"
                name="badge"
                defaultValue={property.badge || ''}
                placeholder="VD: Cơ sở mới"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[#171310]">
                Trạng thái
              </label>
              <select
                name="status"
                defaultValue={property.status}
                className={inputClass}
              >
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="INACTIVE">Ngưng hoạt động</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-[#171310]">
              Mô tả (Giới thiệu không gian)
            </label>
            <textarea
              name="description"
              defaultValue={property.description || ''}
              rows={4}
              className={inputClass}
            ></textarea>
          </div>
        </section>

        {/* Optional English Content Section (Collapsible, inputs always mounted so values persist) */}
        <section className="overflow-hidden rounded-xl border border-[#e8dfd0] bg-[#FDFBF7]">
          <button
            type="button"
            onClick={() => setShowEnglishSection((prev) => !prev)}
            className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-[#cba858]/10 cursor-pointer"
            aria-expanded={showEnglishSection}
          >
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#cba858]" />
              <span className="font-semibold text-[#171310]">
                Nội dung Tiếng Anh (tùy chọn)
              </span>
              {hasEnglishContent && (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                  Đã có dữ liệu
                </span>
              )}
            </div>
            {showEnglishSection ? (
              <ChevronUp className="h-4 w-4 text-stone-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-stone-500" />
            )}
          </button>

          <div
            className={
              showEnglishSection
                ? 'space-y-4 border-t border-[#e8dfd0] bg-white p-4 pt-3'
                : 'hidden'
            }
          >
            <p className="text-xs text-stone-500">
              Hiển thị khi khách xem trang web ở ngôn ngữ Tiếng Anh. Để trống sẽ
              tự động dùng nội dung Tiếng Việt.
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-[#171310]">
                  Tên cơ sở (EN)
                </label>
                <input
                  type="text"
                  name="nameEn"
                  defaultValue={property.nameEn || ''}
                  placeholder="e.g. 23 Residence - Dao Tan"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-[#171310]">
                  Giá hiển thị (EN)
                </label>
                <input
                  type="text"
                  name="priceRangeEn"
                  defaultValue={property.priceRangeEn || ''}
                  placeholder="e.g. From 600,000 VND"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-[#171310]">
                  Nhãn dán / Badge (EN)
                </label>
                <input
                  type="text"
                  name="badgeEn"
                  defaultValue={property.badgeEn || ''}
                  placeholder="e.g. New Opening"
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[#171310]">
                Mô tả không gian (EN)
              </label>
              <textarea
                name="descriptionEn"
                defaultValue={property.descriptionEn || ''}
                rows={4}
                placeholder="English introduction for this residence..."
                className={inputClass}
              ></textarea>
            </div>
          </div>
        </section>

        {/* Lists Section */}
        <section className="space-y-4">
          <h3 className="border-b border-[#e8dfd0] pb-2 font-heading text-lg font-bold text-[#171310]">
            3. Tiện ích &amp; Vị trí lân cận
          </h3>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Visual Amenities Builder */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm font-medium text-[#171310]">
                    Danh sách tiện ích
                  </label>
                  <p className="text-xs text-stone-500">
                    Thêm từng tiện ích và chọn biểu tượng hiển thị tương ứng.
                  </p>
                </div>
                <span className="text-xs text-stone-400 tabular-nums">
                  {amenities.length} mục
                </span>
              </div>

              <div className="space-y-2">
                {amenities.length === 0 && (
                  <div className="rounded-lg border border-dashed border-[#e8dfd0] bg-[#FDFBF7] p-4 text-center text-sm text-stone-400">
                    Chưa có tiện ích nào. Nhấn &ldquo;+ Thêm tiện ích&rdquo; để
                    bắt đầu.
                  </div>
                )}

                {amenities.map((item, idx) => {
                  const iconOption =
                    AMENITY_ICON_OPTIONS.find(
                      (opt) => opt.value === item.icon
                    ) || AMENITY_ICON_OPTIONS[AMENITY_ICON_OPTIONS.length - 1];
                  const PreviewIcon = iconOption.Icon;

                  return (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-lg border border-[#e8dfd0] bg-[#FDFBF7] p-2"
                    >
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#e8dfd0] bg-white text-[#a68536]"
                        title={iconOption.label}
                      >
                        <PreviewIcon className="h-4 w-4" />
                      </div>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          handleAmenityChange(idx, 'name', e.target.value)
                        }
                        placeholder="VD: Wifi Tốc Độ Cao"
                        className="min-w-0 flex-1 rounded-md border border-[#e8dfd0] bg-white px-3 py-1.5 text-sm text-[#171310] outline-none focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                      />
                      <select
                        value={item.icon}
                        onChange={(e) =>
                          handleAmenityChange(idx, 'icon', e.target.value)
                        }
                        aria-label="Biểu tượng tiện ích"
                        className="w-40 shrink-0 rounded-md border border-[#e8dfd0] bg-white px-2 py-1.5 text-sm text-[#171310] outline-none focus:border-[#cba858]"
                      >
                        {AMENITY_ICON_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRemoveAmenity(idx)}
                        className="shrink-0 rounded-md p-1.5 text-stone-400 transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="Xóa tiện ích"
                        aria-label="Xóa tiện ích"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleAddAmenity}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#cba858]/50 bg-[#FDFBF7] px-3 py-1.5 text-sm font-semibold text-[#8c6f2b] transition-colors hover:bg-[#cba858]/15 hover:text-[#171310] cursor-pointer"
              >
                + Thêm tiện ích
              </button>
            </div>

            {/* Nearby Places */}
            <div>
              <label className="mb-1 block text-sm font-medium text-[#171310]">
                Điểm đến lân cận
              </label>
              <p className="mb-2 text-xs text-stone-500">
                Nhập mỗi địa điểm trên một dòng (VD: khoảng cách, địa danh nổi
                bật).
              </p>
              <textarea
                name="nearbyText"
                defaultValue={defaultNearby}
                rows={7}
                className={inputClass}
                placeholder={
                  'Trung tâm thương mại Lotte (5 phút)\nHồ Tây (10 phút)'
                }
              ></textarea>
            </div>
          </div>
        </section>

        {/* Gallery Section */}
        <section className="space-y-4">
          <h3 className="border-b border-[#e8dfd0] pb-2 font-heading text-lg font-bold text-[#171310]">
            4. Thư viện ảnh chi tiết ({galleryImages.length})
          </h3>
          <div className="flex items-center gap-4">
            <label
              className={`inline-block rounded-lg border border-[#e8dfd0] bg-[#FDFBF7] px-4 py-2 text-sm font-semibold text-[#171310] transition-colors ${
                isLoading
                  ? 'cursor-not-allowed opacity-50'
                  : 'cursor-pointer hover:border-[#cba858] hover:bg-[#171310] hover:text-[#cba858]'
              }`}
            >
              {isLoading ? 'Đang xử lý...' : '+ Tải thêm ảnh'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleGalleryUpload}
                disabled={isLoading}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-5">
            {galleryImages.map((img, idx) => (
              <div
                key={`${img}-${idx}`}
                className="group relative aspect-square overflow-hidden rounded-xl border border-[#e8dfd0]"
              >
                <Image
                  src={img}
                  alt={`Gallery ${idx + 1}`}
                  fill
                  sizes="(max-width: 768px) 50vw, 200px"
                  className="object-cover"
                />
                {isDeletingTarget(img, 'gallery') ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#171310]/85 p-2 text-center text-white">
                    <span className="text-xs font-medium">Xóa ảnh này?</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => handleConfirmDeleteImage(img, 'gallery')}
                        className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                      >
                        Xóa
                      </button>
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => setPendingDelete(null)}
                        className="rounded-md border border-white/30 bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() =>
                      setPendingDelete({ url: img, type: 'gallery' })
                    }
                    className="absolute inset-0 flex items-center justify-center bg-[#171310]/60 text-sm font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Xóa
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <div className="flex justify-end border-t border-[#e8dfd0] pt-6">
          <button
            type="submit"
            disabled={isLoading}
            className="rounded-lg bg-[#171310] px-6 py-2.5 text-sm font-semibold text-[#cba858] shadow-xs transition-colors hover:bg-[#cba858] hover:text-[#171310] disabled:opacity-50 cursor-pointer"
          >
            {isLoading ? 'Đang lưu...' : 'Lưu Thay Đổi'}
          </button>
        </div>
      </form>
    </div>
  );
}
