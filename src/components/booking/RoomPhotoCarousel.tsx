'use client';

import React, {
  type JSX,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface RoomPhotoCarouselProps {
  images: string[];
  alt: string;
  aspectClassName?: string; // default 'aspect-[4/3]'
  topLeftBadge?: React.ReactNode; // e.g. Đào Tấn pill
  bottomLeftBadge?: React.ReactNode; // e.g. 2 khách pill
  topRightBadge?: React.ReactNode; // e.g. "Chỉ còn 1 phòng"
  onImageClick?: (index: number) => void;
  priority?: boolean;
  className?: string;
  /** Optional controlled active slide index (e.g. synced with thumbnail strip) */
  activeIndex?: number;
  /** Optional callback fired when slide changes via swipe or arrow click */
  onIndexChange?: (index: number) => void;
}

const MAX_VISIBLE_DOTS = 5;

export function RoomPhotoCarousel({
  images,
  alt,
  aspectClassName = 'aspect-[4/3]',
  topLeftBadge,
  bottomLeftBadge,
  topRightBadge,
  onImageClick,
  priority = false,
  className,
  activeIndex,
  onIndexChange,
}: RoomPhotoCarouselProps): JSX.Element {
  const validImages = useMemo(
    () =>
      images
        .map((src, originalIndex) => ({
          src: typeof src === 'string' ? src.trim() : '',
          originalIndex,
        }))
        .filter((item) => item.src.length > 0),
    [images]
  );

  const count = validImages.length;
  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const programmaticTargetRef = useRef<number | null>(null);
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);
  const lastScrollAtRef = useRef(0);

  const [internalIndex, setInternalIndex] = useState(0);
  const [failedSrcs, setFailedSrcs] = useState<Record<string, true>>({});

  const clampIndex = useCallback(
    (idx: number): number => {
      if (count <= 0) return 0;
      return Math.max(0, Math.min(idx, count - 1));
    },
    [count]
  );

  const currentIndex = clampIndex(
    activeIndex !== undefined ? activeIndex : internalIndex
  );

  const scrollToIndex = useCallback(
    (nextIndex: number, behavior: ScrollBehavior = 'smooth') => {
      const clamped = clampIndex(nextIndex);
      const track = trackRef.current;
      if (track && track.clientWidth > 0) {
        programmaticTargetRef.current = clamped;
        if (programmaticTimerRef.current) {
          clearTimeout(programmaticTimerRef.current);
        }
        track.scrollTo({
          left: clamped * track.clientWidth,
          behavior,
        });
        programmaticTimerRef.current = setTimeout(() => {
          programmaticTargetRef.current = null;
        }, 420);
      }
      setInternalIndex(clamped);
      onIndexChange?.(clamped);
    },
    [clampIndex, onIndexChange]
  );

  // Keep scroll track aligned when activeIndex is controlled externally
  useEffect(() => {
    if (activeIndex === undefined) return;
    const clamped = clampIndex(activeIndex);
    const track = trackRef.current;
    if (!track || track.clientWidth <= 0) return;

    const currentScrollIdx = Math.round(track.scrollLeft / track.clientWidth);
    if (currentScrollIdx !== clamped) {
      programmaticTargetRef.current = clamped;
      if (programmaticTimerRef.current) {
        clearTimeout(programmaticTimerRef.current);
      }
      track.scrollTo({
        left: clamped * track.clientWidth,
        behavior: 'smooth',
      });
      programmaticTimerRef.current = setTimeout(() => {
        programmaticTargetRef.current = null;
      }, 420);
    }
  }, [activeIndex, clampIndex]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (programmaticTimerRef.current) {
        clearTimeout(programmaticTimerRef.current);
      }
    };
  }, []);

  const handleScroll = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      const track = trackRef.current;
      if (!track || track.clientWidth <= 0 || count <= 0) return;

      const measured = clampIndex(
        Math.round(track.scrollLeft / track.clientWidth)
      );

      if (programmaticTargetRef.current !== null) {
        if (measured === programmaticTargetRef.current) {
          programmaticTargetRef.current = null;
        } else {
          return;
        }
      } else {
        lastScrollAtRef.current = Date.now();
      }

      setInternalIndex((prev) => {
        if (prev === measured) return prev;
        return measured;
      });
      if (measured !== currentIndex) {
        onIndexChange?.(measured);
      }
    });
  }, [clampIndex, count, currentIndex, onIndexChange]);

  const handlePrev = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (currentIndex > 0) {
        scrollToIndex(currentIndex - 1);
      }
    },
    [currentIndex, scrollToIndex]
  );

  const handleNext = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (currentIndex < count - 1) {
        scrollToIndex(currentIndex + 1);
      }
    },
    [count, currentIndex, scrollToIndex]
  );

  // Sliding window of up to 5 pagination dots
  const dotIndices = useMemo(() => {
    if (count <= 1) return [];
    if (count <= MAX_VISIBLE_DOTS) {
      return Array.from({ length: count }, (_, idx) => idx);
    }
    const start = Math.max(
      0,
      Math.min(currentIndex - 2, count - MAX_VISIBLE_DOTS)
    );
    return Array.from({ length: MAX_VISIBLE_DOTS }, (_, idx) => start + idx);
  }, [count, currentIndex]);

  if (count === 0) {
    return (
      <div
        className={cn(
          'relative w-full overflow-hidden rounded-xl bg-gradient-to-br from-[#F4EFE6] via-[#FDFBF7] to-[#EDE5D6] border border-[#e8dfd0] select-none',
          aspectClassName,
          className
        )}
      >
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
          <div className="w-11 h-11 rounded-full bg-[#cba858]/15 border border-[#cba858]/35 flex items-center justify-center text-[#9a7422]">
            <ImageOff className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-xs font-medium text-[#6e5d4a]">
            Chưa có hình ảnh phòng
          </p>
        </div>

        {(topLeftBadge || topRightBadge) && (
          <div className="pointer-events-none absolute top-2.5 inset-x-2.5 z-10 flex items-start justify-between gap-2">
            <div className="pointer-events-auto min-w-0 max-w-full">
              {topLeftBadge}
            </div>
            <div className="pointer-events-auto shrink-0 max-w-[55%]">
              {topRightBadge}
            </div>
          </div>
        )}
        {bottomLeftBadge && (
          <div className="absolute bottom-2.5 left-2.5 z-10 max-w-[calc(100%-1.25rem)]">
            {bottomLeftBadge}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'group relative w-full overflow-hidden bg-[#171310]/10 select-none',
        aspectClassName,
        className
      )}
    >
      {/* Native horizontal scroll-snap track (allows vertical page scroll + prevents horizontal bounce) */}
      <div
        ref={trackRef}
        onScroll={handleScroll}
        onPointerDown={(e) => {
          pointerStartRef.current = { x: e.clientX, y: e.clientY };
          isDraggingRef.current = false;
        }}
        onPointerMove={(e) => {
          const start = pointerStartRef.current;
          if (!start) return;
          if (
            Math.abs(e.clientX - start.x) > 8 ||
            Math.abs(e.clientY - start.y) > 8
          ) {
            isDraggingRef.current = true;
          }
        }}
        onPointerUp={() => {
          pointerStartRef.current = null;
        }}
        onPointerCancel={() => {
          pointerStartRef.current = null;
          isDraggingRef.current = false;
        }}
        role="region"
        aria-roledescription="carousel"
        aria-label={`Thư viện ảnh ${alt}`}
        className="flex h-full w-full overflow-x-auto snap-x snap-mandatory overscroll-x-contain [touch-action:pan-x_pan-y] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {validImages.map((item, idx) => {
          const isFailed = Boolean(failedSrcs[item.src]);
          const isClickable = Boolean(onImageClick);

          return (
            <div
              key={`${item.src}-${item.originalIndex}`}
              onClick={
                isClickable
                  ? () => {
                      if (
                        isDraggingRef.current ||
                        Date.now() - lastScrollAtRef.current < 260
                      ) {
                        isDraggingRef.current = false;
                        return;
                      }
                      onImageClick?.(item.originalIndex);
                    }
                  : undefined
              }
              role={isClickable ? 'button' : undefined}
              tabIndex={isClickable ? 0 : undefined}
              aria-label={
                isClickable
                  ? `Xem ảnh ${idx + 1}/${count} của ${alt}`
                  : undefined
              }
              onKeyDown={
                isClickable
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onImageClick?.(item.originalIndex);
                      }
                    }
                  : undefined
              }
              className={cn(
                'relative h-full w-full shrink-0 snap-center snap-always bg-[#F4EFE6]',
                isClickable && 'cursor-pointer focus:outline-none'
              )}
            >
              {isFailed ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#F4EFE6] to-[#EDE5D6] text-[#7c6a55]">
                  <ImageOff className="h-5 w-5 text-[#cba858]" aria-hidden="true" />
                  <span className="text-[11px] font-medium">
                    Không tải được ảnh
                  </span>
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.src}
                  alt={`${alt} - ảnh ${idx + 1}`}
                  loading={priority && idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                  onError={() =>
                    setFailedSrcs((prev) =>
                      prev[item.src] ? prev : { ...prev, [item.src]: true }
                    )
                  }
                  className="h-full w-full object-cover transition-transform duration-500 ease-out"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Subtle bottom scrim for badge, dots & counter readability */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#171310]/60 via-[#171310]/15 to-transparent"
      />

      {/* Top corner badges in non-overlapping flex row */}
      {(topLeftBadge || topRightBadge) && (
        <div className="pointer-events-none absolute top-2.5 inset-x-2.5 z-10 flex items-start justify-between gap-2">
          <div
            className={cn(
              'pointer-events-auto min-w-0',
              topRightBadge ? 'max-w-[55%]' : 'max-w-full'
            )}
          >
            {topLeftBadge}
          </div>
          <div className="pointer-events-auto shrink-0 max-w-[55%]">
            {topRightBadge}
          </div>
        </div>
      )}

      {/* Prev / Next buttons (>= 44px accessible touch target, z-20 above badges, hover-revealed on pointer devices and visible on touch tablets) */}
      {count > 1 && currentIndex > 0 && (
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Ảnh trước"
          className="hidden sm:flex absolute left-1.5 top-1/2 -translate-y-1/2 z-20 min-w-[44px] min-h-[44px] items-center justify-center opacity-90 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-200 cursor-pointer touch-manipulation focus:outline-none"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#171310]/75 text-[#FDFBF7] border border-[#cba858]/40 shadow-md backdrop-blur-sm hover:bg-[#171310] hover:border-[#cba858] active:scale-95 transition-all">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </span>
        </button>
      )}

      {count > 1 && currentIndex < count - 1 && (
        <button
          type="button"
          onClick={handleNext}
          aria-label="Ảnh tiếp theo"
          className="hidden sm:flex absolute right-1.5 top-1/2 -translate-y-1/2 z-20 min-w-[44px] min-h-[44px] items-center justify-center opacity-90 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-200 cursor-pointer touch-manipulation focus:outline-none"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#171310]/75 text-[#FDFBF7] border border-[#cba858]/40 shadow-md backdrop-blur-sm hover:bg-[#171310] hover:border-[#cba858] active:scale-95 transition-all">
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </button>
      )}

      {/* Bottom overlay row: bottomLeftBadge + centered pagination dots + 1/12 pill without overlap */}
      {(bottomLeftBadge || count > 1) && (
        <div
          className={cn(
            'pointer-events-none absolute inset-x-2.5 bottom-2.5 z-10 flex items-end justify-between gap-1.5'
          )}
        >
          <div
            className={cn(
              'min-w-0',
              bottomLeftBadge
                ? count > 1
                  ? 'pointer-events-auto shrink max-w-[46%]'
                  : 'pointer-events-auto shrink max-w-full'
                : 'flex-1'
            )}
          >
            {bottomLeftBadge}
          </div>

          {count > 1 && (
            <div
              aria-hidden="true"
              className="pointer-events-none shrink-0 flex items-center gap-1.5 px-2 py-1 rounded-full bg-[#171310]/40 backdrop-blur-[2px]"
            >
              {dotIndices.map((dotIdx, pos) => {
                const isActive = dotIdx === currentIndex;
                const isOuterClipped =
                  count > MAX_VISIBLE_DOTS &&
                  ((pos === 0 && dotIdx > 0) ||
                    (pos === dotIndices.length - 1 && dotIdx < count - 1));

                return (
                  <span
                    key={dotIdx}
                    className={cn(
                      'rounded-full transition-all duration-200',
                      isActive
                        ? 'h-1.5 w-3.5 bg-[#cba858] shadow-xs'
                        : isOuterClipped
                          ? 'h-1 w-1 bg-[#FDFBF7]/55'
                          : 'h-1.5 w-1.5 bg-[#FDFBF7]/75'
                    )}
                  />
                );
              })}
            </div>
          )}

          <div
            className={cn(
              'flex justify-end',
              bottomLeftBadge ? 'shrink-0' : 'flex-1'
            )}
          >
            {count > 1 && (
              <div
                aria-live="polite"
                className="pointer-events-none shrink-0 rounded-full bg-[#171310]/75 backdrop-blur-sm border border-[#cba858]/30 px-2 py-0.5 text-[11px] font-semibold tracking-tight text-[#FDFBF7] tabular-nums shadow-xs whitespace-nowrap"
              >
                {currentIndex + 1}/{count}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
