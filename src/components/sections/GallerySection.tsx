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

export function GallerySection({ images = [] }: { images?: GalleryPhoto[] }) {
  const t = useTranslations('Gallery');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Divide images into two rows for mosaic effect if there are enough
  const midpoint = Math.ceil(images.length / 2);
  const galleryRow1 = images.slice(0, midpoint);
  const galleryRow2 = images.slice(midpoint);

  // Keyboard navigation for lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lightboxIndex === null) return;
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev !== null ? (prev + 1) % images.length : null));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) => (prev !== null ? (prev - 1 + images.length) % images.length : null));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex, images.length]);

  // Lock body scroll when lightbox is open
  useEffect(() => {
    if (lightboxIndex !== null) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [lightboxIndex]);

  return (
    <section id="gallery" className="pt-20 md:pt-28 pb-0 bg-white text-text-dark relative font-sans overflow-hidden">
      {/* Header Container */}
      <div className="container mx-auto px-6 md:px-12 text-center mb-12 md:mb-16">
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
        <div className="container mx-auto px-6 text-center pb-20">
          <div className="inline-block p-8 bg-gray-50 rounded-2xl border border-gray-100 border-dashed">
            <p className="text-gray-400 font-light italic">{t('updating')}</p>
          </div>
        </div>
      ) : (
        <>
          {/* Full-Bleed Mosaic Grid */}
          <div className="w-full flex flex-col gap-[2px] md:gap-[3px]">
        
        {/* Row 1: Tall / Portrait Photos */}
        {galleryRow1.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-[2px] md:gap-[3px]">
            {galleryRow1.map((photo, idx) => (
              <motion.div
                key={`row1-${photo.id}`}
                onClick={() => setLightboxIndex(idx)}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: (idx % 4) * 0.1 }}
                className="group relative h-64 sm:h-80 md:h-[420px] lg:h-[480px] overflow-hidden cursor-pointer bg-bg-light"
              >
                <Image
                  src={photo.url}
                  alt={photo.title || 'Gallery image'}
                  fill
                  sizes="(max-width: 768px) 50vw, 25vw"
                  className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  quality={70}
                />
                <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                  <div className="w-11 h-11 rounded-full bg-white/30 backdrop-blur-md flex items-center justify-center transform scale-75 group-hover:scale-100 transition-transform duration-300 shadow-lg">
                    <Plus size={22} className="text-white" />
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {/* Row 2: Landscape / Shorter Photos */}
        {galleryRow2.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-[2px] md:gap-[3px]">
            {galleryRow2.map((photo, idx) => (
              <motion.div
                key={`row2-${photo.id}`}
                onClick={() => setLightboxIndex(galleryRow1.length + idx)}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: (idx % 4) * 0.1 }}
                className="group relative h-44 sm:h-56 md:h-[250px] lg:h-[300px] overflow-hidden cursor-pointer bg-bg-light"
              >
                <Image
                  src={photo.url}
                  alt={photo.title || 'Gallery image'}
                  fill
                  sizes="(max-width: 768px) 50vw, 25vw"
                  className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  quality={70}
                />
                <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full bg-white/30 backdrop-blur-md flex items-center justify-center transform scale-75 group-hover:scale-100 transition-transform duration-300 shadow-lg">
                    <Plus size={20} className="text-white" />
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}

      </div>
        </>
      )}

      {/* ================= FULLSCREEN LIGHTBOX MODAL ================= */}
      {lightboxIndex !== null && images[lightboxIndex] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md p-4 animate-in fade-in duration-200">
          
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            className="absolute top-6 right-6 z-50 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/20"
            aria-label="Đóng ảnh"
          >
            <X size={22} />
          </button>

          <button
            type="button"
            onClick={() => setLightboxIndex((prev) => (prev !== null ? (prev - 1 + images.length) % images.length : null))}
            className="absolute left-4 md:left-8 top-1/2 -translate-y-1/2 z-50 w-12 h-12 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/20 shadow-lg"
            aria-label="Ảnh trước"
          >
            <ChevronLeft size={24} />
          </button>

          <button
            type="button"
            onClick={() => setLightboxIndex((prev) => (prev !== null ? (prev + 1) % images.length : null))}
            className="absolute right-4 md:right-8 top-1/2 -translate-y-1/2 z-50 w-12 h-12 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/20 shadow-lg"
            aria-label="Ảnh sau"
          >
            <ChevronRight size={24} />
          </button>

          <div className="w-full h-full max-w-[95vw] max-h-[90vh] flex flex-col items-center justify-center">
            <div className="relative w-full h-[85vh] md:h-[90vh]">
              <Image 
                src={images[lightboxIndex].url} 
                alt={images[lightboxIndex].title || 'Gallery image'}
                fill
                sizes="100vw"
                className="object-contain rounded-sm shadow-2xl select-none"
                quality={100}
              />
            </div>
            
            <div className="mt-4 text-center">
              {images[lightboxIndex].title && (
                <h4 className="font-heading text-lg md:text-xl font-bold text-white">
                  {images[lightboxIndex].title}
                </h4>
              )}
              <div className="mt-2 inline-block px-3 py-0.5 bg-white/10 rounded-full text-xs text-primary-gold font-medium">
                {lightboxIndex + 1} / {images.length}
              </div>
            </div>
          </div>

        </div>
      )}
    </section>
  );
}
