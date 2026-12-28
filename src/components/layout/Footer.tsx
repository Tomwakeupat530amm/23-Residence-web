"use client";

import React from 'react';
import Link from 'next/link';
import { MapPin, Phone, Mail, Clock, MessageCircle } from 'lucide-react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { buildZaloUrl, DEFAULT_HOTLINE } from '@/lib/booking';

export function Footer() {
  const t = useTranslations('Footer');
  return (
    <motion.footer 
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6 }}
      className="bg-bg-dark text-[#cccccc] pt-20 pb-8 border-t border-white/10 font-sans"
    >
      <div className="container mx-auto px-6 md:px-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-16">
          
          {/* Column 1: Logo & Intro */}
          <div className="flex flex-col gap-6">
            <Image 
              src="/logo.png" 
              alt="23 Residence Logo" 
              width={200}
              height={96}
              className="h-24 w-auto object-contain self-start"
            />
            <p className="text-sm leading-relaxed">
              {t('desc')}
            </p>
            <div className="flex gap-4 mt-2">
              <a
                href={buildZaloUrl(DEFAULT_HOTLINE)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Zalo 23 Residence"
                title="Zalo"
                className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center text-[#cccccc] hover:bg-primary-gold hover:border-primary-gold hover:text-white transition-colors duration-300"
              >
                <MessageCircle size={18} />
              </a>
              <a
                href={`tel:${DEFAULT_HOTLINE}`}
                aria-label={`Hotline ${DEFAULT_HOTLINE}`}
                title={DEFAULT_HOTLINE}
                className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center text-[#cccccc] hover:bg-primary-gold hover:border-primary-gold hover:text-white transition-colors duration-300"
              >
                <Phone size={18} />
              </a>
              <a
                href="mailto:23residence.business@gmail.com"
                aria-label="Email 23 Residence"
                title="23residence.business@gmail.com"
                className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center text-[#cccccc] hover:bg-primary-gold hover:border-primary-gold hover:text-white transition-colors duration-300"
              >
                <Mail size={18} />
              </a>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="flex flex-col gap-6">
            <h3 className="text-white font-heading text-xl tracking-wider font-semibold mb-2 relative after:content-[''] after:absolute after:-bottom-2 after:left-0 after:w-12 after:h-[2px] after:bg-primary-gold">
              {t('quickLinks')}
            </h3>
            <ul className="flex flex-col gap-3">
              <li><Link href="#about" className="hover:text-primary-gold transition-colors text-sm">{t('links.about')}</Link></li>
              <li><Link href="#rooms" className="hover:text-primary-gold transition-colors text-sm">{t('links.rooms')}</Link></li>
              <li><Link href="#gallery" className="hover:text-primary-gold transition-colors text-sm">{t('links.gallery')}</Link></li>
              <li><Link href="#contact" className="hover:text-primary-gold transition-colors text-sm">{t('links.contact')}</Link></li>
            </ul>
          </div>

          {/* Column 3: Contact Info */}
          <div className="flex flex-col gap-6">
            <h3 className="text-white font-heading text-xl tracking-wider font-semibold mb-2 relative after:content-[''] after:absolute after:-bottom-2 after:left-0 after:w-12 after:h-[2px] after:bg-primary-gold">
              {t('contactInfo')}
            </h3>
            <ul className="flex flex-col gap-4">
              <li className="flex items-start gap-3 text-sm">
                <MapPin className="text-primary-gold shrink-0 mt-1" size={18} />
                <span>Số 92, Đào Tấn, Ba Đình, Hà Nội</span>
              </li>
              <li className="flex items-center gap-3 text-sm">
                <Phone className="text-primary-gold shrink-0" size={18} />
                <a href={`tel:${DEFAULT_HOTLINE}`} className="hover:text-primary-gold transition-colors">{DEFAULT_HOTLINE}</a>
              </li>
              <li className="flex items-center gap-3 text-sm">
                <Mail className="text-primary-gold shrink-0" size={18} />
                <a href="mailto:23residence.business@gmail.com" className="hover:text-primary-gold transition-colors">23residence.business@gmail.com</a>
              </li>
              <li className="flex items-center gap-3 text-sm">
                <Clock className="text-primary-gold shrink-0" size={18} />
                <span>{t('hotline')}</span>
              </li>
            </ul>
          </div>

          {/* Column 4: Tripadvisor */}
          <div className="flex flex-col gap-6">
            <h3 className="text-white font-heading text-xl tracking-wider font-semibold mb-2 relative after:content-[''] after:absolute after:-bottom-2 after:left-0 after:w-12 after:h-[2px] after:bg-primary-gold">
              {t('reviews')}
            </h3>
            <Image 
              src="https://static.tacdn.com/img2/brand_refresh/Tripadvisor_lockup_horizontal_registered.png" 
              alt="Tripadvisor"
              width={192}
              height={32}
              className="w-48 h-auto bg-white p-2 rounded-sm"
            />
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="border-t border-white/10 pt-8 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-white/50">
          <p>© {new Date().getFullYear()} {t('rights')}</p>
          <div className="flex gap-4">
            <Link href="#" className="hover:text-primary-gold transition-colors">{t('terms')}</Link>
            <Link href="#" className="hover:text-primary-gold transition-colors">{t('privacy')}</Link>
          </div>
        </div>
      </div>
    </motion.footer>
  );
}
