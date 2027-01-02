'use client';

import React, {
  type JSX,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowRight,
  BedDouble,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  Maximize2,
  MessageCircle,
  Ruler,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { buildZaloUrl, PENDING_HOLD_MINUTES } from '@/lib/booking';
import { cn } from '@/lib/utils';
import { RoomPhotoCarousel } from './RoomPhotoCarousel';

export interface RoomDetailDrawerRoom {
  id: string;
  name: string;
  propertyName: string;
  propertyAddress?: string | null;
  capacity: number;
  area?: string | null;
  bedType?: string | null;
  description?: string | null;
  highlights: string[];
  allTags: string[];
  images: string[];
  comboPrices?: Array<{
    code: string;
    name: string;
    weekdayPrice: number;
    weekendPrice: number;
    timeHint?: string | null;
  }>;
}

export interface RoomDetailDrawerProps {
  open: boolean;
  room: RoomDetailDrawerRoom | null;
  onClose: () => void;
  onBookNow: (roomId: string) => void;
  selectedPrice?: number | null;
  selectedRangeLabel?: string | null;
  holdMinutes?: number; // default PENDING_HOLD_MINUTES
  extraHourPrice?: number; // default 80000
  cancellationPolicy?: string | null;
  zaloPhone?: string | null;
  locale?: 'vi' | 'en';
}

function formatVnd(amount: number, isEn: boolean): string {
  const rounded = Math.round(amount);
  return isEn
    ? `${rounded.toLocaleString('en-US')} VND`
    : `${rounded.toLocaleString('vi-VN')}₫`;
}

function formatDescriptionLines(raw?: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const blocks = trimmed
    .split(/\r?\n+/)
    .flatMap((line) => {
      const cleaned = line.trim();
      if (!cleaned) return [];
      // Convert raw pipe-delimited strings (e.g. "Máy chiếu 4K | Bồn tắm | Ban công") cleanly
      if (cleaned.includes('|')) {
        const parts = cleaned
          .split('|')
          .map((part) => part.replace(/^[-•·\s]+/, '').trim())
          .filter(Boolean);
        return parts;
      }
      return [cleaned];
    })
    .filter(Boolean);

  return blocks;
}

interface RoomDetailDrawerInnerProps {
  room: RoomDetailDrawerRoom;
  onClose: () => void;
  onBookNow: (roomId: string) => void;
  selectedPrice?: number | null;
  selectedRangeLabel?: string | null;
  holdMinutes: number;
  extraHourPrice: number;
  cancellationPolicy?: string | null;
  zaloPhone?: string | null;
  locale: 'vi' | 'en';
}

function RoomDetailDrawerInner({
  room,
  onClose,
  onBookNow,
  selectedPrice,
  selectedRangeLabel,
  holdMinutes,
  extraHourPrice,
  cancellationPolicy,
  zaloPhone,
  locale,
}: RoomDetailDrawerInnerProps): JSX.Element {
  const isEn = locale === 'en';
  const validImages = useMemo(
    () =>
      room.images
        .map((src) => (typeof src === 'string' ? src.trim() : ''))
        .filter((src) => src.length > 0),
    [room.images]
  );

  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lightboxThumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lightboxTouchStartRef = useRef<{ x: number; y: number } | null>(null);

  const safeActiveIndex =
    validImages.length > 0
      ? Math.min(activePhotoIndex, validImages.length - 1)
      : 0;

  // Keep active thumbnail visible in strip
  useEffect(() => {
    const thumb = thumbRefs.current[safeActiveIndex];
    if (thumb) {
      thumb.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center',
      });
    }
  }, [safeActiveIndex]);

  // Keep active lightbox thumbnail visible when stepping through photos
  useEffect(() => {
    if (lightboxIndex === null) return;
    const thumb = lightboxThumbRefs.current[lightboxIndex];
    if (thumb) {
      thumb.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center',
      });
    }
  }, [lightboxIndex]);

  // Body scroll lock isolated from lightbox state so stepping photos never flickers scrollbars
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Keyboard Escape / lightbox arrow navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (lightboxIndex !== null) {
          setLightboxIndex(null);
        } else {
          onClose();
        }
        return;
      }

      if (lightboxIndex !== null && validImages.length > 1) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setLightboxIndex((prev) => {
            if (prev === null) return null;
            const next = prev > 0 ? prev - 1 : validImages.length - 1;
            setActivePhotoIndex(next);
            return next;
          });
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setLightboxIndex((prev) => {
            if (prev === null) return null;
            const next = prev < validImages.length - 1 ? prev + 1 : 0;
            setActivePhotoIndex(next);
            return next;
          });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [lightboxIndex, onClose, validImages.length]);

  const handleOpenLightbox = useCallback(
    (index: number) => {
      if (validImages.length === 0) return;
      const clamped = Math.max(0, Math.min(index, validImages.length - 1));
      setActivePhotoIndex(clamped);
      setLightboxIndex(clamped);
    },
    [validImages.length]
  );

  const handleLightboxStep = useCallback(
    (delta: -1 | 1) => {
      if (validImages.length <= 1) return;
      setLightboxIndex((prev) => {
        if (prev === null) return null;
        const next = (prev + delta + validImages.length) % validImages.length;
        setActivePhotoIndex(next);
        return next;
      });
    },
    [validImages.length]
  );

  const { highlightSet, orderedTags } = useMemo(() => {
    const cleanHighlights = room.highlights
      .map((t) => t.trim())
      .filter(Boolean);
    const hSet = new Set(cleanHighlights.map((t) => t.toLowerCase()));
    const seen = new Set<string>();
    const combined: string[] = [];

    for (const tag of [...cleanHighlights, ...room.allTags]) {
      const normalized = tag.trim();
      if (!normalized) continue;
      const key = normalized.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(normalized);
    }

    return { highlightSet: hSet, orderedTags: combined };
  }, [room.allTags, room.highlights]);

  const descriptionLines = useMemo(
    () => formatDescriptionLines(room.description),
    [room.description]
  );

  const policyLines = useMemo(() => {
    const raw = cancellationPolicy?.trim();
    if (!raw) {
      if (isEn) {
        return [
          `Free ${holdMinutes}-minute room hold upon booking — no account required.`,
          'Flexible check-in matching your selected time slot with private self check-in.',
          'Free schedule adjustments when notified in advance via Zalo/Hotline, subject to availability.',
        ];
      }
      return [
        `Giữ phòng miễn phí trong ${holdMinutes} phút khi đặt lịch — không cần tạo tài khoản.`,
        'Hỗ trợ nhận phòng linh hoạt theo đúng khung giờ đã chọn, check-in tự động riêng tư.',
        'Hỗ trợ đổi giờ hoặc dời lịch miễn phí khi báo trước qua Zalo/Hotline tùy tình trạng phòng.',
      ];
    }
    return raw
      .split(/\r?\n+/)
      .map((line) => line.replace(/^[-•·\s]+/, '').trim())
      .filter(Boolean);
  }, [cancellationPolicy, holdMinutes, isEn]);

  const mapsQuery = useMemo(() => {
    const parts = [
      '23 Residence',
      room.propertyName,
      room.propertyAddress || '',
    ]
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.join(', ');
  }, [room.propertyAddress, room.propertyName]);

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`;

  const zaloHref = useMemo(() => {
    if (!zaloPhone?.trim()) return null;
    const msg = isEn
      ? selectedRangeLabel
        ? `Hi 23 Residence, I would like to ask about ${room.name} (${room.propertyName}) for ${selectedRangeLabel}.`
        : `Hi 23 Residence, I would like to ask about ${room.name} (${room.propertyName}).`
      : selectedRangeLabel
        ? `Chào 23 Residence, mình muốn hỏi thêm về phòng ${room.name} (${room.propertyName}) cho khung giờ ${selectedRangeLabel}.`
        : `Chào 23 Residence, mình muốn hỏi thêm về phòng ${room.name} (${room.propertyName}).`;
    return buildZaloUrl(zaloPhone, msg);
  }, [isEn, room.name, room.propertyName, selectedRangeLabel, zaloPhone]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-detail-drawer-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-[#171310]/60 backdrop-blur-[2px] animate-in fade-in duration-200"
    >
      {/* Sheet / Drawer container */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex w-full max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl bg-[#FDFBF7] text-[#171310] shadow-2xl border-t border-[#e8dfd0] md:h-full md:max-h-none md:max-w-xl md:rounded-none md:rounded-l-2xl md:border-t-0 md:border-l"
      >
        {/* Mobile drag pill */}
        <div
          aria-hidden="true"
          className="flex shrink-0 justify-center pt-2.5 pb-1 md:hidden"
        >
          <div className="h-1.5 w-11 rounded-full bg-[#171310]/20" />
        </div>

        {/* Sticky top header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e8dfd0] bg-[#FDFBF7]/95 px-4 py-2.5 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9a7422] truncate">
              {room.propertyName}
            </p>
            <h2
              id="room-detail-drawer-title"
              className="font-heading text-lg sm:text-xl font-semibold text-[#171310] truncate"
            >
              {room.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close room details' : 'Đóng chi tiết phòng'}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-[#e8dfd0] bg-white text-[#171310] hover:border-[#cba858] hover:bg-[#F7F2E9] active:scale-95 transition-all cursor-pointer touch-manipulation"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="min-w-0 w-full flex-1 overflow-y-auto overscroll-contain">
          {/* 1. Hero photo carousel + thumbnail strip */}
          <div className="border-b border-[#e8dfd0] bg-[#F7F2E9]/60">
            <RoomPhotoCarousel
              images={validImages}
              alt={room.name}
              aspectClassName="aspect-[16/10]"
              activeIndex={safeActiveIndex}
              onIndexChange={setActivePhotoIndex}
              onImageClick={handleOpenLightbox}
              priority
              topLeftBadge={
                <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#171310]/80 backdrop-blur-sm border border-[#cba858]/40 px-2.5 py-1 text-[11px] font-semibold text-[#FDFBF7]">
                  <MapPin
                    className="h-3 w-3 shrink-0 text-[#cba858]"
                    aria-hidden="true"
                  />
                  <span className="truncate">{room.propertyName}</span>
                </span>
              }
              topRightBadge={
                validImages.length > 0 ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenLightbox(safeActiveIndex);
                    }}
                    aria-label={
                      isEn ? 'View photo fullscreen' : 'Xem ảnh toàn màn hình'
                    }
                    className="inline-flex min-h-[40px] sm:min-h-[36px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full bg-[#171310]/75 hover:bg-[#171310] backdrop-blur-sm border border-[#cba858]/35 px-3 py-1 text-[11px] font-semibold text-[#FDFBF7] active:scale-95 transition-all cursor-pointer touch-manipulation"
                  >
                    <Maximize2
                      className="h-3.5 w-3.5 text-[#cba858]"
                      aria-hidden="true"
                    />
                    {isEn ? 'Expand' : 'Phóng to'}
                  </button>
                ) : undefined
              }
            />

            {validImages.length > 1 && (
              <div className="px-4 py-2.5 sm:px-6">
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 snap-x snap-proximity overscroll-x-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                  {validImages.map((src, idx) => {
                    const isActive = idx === safeActiveIndex;
                    return (
                      <button
                        key={`${src}-${idx}`}
                        ref={(el) => {
                          thumbRefs.current[idx] = el;
                        }}
                        type="button"
                        onClick={() => setActivePhotoIndex(idx)}
                        aria-label={
                          isEn
                            ? `Select photo ${idx + 1}/${validImages.length}`
                            : `Chọn ảnh ${idx + 1}/${validImages.length}`
                        }
                        aria-current={isActive ? 'true' : undefined}
                        className={cn(
                          'relative h-12 w-16 sm:h-[52px] sm:w-[72px] min-h-[44px] shrink-0 snap-start overflow-hidden rounded-lg border-2 transition-all cursor-pointer touch-manipulation focus:outline-none',
                          isActive
                            ? 'border-[#cba858] ring-2 ring-[#cba858]/35 opacity-100 scale-[1.02]'
                            : 'border-transparent opacity-65 hover:opacity-100 hover:border-[#cba858]/50'
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          alt={
                            isEn
                              ? `${room.name} thumbnail ${idx + 1}`
                              : `${room.name} ảnh thu nhỏ ${idx + 1}`
                          }
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute bottom-0.5 right-0.5 rounded bg-[#171310]/70 px-1 text-[9px] font-semibold text-[#FDFBF7] tabular-nums">
                          {idx + 1}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-6 px-4 py-5 sm:px-6">
            {/* 2. Room title, branch badge, area / bedType / capacity row */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#cba858]/15 border border-[#cba858]/40 px-2.5 py-1 text-xs font-semibold text-[#7d5d18]">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {isEn
                    ? `${room.propertyName} Branch`
                    : `Cơ sở ${room.propertyName}`}
                </span>
                {validImages.length > 0 && (
                  <span className="text-xs font-medium text-[#7b6b58]">
                    {isEn
                      ? `${validImages.length} ${validImages.length === 1 ? 'photo' : 'photos'}`
                      : `${validImages.length} ảnh thực tế`}
                  </span>
                )}
              </div>

              <h3 className="font-heading text-2xl sm:text-[26px] font-semibold leading-tight text-[#171310]">
                {room.name}
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-0.5">
                <div className="flex items-center gap-2 rounded-xl border border-[#e8dfd0] bg-white px-3 py-2.5">
                  <Users
                    className="h-4 w-4 shrink-0 text-[#cba858]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-wider text-[#8a7a67]">
                      {isEn ? 'Capacity' : 'Sức chứa'}
                    </p>
                    <p className="text-xs font-semibold text-[#171310] truncate">
                      {isEn
                        ? `Up to ${room.capacity} ${room.capacity === 1 ? 'guest' : 'guests'}`
                        : `Tối đa ${room.capacity} khách`}
                    </p>
                  </div>
                </div>

                {room.area && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#e8dfd0] bg-white px-3 py-2.5">
                    <Ruler
                      className="h-4 w-4 shrink-0 text-[#cba858]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-[#8a7a67]">
                        {isEn ? 'Area' : 'Diện tích'}
                      </p>
                      <p className="text-xs font-semibold text-[#171310] truncate">
                        {room.area}
                      </p>
                    </div>
                  </div>
                )}

                {room.bedType && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#e8dfd0] bg-white px-3 py-2.5 col-span-2 sm:col-span-1">
                    <BedDouble
                      className="h-4 w-4 shrink-0 text-[#cba858]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-[#8a7a67]">
                        {isEn ? 'Bed' : 'Giường'}
                      </p>
                      <p className="text-xs font-semibold text-[#171310] truncate">
                        {room.bedType}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* 3. Full amenities & highlights chips */}
            {orderedTags.length > 0 && (
              <section className="space-y-2.5 border-t border-[#e8dfd0] pt-5">
                <div className="flex items-center gap-2">
                  <Sparkles
                    className="h-4 w-4 text-[#cba858]"
                    aria-hidden="true"
                  />
                  <h4 className="text-sm font-semibold text-[#171310]">
                    {isEn ? 'Amenities & Highlights' : 'Tiện ích & điểm nổi bật'}
                  </h4>
                </div>

                <div className="flex flex-wrap gap-2">
                  {orderedTags.map((tag) => {
                    const isHighlight = highlightSet.has(tag.toLowerCase());
                    return (
                      <span
                        key={tag}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium',
                          isHighlight
                            ? 'bg-[#cba858]/15 border border-[#cba858]/50 text-[#6e5013]'
                            : 'bg-white border border-[#e8dfd0] text-[#3a3026]'
                        )}
                      >
                        {isHighlight ? (
                          <Sparkles
                            className="h-3 w-3 shrink-0 text-[#b48a2e]"
                            aria-hidden="true"
                          />
                        ) : (
                          <Check
                            className="h-3 w-3 shrink-0 text-[#cba858]"
                            aria-hidden="true"
                          />
                        )}
                        {tag}
                      </span>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 4. Real per-room combo pricing table (Mon–Thu vs Fri–Sun) */}
            {room.comboPrices && room.comboPrices.length > 0 && (
              <section className="space-y-3 border-t border-[#e8dfd0] pt-5">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Clock
                      className="h-4 w-4 shrink-0 text-[#cba858]"
                      aria-hidden="true"
                    />
                    <h4 className="text-sm font-semibold text-[#171310]">
                      {isEn
                        ? 'Rates by Time Package'
                        : 'Bảng giá theo khung giờ'}
                    </h4>
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-[#7b6b58]">
                    {isEn ? 'Currency: VND' : 'Đơn vị: VNĐ'}
                  </span>
                </div>

                <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-[#e8dfd0] bg-white shadow-xs">
                  <div className="w-full overflow-x-auto overscroll-x-contain">
                    <table className="w-full border-collapse text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#e8dfd0] bg-[#F7F2E9] text-[11px] font-semibold uppercase tracking-wide text-[#6b5a46]">
                          <th className="px-2.5 sm:px-3.5 py-2.5">
                            {isEn ? 'Package' : 'Gói lưu trú'}
                          </th>
                          <th className="px-2.5 sm:px-3 py-2.5 text-right whitespace-nowrap">
                            {isEn ? 'Mon – Thu' : 'Thứ 2 – T5'}
                          </th>
                          <th className="px-2.5 sm:px-3.5 py-2.5 text-right whitespace-nowrap text-[#8a6518]">
                            {isEn ? 'Fri – Sun' : 'Thứ 6 – CN'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e8dfd0]/70">
                        {room.comboPrices.map((combo) => (
                          <tr
                            key={combo.code}
                            className="hover:bg-[#FDFBF7] transition-colors"
                          >
                            <td className="px-2.5 sm:px-3.5 py-2.5 align-top">
                              <p className="font-semibold text-[#171310]">
                                {combo.name}
                              </p>
                              {combo.timeHint && (
                                <p className="mt-0.5 text-[11px] text-[#7b6b58]">
                                  {combo.timeHint}
                                </p>
                              )}
                            </td>
                            <td className="px-2.5 sm:px-3 py-2.5 text-right font-semibold text-[#171310] tabular-nums whitespace-nowrap align-middle">
                              {formatVnd(combo.weekdayPrice, isEn)}
                            </td>
                            <td className="px-2.5 sm:px-3.5 py-2.5 text-right font-semibold text-[#8a6518] tabular-nums whitespace-nowrap align-middle bg-[#cba858]/[0.06]">
                              {formatVnd(combo.weekendPrice, isEn)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {extraHourPrice > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-[#e8dfd0] bg-[#FDFBF7] px-3 sm:px-3.5 py-2.5 text-xs text-[#5a4a37]">
                      <span className="font-medium">
                        {isEn ? 'Extra hour surcharge' : 'Phụ thu ở thêm giờ'}
                      </span>
                      <span className="shrink-0 font-semibold text-[#171310] tabular-nums">
                        {isEn
                          ? `Extra hour: +${formatVnd(extraHourPrice, isEn)}/hr`
                          : `Giờ thêm: +${formatVnd(extraHourPrice, isEn)}/giờ`}
                      </span>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* 5. Cancellation policy & check-in/out note */}
            <section className="space-y-2.5 border-t border-[#e8dfd0] pt-5">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className="h-4 w-4 text-[#cba858]"
                  aria-hidden="true"
                />
                <h4 className="text-sm font-semibold text-[#171310]">
                  {isEn
                    ? 'Cancellation & Stay Policy'
                    : 'Chính sách hủy & lưu trú'}
                </h4>
              </div>

              <div className="rounded-2xl border border-[#e8dfd0] bg-white p-3.5 sm:p-4">
                <ul className="space-y-2 text-xs sm:text-[13px] leading-relaxed text-[#4a3e31]">
                  {policyLines.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#cba858]"
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* 6. Address & Google Maps external link */}
            <section className="space-y-2.5 border-t border-[#e8dfd0] pt-5">
              <div className="flex items-center gap-2">
                <MapPin
                  className="h-4 w-4 text-[#cba858]"
                  aria-hidden="true"
                />
                <h4 className="text-sm font-semibold text-[#171310]">
                  {isEn ? 'Address & Map' : 'Địa chỉ & bản đồ'}
                </h4>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#e8dfd0] bg-white p-3.5 sm:p-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#171310]">
                    23 Residence — {room.propertyName}
                  </p>
                  {room.propertyAddress && (
                    <p className="mt-0.5 text-xs leading-relaxed text-[#6b5a46]">
                      {room.propertyAddress}
                    </p>
                  )}
                </div>

                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#cba858]/60 bg-[#FDFBF7] px-3.5 py-2 text-xs font-semibold text-[#171310] hover:bg-[#cba858]/15 hover:border-[#cba858] transition-colors"
                >
                  <MapPin
                    className="h-3.5 w-3.5 text-[#b48a2e]"
                    aria-hidden="true"
                  />
                  {isEn ? 'Open Google Maps' : 'Mở Google Maps'}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </section>

            {/* 7. Full description */}
            {descriptionLines.length > 0 && (
              <section className="space-y-2.5 border-t border-[#e8dfd0] pt-5 pb-2">
                <h4 className="text-sm font-semibold text-[#171310]">
                  {isEn ? 'Room Description' : 'Mô tả chi tiết phòng'}
                </h4>
                <div className="space-y-2 text-xs sm:text-[13px] leading-relaxed text-[#4a3e31]">
                  {descriptionLines.map((paragraph, idx) => (
                    <p key={idx}>{paragraph}</p>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Sticky bottom CTA bar */}
        <div className="shrink-0 border-t border-[#e8dfd0] bg-white/95 backdrop-blur-md px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 shadow-[0_-8px_24px_-12px_rgba(23,19,16,0.12)]">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium leading-snug text-[#7c5c19]">
            <ShieldCheck
              className="h-3.5 w-3.5 shrink-0 text-[#cba858]"
              aria-hidden="true"
            />
            <span>
              {isEn
                ? `Free ${holdMinutes}-minute room hold · No account required`
                : `Giữ phòng miễn phí ${holdMinutes} phút · Không cần tài khoản`}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0 flex-1">
              {selectedPrice != null && selectedPrice > 0 ? (
                <p className="text-[17px] sm:text-xl font-bold text-[#171310] tabular-nums leading-tight truncate">
                  {formatVnd(selectedPrice, isEn)}
                </p>
              ) : (
                <p className="text-sm font-semibold text-[#171310] leading-tight truncate">
                  {isEn ? 'View schedule & pick time' : 'Xem lịch & chọn giờ'}
                </p>
              )}
              {selectedRangeLabel ? (
                <p className="mt-0.5 text-[11px] font-medium text-[#6b5a46] truncate">
                  {selectedRangeLabel}
                </p>
              ) : (
                <p className="mt-0.5 text-[11px] text-[#8a7a67] truncate">
                  {isEn
                    ? 'Transparent pricing · No hidden fees'
                    : 'Giá minh bạch · Không phụ phí ẩn'}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {zaloHref && (
                <a
                  href={zaloHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={
                    isEn ? 'Quick chat on Zalo' : 'Nhắn Zalo tư vấn nhanh'
                  }
                  title={isEn ? 'Quick chat on Zalo' : 'Nhắn Zalo tư vấn nhanh'}
                  className="inline-flex min-h-[48px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#cba858]/60 bg-[#FDFBF7] px-3 text-xs font-semibold text-[#171310] hover:bg-[#cba858]/15 hover:border-[#cba858] active:scale-[0.98] transition-all touch-manipulation"
                >
                  <MessageCircle
                    className="h-4 w-4 text-[#9a7422]"
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">Zalo</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => onBookNow(room.id)}
                className="inline-flex min-h-[48px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-xl bg-[#171310] px-4 sm:px-5 py-2.5 text-sm font-semibold text-[#FDFBF7] border border-[#cba858]/50 shadow-sm hover:bg-[#2a221c] hover:border-[#cba858] active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
              >
                <span>{isEn ? 'Book now' : 'Đặt ngay'}</span>
                <ArrowRight
                  className="h-4 w-4 text-[#cba858]"
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox preview */}
      {lightboxIndex !== null && validImages[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            isEn
              ? `Fullscreen view of photo ${lightboxIndex + 1}/${validImages.length} for ${room.name}`
              : `Xem toàn màn hình ảnh ${lightboxIndex + 1}/${validImages.length} của ${room.name}`
          }
          onClick={(e) => {
            e.stopPropagation();
            setLightboxIndex(null);
          }}
          className="fixed inset-0 z-[60] flex flex-col bg-[#171310]/95 backdrop-blur-md text-[#FDFBF7]"
        >
          {/* Lightbox top bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex shrink-0 items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-6 border-b border-white/10"
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#cba858] tabular-nums">
                {lightboxIndex + 1} / {validImages.length}
              </p>
              <p className="text-sm font-medium text-[#FDFBF7] truncate">
                {room.name}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label={
                isEn ? 'Close fullscreen view' : 'Đóng xem ảnh toàn màn hình'
              }
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[#FDFBF7] hover:bg-white/20 active:scale-95 transition-all cursor-pointer touch-manipulation"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Main lightbox image */}
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              const t = e.touches[0];
              lightboxTouchStartRef.current = t
                ? { x: t.clientX, y: t.clientY }
                : null;
            }}
            onTouchEnd={(e) => {
              const start = lightboxTouchStartRef.current;
              lightboxTouchStartRef.current = null;
              if (!start) return;
              const t = e.changedTouches[0];
              if (!t) return;
              const diffX = t.clientX - start.x;
              const diffY = t.clientY - start.y;
              if (
                Math.abs(diffX) > 40 &&
                Math.abs(diffX) > Math.abs(diffY) * 1.2
              ) {
                handleLightboxStep(diffX > 0 ? -1 : 1);
              }
            }}
            className="relative flex flex-1 items-center justify-center overflow-hidden p-3 sm:p-8 [touch-action:pan-y]"
          >
            {validImages.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleLightboxStep(-1);
                }}
                aria-label={isEn ? 'Previous photo' : 'Ảnh trước'}
                className="absolute left-2.5 sm:left-6 z-10 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#cba858]/40 bg-[#171310]/85 text-[#FDFBF7] hover:bg-[#171310] hover:border-[#cba858] active:scale-95 transition-all cursor-pointer touch-manipulation shadow-lg"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
            )}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={validImages[lightboxIndex]}
              alt={
                isEn
                  ? `${room.name} - photo ${lightboxIndex + 1}`
                  : `${room.name} - ảnh ${lightboxIndex + 1}`
              }
              decoding="async"
              className="max-h-full max-w-full rounded-xl object-contain shadow-2xl select-none"
            />

            {validImages.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleLightboxStep(1);
                }}
                aria-label={isEn ? 'Next photo' : 'Ảnh tiếp theo'}
                className="absolute right-2.5 sm:right-6 z-10 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#cba858]/40 bg-[#171310]/85 text-[#FDFBF7] hover:bg-[#171310] hover:border-[#cba858] active:scale-95 transition-all cursor-pointer touch-manipulation shadow-lg"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Lightbox bottom thumbnail strip */}
          {validImages.length > 1 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="shrink-0 border-t border-white/10 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6"
            >
              <div className="mx-auto flex max-w-3xl items-center justify-start sm:justify-center gap-2 overflow-x-auto snap-x snap-proximity overscroll-x-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                {validImages.map((src, idx) => {
                  const isCurrent = idx === lightboxIndex;
                  return (
                    <button
                      key={`${src}-lb-${idx}`}
                      ref={(el) => {
                        lightboxThumbRefs.current[idx] = el;
                      }}
                      type="button"
                      onClick={() => {
                        setLightboxIndex(idx);
                        setActivePhotoIndex(idx);
                      }}
                      aria-label={
                        isEn ? `View photo ${idx + 1}` : `Xem ảnh ${idx + 1}`
                      }
                      className={cn(
                        'h-12 w-16 min-h-[44px] shrink-0 snap-start overflow-hidden rounded-lg border-2 transition-all cursor-pointer touch-manipulation',
                        isCurrent
                          ? 'border-[#cba858] opacity-100'
                          : 'border-transparent opacity-50 hover:opacity-90'
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={src}
                        alt={
                          isEn
                            ? `${room.name} photo ${idx + 1}`
                            : `${room.name} ảnh ${idx + 1}`
                        }
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function RoomDetailDrawer({
  open,
  room,
  onClose,
  onBookNow,
  selectedPrice,
  selectedRangeLabel,
  holdMinutes = PENDING_HOLD_MINUTES,
  extraHourPrice = 80000,
  cancellationPolicy,
  zaloPhone,
  locale = 'vi',
}: RoomDetailDrawerProps): JSX.Element | null {
  if (!open || !room) {
    return null;
  }

  return (
    <RoomDetailDrawerInner
      key={room.id}
      room={room}
      onClose={onClose}
      onBookNow={onBookNow}
      selectedPrice={selectedPrice}
      selectedRangeLabel={selectedRangeLabel}
      holdMinutes={holdMinutes}
      extraHourPrice={extraHourPrice}
      cancellationPolicy={cancellationPolicy}
      zaloPhone={zaloPhone}
      locale={locale}
    />
  );
}
