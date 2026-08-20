"use client";

import React, { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

import Image from 'next/image';
import hero1 from '../../../public/images/hero-1.jpg';
import hero2 from '../../../public/images/hero-2.jpg';
import hero3 from '../../../public/images/hero-3.jpg';
import hero4 from '../../../public/images/hero-4.jpg';

const slides = [hero1, hero2, hero3, hero4];

export function HeroSection() {
  const [currentSlide, setCurrentSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <section id="hero" className="relative w-full h-screen overflow-hidden bg-bg-dark">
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
      <div className="absolute inset-0 z-30 flex flex-col items-center justify-center text-center px-4">
        <h2 className="text-primary-gold tracking-[0.2em] uppercase text-sm md:text-base font-semibold mb-4 animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-150">
          Welcome to
        </h2>
        <h1 className="text-white font-heading text-5xl md:text-7xl lg:text-8xl font-bold mb-6 animate-in fade-in slide-in-from-bottom-8 duration-1000 delay-300">
          23 Residence
        </h1>
        <p className="text-[#f4f0ea] max-w-2xl mx-auto text-lg md:text-xl font-light mb-10 animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-500">
          Một trải nghiệm lưu trú riêng tư, nơi từng không gian được chăm chút để mang đến cảm giác thoải mái như đang trở về nhà.
        </p>
        <a
          href="#rooms"
          className="px-10 py-4 bg-gradient-to-r from-[#9a7a2e] via-[#c9a84c] to-[#9a7a2e] text-white text-sm md:text-base font-semibold tracking-widest hover:opacity-90 transition-opacity rounded-sm shadow-[0_0_20px_rgba(197,168,92,0.4)] hover:shadow-[0_0_30px_rgba(197,168,92,0.6)] animate-in fade-in zoom-in-95 duration-1000 delay-700"
        >
          KHÁM PHÁ NGAY
        </a>
      </div>

      {/* Slide Indicator Dots */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2">
        {slides.map((_, idx) => (
          <button
            key={idx}
            onClick={() => setCurrentSlide(idx)}
            className={cn(
              "w-2 h-2 rounded-full transition-all duration-300",
              idx === currentSlide ? "bg-primary-gold w-6" : "bg-white/40 hover:bg-white/70"
            )}
            aria-label={`Slide ${idx + 1}`}
          />
        ))}
      </div>
    </section>
  );
}
