"use client";

import React, { useState, useEffect } from 'react';
import { 
  MapPin, 
  Maximize, 
  Users, 
  Bed, 
  Check, 
  ArrowRight, 
  Eye, 
  X, 
  ChevronLeft, 
  ChevronRight,
  Wifi,
  Tv,
  Coffee,
  Utensils,
  KeyRound,
  Wind,
  Sparkles,
  Phone
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { DEFAULT_HOTLINE } from '@/lib/booking';

export interface Branch {
  id: string;
  name: string;
  district: string;
  address: string;
  addressShort: string;
  tagline: string;
  description: string;
  image: string;
  galleryImages: string[];
  roomTypes: string;
  capacity: string;
  area: string;
  badge: string;
  price: string;
  amenitiesList: { name: string; icon: string }[];
  nearby: string[];
}

function renderAmenityIcon(iconName: string) {
  switch (iconName) {
    case 'wifi':
      return <Wifi size={14} className="text-primary-gold" />;
    case 'wind':
      return <Wind size={14} className="text-primary-gold" />;
    case 'tv':
      return <Tv size={14} className="text-primary-gold" />;
    case 'coffee':
      return <Coffee size={14} className="text-primary-gold" />;
    case 'utensils':
      return <Utensils size={14} className="text-primary-gold" />;
    case 'key':
      return <KeyRound size={14} className="text-primary-gold" />;
    case 'sparkles':
      return <Sparkles size={14} className="text-primary-gold" />;
    default:
      return <Check size={14} className="text-primary-gold" />;
  }
}

function resolveDistrict(branch: Branch): string {
  const parts = (branch.address || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 3) {
    return parts[parts.length - 2]
      .replace(/^(Quận|Q\.|District|Dist\.)\s+/i, '')
      .trim();
  }
  return branch.district;
}

function formatHotlineDisplay(phone: string): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10 && digits === trimmed) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return trimmed;
}

export function RoomsSection({
  branches = [],
  hotline,
}: {
  branches?: Branch[];
  hotline?: string;
}) {
  const t = useTranslations('Rooms');
  const router = useRouter();
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
  const [currentImageIndex, setCurrentImageIndex] = useState<number>(0);

  const resolvedHotline = hotline?.trim() || DEFAULT_HOTLINE;
  const telHref = `tel:${resolvedHotline.replace(/[^\d+]/g, '') || DEFAULT_HOTLINE}`;
  const displayHotline = formatHotlineDisplay(resolvedHotline);

  // Lock body scroll when drawer is open (restore '' so body overflow-x-clip stays intact)
  useEffect(() => {
    if (!selectedBranch) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [selectedBranch]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedBranch(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleNextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedBranch) return;
    setCurrentImageIndex((prev) => (prev + 1) % selectedBranch.galleryImages.length);
  };

  const handlePrevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedBranch) return;
    setCurrentImageIndex((prev) => (prev - 1 + selectedBranch.galleryImages.length) % selectedBranch.galleryImages.length);
  };

  const handleBookNow = () => {
    if (selectedBranch) {
      router.push(`/search?location=${encodeURIComponent(selectedBranch.id)}`);
      setSelectedBranch(null);
    }
  };

  return (
    <section id="rooms" className="py-16 md:py-24 bg-bg-light relative font-sans">
      <div className="container mx-auto px-4 sm:px-6 md:px-12">
        {/* Header */}
        <div className="text-center mb-12 md:mb-16">
          <div className="inline-flex items-center gap-2 mb-3">
            <span className="text-primary-gold text-xs">◆</span>
            <h4 className="text-primary-gold uppercase tracking-[0.25em] text-xs md:text-sm font-semibold">
              {t('subtitle')}
            </h4>
            <span className="text-primary-gold text-xs">◆</span>
          </div>
          <h2 className="font-heading text-3xl md:text-5xl text-text-dark font-bold mb-5">
            {t('title')}
          </h2>
          <div className="w-20 h-[2px] bg-primary-gold mx-auto mb-6"></div>
          <p className="text-muted-foreground max-w-2xl mx-auto font-light text-sm md:text-base leading-relaxed">
            {t('desc')}
          </p>
        </div>

        {/* Branch Cards Grid - Minimalist Outer Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
          {branches.map((branch, idx) => (
            <motion.div 
              key={branch.id} 
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: idx * 0.15 }}
              className="group flex flex-col bg-white rounded-lg overflow-hidden border border-gray-100 shadow-md hover:shadow-2xl transition-all duration-500 hover:-translate-y-1.5"
            >
              {/* Image Container with Center Action on Hover */}
              <div 
                onClick={() => {
                  setCurrentImageIndex(0);
                  setSelectedBranch(branch);
                }}
                className="relative h-64 sm:h-72 overflow-hidden bg-black/10 cursor-pointer"
              >
                <Image 
                  src={branch.image} 
                  alt={branch.name} 
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-cover transition-transform duration-700 group-hover:scale-108"
                  quality={60}
                />
                <div className="absolute inset-0 bg-black/15 group-hover:bg-black/45 transition-colors duration-300"></div>
                
                {/* District Badge (Top Left) */}
                <div className="absolute top-3.5 left-3.5 sm:top-4 sm:left-4 z-10">
                  <span className="px-3 py-1 bg-black/60 backdrop-blur-sm text-white text-xs md:text-[11px] font-medium tracking-wider uppercase rounded-full border border-white/20">
                    {t('district')} {resolveDistrict(branch)}
                  </span>
                </div>

                {/* Mobile Touch Affordance Pill (Bottom Right, hidden on md+ where hover button is used) */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentImageIndex(0);
                    setSelectedBranch(branch);
                  }}
                  className="md:hidden absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-sm text-white text-xs font-medium tracking-wide border border-white/20 active:scale-95 transition-transform cursor-pointer"
                >
                  <Eye size={13} className="text-primary-gold shrink-0" />
                  <span>{t('viewDetails')}</span>
                </button>

                {/* Centered Luxury Gold Button (Visible on Hover Only) */}
                <div className="hidden md:flex absolute inset-0 items-center justify-center p-4 z-10 pointer-events-none">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentImageIndex(0);
                      setSelectedBranch(branch);
                    }}
                    className="pointer-events-auto opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 ease-out px-5 py-2 md:px-6 md:py-2.5 bg-[#cba858] hover:bg-[#b5923b] text-[#1c1813] font-semibold text-[11px] md:text-xs tracking-[0.2em] uppercase rounded-none shadow-lg hover:shadow-xl cursor-pointer border border-[#f3de9e]/50"
                  >
                    {t('viewDetails')}
                  </button>
                </div>
              </div>

              {/* Minimal Card Body */}
              <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-primary-gold font-medium uppercase tracking-wider mb-1.5">
                    <MapPin size={13} className="shrink-0" />
                    <span className="truncate">{branch.addressShort}</span>
                  </div>
                  <h3 className="font-heading text-xl md:text-2xl font-bold text-text-dark mb-4">
                    {branch.name}
                  </h3>
                </div>

                {/* Bottom Row: Price + Book Button */}
                <div className="pt-4 border-t border-gray-100 flex items-center justify-between gap-3 flex-wrap mt-auto">
                  <div className="min-w-0">
                    <span className="text-xs md:text-[11px] text-muted-foreground block uppercase font-medium">{t('priceFrom')}</span>
                    <div className="flex items-baseline gap-1 flex-wrap">
                      <span className="text-xl font-bold text-primary-gold">{branch.price}</span>
                      <span className="text-xs text-muted-foreground">{t('perNight')}</span>
                    </div>
                  </div>

                  <Link 
                    href={`/search?location=${encodeURIComponent(branch.id)}`} 
                    className="min-h-[44px] inline-flex items-center justify-center px-5 sm:px-6 py-2.5 bg-primary-gold hover:bg-[#b09349] active:scale-[0.98] text-white text-xs font-semibold uppercase tracking-wider rounded-sm transition-all duration-200 shadow-sm hover:shadow-md cursor-pointer shrink-0"
                  >
                    {t('bookNow')}
                  </Link>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Side Drawer Modal (Appears from Left with blurred background) */}
      {selectedBranch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedBranch.name}
          className="fixed inset-0 z-50 flex"
        >
          {/* Blurred Dim Backdrop */}
          <div 
            className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity duration-300"
            onClick={() => setSelectedBranch(null)}
          />

          {/* Left Drawer Container */}
          <div className="relative w-full max-w-[500px] md:max-w-[540px] bg-white h-[100dvh] shadow-2xl z-10 flex flex-col overflow-hidden animate-in slide-in-from-left duration-300">
            
            {/* Top Image Carousel */}
            <div className="relative h-60 sm:h-64 md:h-72 w-full bg-black shrink-0 overflow-hidden group">
              <Image 
                src={selectedBranch.galleryImages[currentImageIndex]} 
                alt={`${selectedBranch.name} ${currentImageIndex + 1}`}
                fill
                sizes="(max-width: 768px) 100vw, 540px"
                className="object-cover transition-all duration-500"
                quality={60}
              />
              
              {/* Close Button (X in top right of image) */}
              <button
                type="button"
                onClick={() => setSelectedBranch(null)}
                className="absolute top-[calc(0.75rem+env(safe-area-inset-top))] right-3 sm:top-4 sm:right-4 z-20 w-11 h-11 md:w-9 md:h-9 rounded-full bg-black/60 hover:bg-black/90 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer border border-white/20 shadow-md"
                aria-label={t('close')}
              >
                <X size={20} />
              </button>

              {/* Prev Button */}
              <button
                type="button"
                onClick={handlePrevImage}
                className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 md:w-9 md:h-9 rounded-full bg-black/60 hover:bg-black/90 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer border border-white/20"
                aria-label={t('prevPhoto')}
              >
                <ChevronLeft size={20} />
              </button>

              {/* Next Button */}
              <button
                type="button"
                onClick={handleNextImage}
                className="absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 md:w-9 md:h-9 rounded-full bg-black/60 hover:bg-black/90 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer border border-white/20"
                aria-label={t('nextPhoto')}
              >
                <ChevronRight size={20} />
              </button>

              {/* Slide Dots Indicator */}
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center">
                {selectedBranch.galleryImages.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentImageIndex(idx)}
                    className="min-h-[32px] px-1 inline-flex items-center justify-center cursor-pointer"
                    aria-label={`Slide ${idx + 1}`}
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all duration-300 ${
                        idx === currentImageIndex ? 'w-5 bg-primary-gold' : 'w-1.5 bg-white/60 hover:bg-white'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable Content Body */}
            <div className="p-5 sm:p-6 md:p-8 overflow-y-auto overscroll-contain flex-1 font-sans">
              
              {/* Category Subtitle */}
              <div className="text-xs font-semibold text-primary-gold tracking-[0.2em] uppercase mb-1">
                {t('subtitle')} • 23 Residence
              </div>

              {/* Branch Title */}
              <h3 className="font-heading text-2xl md:text-3xl font-bold text-text-dark mb-2 leading-tight">
                {selectedBranch.name}
              </h3>

              {/* Price */}
              <div className="flex items-baseline gap-1.5 flex-wrap mb-5 pb-4 border-b border-gray-100">
                <span className="text-xl md:text-2xl font-bold text-primary-gold">{selectedBranch.price}</span>
                <span className="text-xs text-muted-foreground">{t('perNight')}</span>
                <span className="ml-1 text-xs px-2.5 py-0.5 bg-amber-50 text-amber-900 border border-amber-200 rounded-full font-medium">
                  {selectedBranch.badge}
                </span>
              </div>

              {/* 3 Outlined Specs Badges */}
              <div className="grid grid-cols-3 gap-2 mb-6 text-xs text-gray-700">
                <div className="flex items-center justify-center gap-1 py-2 px-1.5 sm:px-2 border border-gray-200 rounded-sm text-center min-w-0">
                  <Maximize size={13} className="text-primary-gold shrink-0" />
                  <span className="font-medium truncate">{selectedBranch.area}</span>
                </div>
                <div className="flex items-center justify-center gap-1 py-2 px-1.5 sm:px-2 border border-gray-200 rounded-sm text-center min-w-0">
                  <Users size={13} className="text-primary-gold shrink-0" />
                  <span className="font-medium truncate">{selectedBranch.capacity}</span>
                </div>
                <div className="flex items-center justify-center gap-1 py-2 px-1.5 sm:px-2 border border-gray-200 rounded-sm text-center min-w-0">
                  <Bed size={13} className="text-primary-gold shrink-0" />
                  <span className="font-medium truncate">Studio / 1-2PN</span>
                </div>
              </div>

              {/* Small Diamond Separator */}
              <div className="text-center text-primary-gold text-xs my-4">◆</div>

              {/* Description */}
              <div className="mb-6">
                <h5 className="text-xs font-bold text-text-dark uppercase tracking-wider mb-2">
                  {t('spaceIntro')}
                </h5>
                <p className="text-sm text-gray-600 font-light leading-relaxed">
                  {selectedBranch.description}
                </p>
              </div>

              {/* Full Address */}
              <div className="mb-6 p-3.5 bg-bg-light rounded-sm border border-gray-100">
                <div className="flex items-start gap-2 text-xs sm:text-sm text-text-dark">
                  <MapPin size={15} className="text-primary-gold shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="font-semibold block mb-0.5">{t('addressTitle')}</span>
                    <span className="text-muted-foreground break-words">{selectedBranch.address}</span>
                  </div>
                </div>
              </div>

              {/* Amenities Grid */}
              <div className="mb-6">
                <h5 className="text-xs font-bold text-text-dark uppercase tracking-wider mb-3">
                  {t('amenitiesTitle')}
                </h5>
                <div className="grid grid-cols-2 gap-2.5">
                  {selectedBranch.amenitiesList.map((amenity, idx) => (
                    <div 
                      key={idx} 
                      className="flex items-center gap-2 p-2.5 border border-gray-200/80 rounded-sm text-xs text-gray-700 bg-white hover:border-primary-gold transition-colors min-w-0"
                    >
                      {renderAmenityIcon(amenity.icon)}
                      <span className="truncate">{amenity.name}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Nearby Locations */}
              <div className="mb-2">
                <h5 className="text-xs font-bold text-text-dark uppercase tracking-wider mb-2.5">
                  {t('nearbyTitle')}
                </h5>
                <ul className="space-y-2">
                  {selectedBranch.nearby.map((point, idx) => (
                    <li key={idx} className="text-xs sm:text-sm text-muted-foreground flex items-start gap-2">
                      <span className="text-primary-gold text-[10px] mt-1">●</span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Dedicated Bottom CTA Bar (outside scroll container for clean safe-area padding & zero scroll bleed) */}
            <div className="shrink-0 bg-white px-5 sm:px-6 md:px-8 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-gray-100 flex gap-3">
              <button
                type="button"
                onClick={handleBookNow}
                className="flex-1 min-h-[48px] py-3 bg-primary-gold hover:bg-[#b09349] active:scale-[0.98] text-white text-xs md:text-sm font-semibold uppercase tracking-wider rounded-sm transition-all duration-200 shadow-md text-center cursor-pointer"
              >
                {t('bookNow')}
              </button>
              <a
                href={telHref}
                className="min-w-[48px] min-h-[48px] px-4 py-3 bg-bg-dark hover:bg-black active:scale-[0.98] text-white text-xs font-semibold rounded-sm transition-all flex items-center justify-center gap-1.5 shrink-0"
                title={t('callHotline')}
                aria-label={`${t('callHotline')} ${displayHotline}`}
              >
                <Phone size={16} />
                <span className="hidden sm:inline">{displayHotline}</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
