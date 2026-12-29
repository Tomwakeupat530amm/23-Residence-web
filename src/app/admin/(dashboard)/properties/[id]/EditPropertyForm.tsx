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
      setSuccess('Đã cập nhật thông tin thành công!');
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

  async function handleDeleteImage(url: string, type: 'cover' | 'gallery') {
    if (!confirm('Bạn có chắc chắn muốn xóa ảnh này?')) return;
    try {
      setIsLoading(true);
      setError(null);
      await deletePropertyImage(property.id, url, type);
      if (type === 'cover') {
        setCoverImage(null);
      } else {
        setGalleryImages((prev) => prev.filter((img) => img !== url));
      }
      router.refresh();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không thể xóa ảnh';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden p-6 font-sans">
      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Cover Image Section */}
        <section className="space-y-4">
          <h3 className="text-lg font-bold border-b pb-2">
            1. Ảnh bìa (Hiển thị thẻ)
          </h3>
          <div className="flex gap-4 items-start">
            {coverImage ? (
              <div className="relative w-64 h-40 group rounded-lg overflow-hidden border">
                <Image
                  src={coverImage}
                  alt="Cover"
                  fill
                  sizes="(max-width: 768px) 100vw, 300px"
                  className="object-cover"
                />
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleDeleteImage(coverImage, 'cover')}
                  className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity disabled:cursor-not-allowed"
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
              <label
                className={`block px-4 py-2 bg-gray-100 rounded text-sm font-medium transition-colors ${
                  isLoading
                    ? 'opacity-50 cursor-not-allowed'
                    : 'hover:bg-gray-200 cursor-pointer'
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
              <p className="text-xs text-gray-500 mt-2">
                Tỉ lệ khuyên dùng: 4:3 hoặc 3:2.
              </p>
            </div>
          </div>
        </section>

        {/* Info Section */}
        <section className="space-y-4">
          <h3 className="text-lg font-bold border-b pb-2">
            2. Thông tin chung
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tên cơ sở *
              </label>
              <input
                type="text"
                name="name"
                defaultValue={property.name}
                required
                className="w-full px-3 py-2 border rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Địa chỉ *
              </label>
              <input
                type="text"
                name="address"
                defaultValue={property.address}
                required
                className="w-full px-3 py-2 border rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Giá hiển thị (chỉ từ)
              </label>
              <input
                type="text"
                name="priceRange"
                defaultValue={property.priceRange || ''}
                placeholder="VD: 600.000"
                className="w-full px-3 py-2 border rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Diện tích
              </label>
              <input
                type="text"
                name="area"
                defaultValue={property.area || ''}
                placeholder="VD: 25 - 50 m²"
                className="w-full px-3 py-2 border rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Sức chứa
              </label>
              <input
                type="text"
                name="capacityRange"
                defaultValue={property.capacityRange || ''}
                placeholder="VD: 1 - 2 Khách"
                className="w-full px-3 py-2 border rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Nhãn dán (Badge)
              </label>
              <input
                type="text"
                name="badge"
                defaultValue={property.badge || ''}
                placeholder="VD: Cơ sở mới"
                className="w-full px-3 py-2 border rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Trạng thái
              </label>
              <select
                name="status"
                defaultValue={property.status}
                className="w-full px-3 py-2 border rounded-md"
              >
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="INACTIVE">Ngưng hoạt động</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Mô tả (Giới thiệu không gian)
            </label>
            <textarea
              name="description"
              defaultValue={property.description || ''}
              rows={4}
              className="w-full px-3 py-2 border rounded-md"
            ></textarea>
          </div>
        </section>

        {/* Optional English Content Section (Collapsible, inputs always mounted so values persist) */}
        <section className="rounded-lg border border-gray-200 bg-gray-50/60 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowEnglishSection((prev) => !prev)}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-gray-100/70 transition-colors"
            aria-expanded={showEnglishSection}
          >
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary-gold" />
              <span className="font-semibold text-gray-900">
                Nội dung Tiếng Anh (tùy chọn)
              </span>
              {hasEnglishContent && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-medium">
                  Đã có dữ liệu
                </span>
              )}
            </div>
            {showEnglishSection ? (
              <ChevronUp className="w-4 h-4 text-gray-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-gray-500" />
            )}
          </button>

          <div
            className={
              showEnglishSection
                ? 'p-4 pt-2 border-t border-gray-200 bg-white space-y-4'
                : 'hidden'
            }
          >
            <p className="text-xs text-gray-500">
              Hiển thị khi khách xem trang web ở ngôn ngữ Tiếng Anh. Để trống sẽ
              tự động dùng nội dung Tiếng Việt.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tên cơ sở (EN)
                </label>
                <input
                  type="text"
                  name="nameEn"
                  defaultValue={property.nameEn || ''}
                  placeholder="e.g. 23 Residence - Dao Tan"
                  className="w-full px-3 py-2 border rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Giá hiển thị (EN)
                </label>
                <input
                  type="text"
                  name="priceRangeEn"
                  defaultValue={property.priceRangeEn || ''}
                  placeholder="e.g. From 600,000 VND"
                  className="w-full px-3 py-2 border rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nhãn dán / Badge (EN)
                </label>
                <input
                  type="text"
                  name="badgeEn"
                  defaultValue={property.badgeEn || ''}
                  placeholder="e.g. New Opening"
                  className="w-full px-3 py-2 border rounded-md"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Mô tả không gian (EN)
              </label>
              <textarea
                name="descriptionEn"
                defaultValue={property.descriptionEn || ''}
                rows={4}
                placeholder="English introduction for this residence..."
                className="w-full px-3 py-2 border rounded-md"
              ></textarea>
            </div>
          </div>
        </section>

        {/* Lists Section */}
        <section className="space-y-4">
          <h3 className="text-lg font-bold border-b pb-2">
            3. Tiện ích &amp; Vị trí lân cận
          </h3>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Visual Amenities Builder */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Danh sách tiện ích
                  </label>
                  <p className="text-xs text-gray-500">
                    Thêm từng tiện ích và chọn biểu tượng hiển thị tương ứng.
                  </p>
                </div>
                <span className="text-xs text-gray-400">
                  {amenities.length} mục
                </span>
              </div>

              <div className="space-y-2">
                {amenities.length === 0 && (
                  <div className="p-4 text-center text-sm text-gray-400 border border-dashed border-gray-200 rounded-md bg-gray-50">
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
                      className="flex items-center gap-2 p-2 bg-gray-50 border border-gray-200 rounded-md"
                    >
                      <div
                        className="w-8 h-8 rounded bg-white border border-gray-200 flex items-center justify-center text-primary-gold shrink-0"
                        title={iconOption.label}
                      >
                        <PreviewIcon className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          handleAmenityChange(idx, 'name', e.target.value)
                        }
                        placeholder="VD: Wifi Tốc Độ Cao"
                        className="flex-1 min-w-0 px-3 py-1.5 text-sm bg-white border border-gray-300 rounded-md"
                      />
                      <select
                        value={item.icon}
                        onChange={(e) =>
                          handleAmenityChange(idx, 'icon', e.target.value)
                        }
                        aria-label="Biểu tượng tiện ích"
                        className="w-40 px-2 py-1.5 text-sm bg-white border border-gray-300 rounded-md shrink-0"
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
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors shrink-0"
                        title="Xóa tiện ích"
                        aria-label="Xóa tiện ích"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleAddAmenity}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-primary-gold bg-amber-50/60 hover:bg-amber-100/70 border border-amber-200 rounded-md transition-colors"
              >
                + Thêm tiện ích
              </button>
            </div>

            {/* Nearby Places */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Điểm đến lân cận
              </label>
              <p className="text-xs text-gray-500 mb-2">
                Nhập mỗi địa điểm trên một dòng (VD: khoảng cách, địa danh nổi
                bật).
              </p>
              <textarea
                name="nearbyText"
                defaultValue={defaultNearby}
                rows={7}
                className="w-full px-3 py-2 border rounded-md text-sm"
                placeholder={'Trung tâm thương mại Lotte (5 phút)\nHồ Tây (10 phút)'}
              ></textarea>
            </div>
          </div>
        </section>

        {/* Gallery Section */}
        <section className="space-y-4">
          <h3 className="text-lg font-bold border-b pb-2">
            4. Thư viện ảnh chi tiết ({galleryImages.length})
          </h3>
          <div className="flex gap-4 items-center">
            <label
              className={`block px-4 py-2 bg-gray-100 rounded text-sm font-medium transition-colors ${
                isLoading
                  ? 'opacity-50 cursor-not-allowed'
                  : 'hover:bg-gray-200 cursor-pointer'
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
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {galleryImages.map((img, idx) => (
              <div
                key={`${img}-${idx}`}
                className="relative aspect-square group rounded-lg overflow-hidden border"
              >
                <Image
                  src={img}
                  alt={`Gallery ${idx + 1}`}
                  fill
                  sizes="(max-width: 768px) 50vw, 200px"
                  className="object-cover"
                />
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleDeleteImage(img, 'gallery')}
                  className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity disabled:cursor-not-allowed"
                >
                  Xóa
                </button>
              </div>
            ))}
          </div>
        </section>

        {error && (
          <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded">
            {error}
          </div>
        )}
        {success && (
          <div className="p-3 bg-green-50 text-green-700 border border-green-200 rounded">
            {success}
          </div>
        )}

        <div className="pt-6 border-t flex justify-end">
          <button
            type="submit"
            disabled={isLoading}
            className="px-6 py-2 bg-primary-gold hover:bg-[#b09349] text-white rounded font-medium disabled:opacity-50 transition-colors"
          >
            {isLoading ? 'Đang lưu...' : 'Lưu Thay Đổi'}
          </button>
        </div>
      </form>
    </div>
  );
}
