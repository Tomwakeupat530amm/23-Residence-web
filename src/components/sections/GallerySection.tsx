"use client";

import React, { useState, useEffect } from 'react';
import { Plus, X, ChevronLeft, ChevronRight } from 'lucide-react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';

interface GalleryPhoto {
  id: string;
  url: string;
  title: string | null;
}

function getRowGridCols(count: number): string {
  if (count <= 1) return 'grid-cols-1';
  if (count === 2) return 'grid-cols-2';
  if (count === 3 || count === 6) return 'grid-cols-2 md:grid-cols-3';
  if (count === 5) return 'grid-cols-2 md:grid-cols-5';
  return 'grid-cols-2 md:grid-cols-4';
}

function getRowImageSizes(count: number): string {
  if (count <= 1) return '100vw';
  if (count === 2) return '50vw';
  if (count === 3 || count === 6) return '(max-width: 768px) 50vw, 33.33vw';
  if (count === 5) return '(max-width: 768px) 50vw, 20vw';
  return '(max-width: 768px) 50vw, 25vw';
}

export function GallerySection({ images = [] }: { images?: GalleryPhoto[] }) {
  const t = useTranslations('Gallery');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Split into two balanced edge-to-edge editorial rows when there are 5+ photos
  const shouldSplitRows = images.length >= 5;
  const midpoint = shouldSplitRows ? Math.ceil(images.length / 2) : images.length;
  const galleryRow1 = images.slice(0, midpoint);
  const galleryRow2 = shouldSplitRows ? images.slice(midpoint) : [];

  // Keyboard navigation for lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lightboxIndex === null) return;
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev !== null ? (prev + 1) % images.length : null
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev !== null ? (prev - 1 + images.length) % images.length : null
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex, images.length]);

  // Lock body scroll when lightbox is open (restore '' so body overflow-x-clip stays intact)
  useEffect(() => {
    if (lightboxIndex === null) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [lightboxIndex]);

  const row1GridClass = getRowGridCols(galleryRow1.length);
  const row1Sizes = getRowImageSizes(galleryRow1.length);
  const row2GridClass = getRowGridCols(galleryRow2.length);
  const row2Sizes = getRowImageSizes(galleryRow2.length);

  return (
    <section
      id="gallery"
      className="w-full pt-20 md:pt-28 pb-0 bg-white text-text-dark relative font-sans overflow-x-clip"
    >
      {/* Elegantly Padded Section Heading */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 text-center mb-10 md:mb-14">
        <div className="inline-flex items-center gap-2 mb-3">
          <span className="text-primary-gold text-xs">◆</span>
          <h4 className="text-primary-gold uppercase tracking-[0.25em] text-xs md:text-sm font-semibold">
            {t('subtitle')}
          </h4>
          <span className="text-primary-gold text-xs">◆</span>
        </div>
        <h2 className="font-heading text-3xl md:text-5xl text-text-dark font-bold mb-4">
          {t('title')}
        </h2>
        <div className="w-20 h-[2px] bg-primary-gold mx-auto mb-5"></div>
        <p className="text-muted-foreground max-w-2xl mx-auto font-light text-sm md:text-base leading-relaxed">
          {t('desc')}
        </p>
      </div>

      {images.length === 0 ? (
        <div className="max-w-7xl mx-auto px-4 md:px-8 text-center pb-20">
          <div className="inline-block p-8 bg-gray-50 rounded-2xl border border-gray-100 border-dashed">
            <p className="text-gray-400 font-light italic">{t('updating')}</p>
          </div>
        </div>
      ) : (
        /* Full-Bleed Edge-to-Edge Mosaic Strip (zero horizontal padding) */
        <div className="w-full max-w-none px-0 mx-0 flex flex-col gap-[2px] md:gap-[3px]">
          {/* Row 1: Editorial Portrait Aspect Ratio */}
          {galleryRow1.length > 0 && (
            <div className={`w-full grid ${row1GridClass} gap-[2px] md:gap-[3px]`}>
              {galleryRow1.map((photo, idx) => {
                const isLastOddMobile =
                  galleryRow1.length > 1 &&
                  galleryRow1.length % 2 === 1 &&
                  idx === galleryRow1.length - 1;
                return (
                  <motion.button
                    key={`row1-${photo.id}`}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.55, delay: (idx % 4) * 0.08 }}
                    className={`group relative w-full overflow-hidden cursor-pointer bg-bg-light text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-gold ${
                      isLastOddMobile
                        ? 'col-span-2 md:col-span-1 aspect-[16/10] md:aspect-[4/5]'
                        : 'aspect-[4/5]'
                    }`}
                    aria-label={photo.title || `Xem ảnh ${idx + 1}`}
                  >
                    <Image
                      src={photo.url}
                      alt={photo.title || 'Gallery image'}
                      fill
                      sizes={isLastOddMobile ? '(max-width: 768px) 100vw, 25vw' : row1Sizes}
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                      quality={75}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                      <div className="w-11 h-11 rounded-full bg-white/25 backdrop-blur-md border border-white/30 flex items-center justify-center transform scale-75 group-hover:scale-100 transition-transform duration-300 shadow-lg">
                        <Plus size={22} className="text-white" />
                      </div>
                      {photo.title && (
                        <span className="absolute bottom-3 left-3 right-3 text-xs md:text-sm font-medium text-white/95 truncate drop-shadow-sm">
                          {photo.title}
                        </span>
                      )}
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}

          {/* Row 2: Cinematic Landscape Aspect Ratio */}
          {galleryRow2.length > 0 && (
            <div className={`w-full grid ${row2GridClass} gap-[2px] md:gap-[3px]`}>
              {galleryRow2.map((photo, idx) => {
                const globalIndex = galleryRow1.length + idx;
                const isLastOddMobile =
                  galleryRow2.length > 1 &&
                  galleryRow2.length % 2 === 1 &&
                  idx === galleryRow2.length - 1;
                return (
                  <motion.button
                    key={`row2-${photo.id}`}
                    type="button"
                    onClick={() => setLightboxIndex(globalIndex)}
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.55, delay: (idx % 4) * 0.08 }}
                    className={`group relative w-full overflow-hidden cursor-pointer bg-bg-light text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-gold ${
                      isLastOddMobile
                        ? 'col-span-2 md:col-span-1 aspect-[16/9] md:aspect-[4/3]'
                        : 'aspect-[4/3]'
                    }`}
                    aria-label={photo.title || `Xem ảnh ${globalIndex + 1}`}
                  >
                    <Image
                      src={photo.url}
                      alt={photo.title || 'Gallery image'}
                      fill
                      sizes={isLastOddMobile ? '(max-width: 768px) 100vw, 25vw' : row2Sizes}
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                      quality={75}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-white/25 backdrop-blur-md border border-white/30 flex items-center justify-center transform scale-75 group-hover:scale-100 transition-transform duration-300 shadow-lg">
                        <Plus size={20} className="text-white" />
                      </div>
                      {photo.title && (
                        <span className="absolute bottom-3 left-3 right-3 text-xs md:text-sm font-medium text-white/95 truncate drop-shadow-sm">
                          {photo.title}
                        </span>
                      )}
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= FULLSCREEN LIGHTBOX MODAL ================= */}
      {lightboxIndex !== null && images[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 h-[100dvh] z-50 flex items-center justify-center bg-black/95 backdrop-blur-md pt-[calc(3.75rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] px-3 sm:p-6 animate-in fade-in duration-200"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIndex(null);
            }}
            className="absolute top-[calc(0.75rem+env(safe-area-inset-top))] right-[calc(0.75rem+env(safe-area-inset-right))] sm:top-6 sm:right-6 z-50 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer border border-white/20"
            aria-label="Đóng ảnh"
          >
            <X size={22} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIndex((prev) =>
                prev !== null ? (prev - 1 + images.length) % images.length : null
              );
            }}
            className="absolute left-2 sm:left-4 md:left-8 top-1/2 -translate-y-1/2 z-50 w-11 h-11 md:w-12 md:h-12 rounded-full bg-white/10 hover:bg-white/25 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer border border-white/20 shadow-lg"
            aria-label="Ảnh trước"
          >
            <ChevronLeft size={24} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIndex((prev) =>
                prev !== null ? (prev + 1) % images.length : null
              );
            }}
            className="absolute right-2 sm:right-4 md:right-8 top-1/2 -translate-y-1/2 z-50 w-11 h-11 md:w-12 md:h-12 rounded-full bg-white/10 hover:bg-white/25 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer border border-white/20 shadow-lg"
            aria-label="Ảnh sau"
          >
            <ChevronRight size={24} />
          </button>

          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full h-full max-w-[95vw] flex flex-col items-center justify-center"
          >
            <div className="relative flex-1 min-h-0 w-full">
              <Image
                src={images[lightboxIndex].url}
                alt={images[lightboxIndex].title || 'Gallery image'}
                fill
                sizes="100vw"
                className="object-contain rounded-sm shadow-2xl select-none"
                quality={100}
              />
            </div>

            <div className="mt-3 sm:mt-4 shrink-0 text-center px-2">
              {images[lightboxIndex].title && (
                <h4 className="font-heading text-base sm:text-lg md:text-xl font-bold text-white">
                  {images[lightboxIndex].title}
                </h4>
              )}
              <div className="mt-1.5 inline-block px-3 py-0.5 bg-white/10 rounded-full text-xs text-primary-gold font-medium">
                {lightboxIndex + 1} / {images.length}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
