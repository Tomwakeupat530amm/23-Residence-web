"use client";

import React from 'react';
import Link from 'next/link';
import { MapPin, Phone, Mail, Clock, MessageCircle } from 'lucide-react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { buildZaloUrl, DEFAULT_HOTLINE } from '@/lib/booking';
import type { SiteSettingsDTO } from '@/lib/settings';

const DEFAULT_EMAIL = '23residence.business@gmail.com';
const DEFAULT_ADDRESS = 'Số 92, Đào Tấn, Ba Đình, Hà Nội';

export interface FooterProps {
  settings?: Partial<SiteSettingsDTO>;
}

function normalizeExternalUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;
  if (trimmed.includes('.')) return `https://${trimmed}`;
  return null;
}

export function Footer({ settings }: FooterProps = {}) {
  const t = useTranslations('Footer');

  const hotline = settings?.hotline?.trim() || DEFAULT_HOTLINE;
  const zaloPhone = settings?.zaloPhone?.trim() || hotline;
  const email = settings?.email?.trim() || DEFAULT_EMAIL;
  const address = settings?.address?.trim() || DEFAULT_ADDRESS;
  const facebookUrl = normalizeExternalUrl(settings?.facebookUrl);
  const tiktokUrl = normalizeExternalUrl(settings?.tiktokUrl);
  const instagramUrl = normalizeExternalUrl(settings?.instagramUrl);

  return (
    <motion.footer 
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6 }}
      className="bg-bg-dark text-[#cccccc] pt-16 md:pt-20 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-8 border-t border-white/10 font-sans overflow-x-clip"
    >
      <div className="container mx-auto px-4 sm:px-6 md:px-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 md:gap-12 mb-12 md:mb-16">
          
          {/* Column 1: Logo & Intro */}
          <div className="flex flex-col gap-6">
            <Image 
              src="/logo.png" 
              alt="23 Residence Logo" 
              width={200}
              height={96}
              className="h-20 sm:h-24 w-auto object-contain self-start"
            />
            <p className="text-sm leading-relaxed">
              {t('desc')}
            </p>
            <div className="flex flex-wrap gap-3 mt-2">
              <a
                href={buildZaloUrl(zaloPhone)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Zalo 23 Residence"
                title="Zalo"
                className="w-11 h-11 md:w-10 md:h-10 rounded-full border border-white/20 flex items-center justify-center text-[#cccccc] hover:bg-primary-gold hover:border-primary-gold hover:text-white active:scale-95 transition-all duration-300"
              >
                <MessageCircle size={18} />
              </a>
              <a
                href={`tel:${hotline}`}
                aria-label={`Hotline ${hotline}`}
                title={hotline}
                className="w-11 h-11 md:w-10 md:h-10 rounded-full border border-white/20 flex items-center justify-center text-[#cccccc] hover:bg-primary-gold hover:border-primary-gold hover:text-white active:scale-95 transition-all duration-300"
              >
                <Phone size={18} />
              </a>
              <a
                href={`mailto:${email}`}
                aria-label="Email 23 Residence"
                title={email}
                className="w-11 h-11 md:w-10 md:h-10 rounded-full border border-white/20 flex items-center justify-center text-[#cccccc] hover:bg-primary-gold hover:border-primary-gold hover:text-white active:scale-95 transition-all duration-300"
              >
                <Mail size={18} />
              </a>
              {facebookUrl && (
                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook 23 Residence"
                  title="Facebook"
                  className="w-11 h-11 md:w-10 md:h-10 rounded-full border border-white/20 flex items-center justify-center text-[#cccccc] hover:bg-primary-gold hover:border-primary-gold hover:text-white active:scale-95 transition-all duration-300"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                    className="w-[18px] h-[18px]"
                  >
                    <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.4H8v3h2.6V21h2.9Z" />
                  </svg>
                </a>
              )}
              {tiktokUrl && (
                <a
                  href={tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="TikTok 23 Residence"
                  title="TikTok"
                  className="w-11 h-11 md:w-10 md:h-10 rounded-full border border-white/20 flex items-center justify-center text-[#cccccc] hover:bg-primary-gold hover:border-primary-gold hover:text-white active:scale-95 transition-all duration-300"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                    className="w-[18px] h-[18px]"
                  >
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z" />
                  </svg>
                </a>
              )}
              {instagramUrl && (
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram 23 Residence"
                  title="Instagram"
                  className="w-11 h-11 md:w-10 md:h-10 rounded-full border border-white/20 flex items-center justify-center text-[#cccccc] hover:bg-primary-gold hover:border-primary-gold hover:text-white active:scale-95 transition-all duration-300"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="w-[18px] h-[18px]"
                  >
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                </a>
              )}
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="flex flex-col gap-5 md:gap-6">
            <h3 className="text-white font-heading text-xl tracking-wider font-semibold mb-2 relative after:content-[''] after:absolute after:-bottom-2 after:left-0 after:w-12 after:h-[2px] after:bg-primary-gold">
              {t('quickLinks')}
            </h3>
            <ul className="flex flex-col gap-0.5 md:gap-3">
              <li><Link href="#about" className="inline-flex items-center min-h-[44px] md:min-h-0 hover:text-primary-gold transition-colors text-sm">{t('links.about')}</Link></li>
              <li><Link href="#rooms" className="inline-flex items-center min-h-[44px] md:min-h-0 hover:text-primary-gold transition-colors text-sm">{t('links.rooms')}</Link></li>
              <li><Link href="#gallery" className="inline-flex items-center min-h-[44px] md:min-h-0 hover:text-primary-gold transition-colors text-sm">{t('links.gallery')}</Link></li>
              <li><Link href="#contact" className="inline-flex items-center min-h-[44px] md:min-h-0 hover:text-primary-gold transition-colors text-sm">{t('links.contact')}</Link></li>
            </ul>
          </div>

          {/* Column 3: Contact Info */}
          <div className="flex flex-col gap-5 md:gap-6">
            <h3 className="text-white font-heading text-xl tracking-wider font-semibold mb-2 relative after:content-[''] after:absolute after:-bottom-2 after:left-0 after:w-12 after:h-[2px] after:bg-primary-gold">
              {t('contactInfo')}
            </h3>
            <ul className="flex flex-col gap-3 md:gap-4">
              <li className="flex items-start gap-3 text-sm">
                <MapPin className="text-primary-gold shrink-0 mt-1" size={18} />
                <span className="min-w-0 break-words">{address}</span>
              </li>
              <li className="flex items-center gap-3 text-sm">
                <Phone className="text-primary-gold shrink-0" size={18} />
                <a href={`tel:${hotline}`} className="inline-flex items-center min-h-[44px] md:min-h-0 hover:text-primary-gold transition-colors">{hotline}</a>
              </li>
              <li className="flex items-center gap-3 text-sm min-w-0">
                <Mail className="text-primary-gold shrink-0" size={18} />
                <a href={`mailto:${email}`} className="inline-flex items-center min-h-[44px] md:min-h-0 min-w-0 break-all hover:text-primary-gold transition-colors">{email}</a>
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
        <div className="border-t border-white/10 pt-8 flex flex-col md:flex-row justify-center md:justify-between items-center gap-3 md:gap-4 text-xs text-white/60 text-center md:text-left">
          <p>© {new Date().getFullYear()} {t('rights')}</p>
        </div>
      </div>
    </motion.footer>
  );
}
