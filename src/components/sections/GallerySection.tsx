"use client";

import React, { useState, useEffect } from 'react';
import { Plus, X, ChevronLeft, ChevronRight } from 'lucide-react';

interface GalleryPhoto {
  src: string;
  title: string;
}

const galleryRow1: GalleryPhoto[] = [
  { src: "/images/about-1.jpg", title: "Không Gian Phòng Khách & Ban Công" },
  { src: "/images/hero-1.jpg", title: "Phòng Master Căn Hộ Dịch Vụ" },
  { src: "/images/about-2.jpg", title: "Góc Làm Việc & Thư Giãn" },
  { src: "/images/hero-2.jpg", title: "Phòng Ngủ View Hồ Tây" },
];

const galleryRow2: GalleryPhoto[] = [
  { src: "/images/hero-3.jpg", title: "Chi Tiết Nội Thất Tinh Tế" },
  { src: "/images/hero-4.jpg", title: "Không Gian Bếp Tiện Nghi" },
  { src: "/images/hero-1.jpg", title: "Phòng Khách Sang Trọng" },
  { src: "/images/about-1.jpg", title: "Ánh Sáng Tự Nhiên & Ban Công" },
];

const allPhotos = [...galleryRow1, ...galleryRow2];

export function GallerySection() {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Keyboard navigation for lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lightboxIndex === null) return;
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev !== null ? (prev + 1) % allPhotos.length : null));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) => (prev !== null ? (prev - 1 + allPhotos.length) % allPhotos.length : null));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex]);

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
            Không Gian Nghỉ Dưỡng
          </h4>
          <span className="text-primary-gold text-xs">◆</span>
        </div>
        <h2 className="font-heading text-3xl md:text-5xl text-text-dark font-bold mb-4">
          Thư Viện Ảnh 23 Residence
        </h2>
        <div className="w-20 h-[2px] bg-primary-gold mx-auto mb-5"></div>
        <p className="text-muted-foreground max-w-2xl mx-auto font-light text-sm md:text-base leading-relaxed">
          Khám phá vẻ đẹp kiến trúc tinh tế và những góc không gian ấm cúng, sang trọng tại chuỗi homestay 23 Residence.
        </p>
      </div>

      {/* Full-Bleed 4-Column Mosaic Grid (100% Flush Edge-to-Edge) */}
      <div className="w-full flex flex-col gap-[2px] md:gap-[3px]">
        
        {/* Row 1: 4 Tall / Portrait Photos */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-[2px] md:gap-[3px]">
          {galleryRow1.map((photo, idx) => (
            <div
              key={`row1-${idx}`}
              onClick={() => setLightboxIndex(idx)}
              className="group relative h-64 sm:h-80 md:h-[420px] lg:h-[480px] overflow-hidden cursor-pointer bg-bg-light"
            >
              <img
                src={photo.src}
                alt={photo.title}
                className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                <div className="w-11 h-11 rounded-full bg-white/30 backdrop-blur-md flex items-center justify-center transform scale-75 group-hover:scale-100 transition-transform duration-300 shadow-lg">
                  <Plus size={22} className="text-white" />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Row 2: 4 Landscape / Shorter Photos */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-[2px] md:gap-[3px]">
          {galleryRow2.map((photo, idx) => (
            <div
              key={`row2-${idx}`}
              onClick={() => setLightboxIndex(4 + idx)}
              className="group relative h-44 sm:h-56 md:h-[250px] lg:h-[300px] overflow-hidden cursor-pointer bg-bg-light"
            >
              <img
                src={photo.src}
                alt={photo.title}
                className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                <div className="w-10 h-10 rounded-full bg-white/30 backdrop-blur-md flex items-center justify-center transform scale-75 group-hover:scale-100 transition-transform duration-300 shadow-lg">
                  <Plus size={20} className="text-white" />
                </div>
              </div>
            </div>
          ))}
        </div>

      </div>

      {/* ================= FULLSCREEN LIGHTBOX MODAL ================= */}
      {lightboxIndex !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-md p-4 animate-in fade-in duration-200">
          
          {/* Close Button */}
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            className="absolute top-6 right-6 z-50 w-11 h-11 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/20"
            aria-label="Đóng ảnh"
          >
            <X size={22} />
          </button>

          {/* Prev Button */}
          <button
            type="button"
            onClick={() => setLightboxIndex((prev) => (prev !== null ? (prev - 1 + allPhotos.length) % allPhotos.length : null))}
            className="absolute left-4 md:left-8 top-1/2 -translate-y-1/2 z-50 w-12 h-12 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/20 shadow-lg"
            aria-label="Ảnh trước"
          >
            <ChevronLeft size={24} />
          </button>

          {/* Next Button */}
          <button
            type="button"
            onClick={() => setLightboxIndex((prev) => (prev !== null ? (prev + 1) % allPhotos.length : null))}
            className="absolute right-4 md:right-8 top-1/2 -translate-y-1/2 z-50 w-12 h-12 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/20 shadow-lg"
            aria-label="Ảnh sau"
          >
            <ChevronRight size={24} />
          </button>

          {/* Main Lightbox Image View */}
          <div className="max-w-5xl max-h-[85vh] flex flex-col items-center">
            <img 
              src={allPhotos[lightboxIndex].src} 
              alt={allPhotos[lightboxIndex].title}
              className="max-w-full max-h-[75vh] object-contain rounded-sm shadow-2xl select-none"
            />
            
            {/* Caption Info & Counter */}
            <div className="mt-4 text-center">
              <h4 className="font-heading text-lg md:text-xl font-bold text-white">
                {allPhotos[lightboxIndex].title}
              </h4>
              <div className="mt-2 inline-block px-3 py-0.5 bg-white/10 rounded-full text-xs text-primary-gold font-medium">
                {lightboxIndex + 1} / {allPhotos.length}
              </div>
            </div>
          </div>

        </div>
      )}
    </section>
  );
}
