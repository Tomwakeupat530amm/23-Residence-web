"use client";

import React from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import about1 from '../../../public/images/about-1.jpg';
import about2 from '../../../public/images/about-2.jpg';

export function AboutSection() {
  return (
    <section id="about" className="py-24 bg-bg-light overflow-hidden">
      <div className="container mx-auto px-6 md:px-12">
        <div className="flex flex-col lg:flex-row items-center gap-16">

          {/* Image Side - Dual Overlapping Composition */}
          <motion.div 
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="w-full lg:w-1/2 relative"
          >
            <div className="relative w-full max-w-md md:max-w-lg mx-auto h-[460px] sm:h-[520px] md:h-[560px]">
              {/* Decorative Gold Border Frame */}
              <div className="absolute top-4 left-4 w-[72%] h-[78%] border-2 border-primary-gold/40 z-0 hidden sm:block -translate-x-3 -translate-y-3"></div>

              {/* Main Image (Top - Left) */}
              <div className="absolute top-0 left-0 w-[75%] h-[80%] z-10 overflow-hidden shadow-2xl">
                <Image
                  src={about1}
                  alt="23 Residence Space"
                  fill
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-cover transition-transform duration-700 hover:scale-105"
                  placeholder="blur"
                  priority={true}
                  quality={60}
                />
              </div>

              <div className="absolute bottom-0 right-0 w-[58%] h-[58%] z-20 overflow-hidden shadow-2xl border-4 border-bg-light">
                <Image
                  src={about2}
                  alt="23 Residence Detail"
                  fill
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-cover transition-transform duration-700 hover:scale-105"
                  placeholder="blur"
                  quality={60}
                />
              </div>

              {/* Small Decorative Gold Accent Block */}
              <div className="absolute bottom-4 left-6 z-30 bg-primary-gold/90 backdrop-blur-sm text-white px-4 py-2 text-xs tracking-widest uppercase font-medium shadow-lg hidden sm:block">
                23 Residence
              </div>
            </div>
          </motion.div>

          {/* Text Side */}
          <motion.div 
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="w-full lg:w-1/2 flex flex-col items-center lg:items-start text-center lg:text-left"
          >
            <h4 className="text-primary-gold uppercase tracking-[0.2em] text-sm font-semibold mb-4">
              Về Chúng Tôi
            </h4>
            <h2 className="font-heading text-4xl md:text-5xl text-text-dark font-bold mb-8 leading-tight">
              Một Nơi Để <br className="hidden md:block" />
              Ở Lại Thật Lâu
            </h2>
            <div className="w-20 h-1 bg-primary-gold mb-8"></div>
            <p className="text-muted-foreground text-lg leading-relaxed mb-6 font-light">
              23 Residence mang đến một không gian lưu trú riêng tư, nơi vẻ đẹp của kiến trúc, sự tiện nghi hiện đại và cảm giác thoải mái được cân bằng trong từng chi tiết.
            </p>
            <p className="text-muted-foreground text-lg leading-relaxed mb-10 font-light">
              Mỗi căn phòng được chăm chút với tinh thần thanh lịch và ấm cúng, tạo nên một nơi để nghỉ ngơi, thư giãn và tận hưởng những khoảng thời gian thật trọn vẹn.
            </p>
            <a
              href="#rooms"
              className="inline-flex items-center gap-2 px-8 py-3 border border-primary-gold text-primary-gold hover:bg-primary-gold hover:text-white transition-colors duration-300 tracking-wider text-sm font-medium uppercase"
            >
              Khám Phá Phòng Nghỉ
            </a>
          </motion.div>

        </div>
      </div>
    </section>
  );
}
