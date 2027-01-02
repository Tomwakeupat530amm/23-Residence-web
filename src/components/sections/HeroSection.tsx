"use client";

import React, { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

import Image from 'next/image';
import hero1 from '../../../public/images/hero-1.jpg';
import hero2 from '../../../public/images/hero-2.jpg';
import hero3 from '../../../public/images/hero-3.jpg';
import hero4 from '../../../public/images/hero-4.jpg';

const slides = [hero1, hero2, hero3, hero4];

export function HeroSection() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const t = useTranslations('Hero');

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <section id="hero" className="relative w-full min-h-[540px] h-[100svh] md:h-screen overflow-hidden bg-bg-dark">
      {/* Background Slides */}
      {slides.map((slide, index) => (
        <div
          key={index}
          className={cn(
            "absolute inset-0 transition-opacity duration-1000",
            index === currentSlide ? "opacity-100 z-10" : "opacity-0 z-0"
          )}
        >
          <Image
            src={slide}
            alt={`23 Residence - Slide ${index + 1}`}
            fill
            className="object-cover object-center"
            placeholder="blur"
            quality={60}
            priority={index === 0}
            fetchPriority={index === 0 ? "high" : "auto"}
          />
        </div>
      ))}

      {/* Dark Gradient Overlay */}
      <div
        className="absolute inset-0 z-20"
        style={{ background: "linear-gradient(160deg, rgba(20, 20, 20, 0.82) 0%, rgba(20, 20, 20, 0.55) 55%, rgba(20, 20, 20, 0.72) 100%)" }}
      />

      {/* Content */}
      <div className="absolute inset-0 z-30 flex flex-col items-center justify-center text-center px-4 pt-20 pb-14 md:pt-0 md:pb-0">
        <h2 className="text-primary-gold tracking-[0.2em] uppercase text-xs sm:text-sm md:text-base font-semibold mb-3 sm:mb-4 animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-150">
          {t('welcome')}
        </h2>
        <h1 className="text-white font-heading text-4xl sm:text-5xl md:text-7xl lg:text-8xl font-bold mb-5 sm:mb-6 animate-in fade-in slide-in-from-bottom-8 duration-1000 delay-300">
          {t('title')}
        </h1>
        <p className="text-[#f4f0ea] max-w-2xl mx-auto text-base sm:text-lg md:text-xl leading-relaxed font-light mb-8 sm:mb-10 animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-500">
          {t('desc')}
        </p>
        <a
          href="#rooms"
          className="min-h-[48px] inline-flex items-center justify-center px-8 sm:px-10 py-3.5 sm:py-4 bg-gradient-to-r from-[#9a7a2e] via-[#c9a84c] to-[#9a7a2e] text-white text-sm md:text-base font-semibold tracking-widest hover:opacity-90 active:scale-[0.98] transition-all rounded-sm shadow-[0_0_20px_rgba(197,168,92,0.4)] hover:shadow-[0_0_30px_rgba(197,168,92,0.6)] animate-in fade-in zoom-in-95 duration-1000 delay-700"
        >
          {t('explore')}
        </a>
      </div>

      {/* Slide Indicator Dots */}
      <div className="absolute bottom-[calc(1.25rem+env(safe-area-inset-bottom))] sm:bottom-8 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5">
        {slides.map((_, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setCurrentSlide(idx)}
            className="min-h-[36px] px-1.5 inline-flex items-center justify-center cursor-pointer"
            aria-label={`Slide ${idx + 1}`}
            aria-current={idx === currentSlide ? "true" : undefined}
          >
            <span
              className={cn(
                "block h-2 rounded-full transition-all duration-300",
                idx === currentSlide ? "bg-primary-gold w-6" : "w-2 bg-white/40 hover:bg-white/70"
              )}
            />
          </button>
        ))}
      </div>
    </section>
  );
}
