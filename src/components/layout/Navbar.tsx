"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';

export function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  
  const locale = useLocale();
  const t = useTranslations('Navbar');
  const router = useRouter();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { name: t('about'), href: '#about' },
    { name: t('rooms'), href: '#rooms' },
    { name: t('gallery'), href: '#gallery' },
    { name: t('contact'), href: '#contact' },
  ];

  const changeLocale = (nextLocale: string) => {
    document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    router.refresh();
  };

  return (
    <header 
      className={cn(
        "fixed top-0 left-0 w-full z-50 transition-all duration-300 border-b border-transparent",
        isScrolled ? "bg-bg-dark/95 backdrop-blur-md shadow-lg py-3 border-white/10" : "bg-transparent py-5"
      )}
    >
      <div className="container mx-auto px-6 md:px-12 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 group">
          <Image 
            src="/logo.png" 
            alt="23 Residence Logo" 
            width={180}
            height={64}
            priority
            className={cn(
              "transition-all duration-300 object-contain",
              isScrolled ? "h-12 w-auto" : "h-16 w-auto"
            )}
          />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-7">
          {navLinks.map((link) => (
            <Link 
              key={link.name} 
              href={link.href}
              className="text-sm tracking-widest text-text-light font-sans font-medium hover:text-primary-gold transition-colors duration-200 relative after:content-[''] after:absolute after:-bottom-1 after:left-0 after:w-0 after:h-[1px] after:bg-primary-gold hover:after:w-full after:transition-all after:duration-300"
            >
              {link.name}
            </Link>
          ))}
          
          <a 
            href="#rooms" 
            className="px-6 py-2.5 bg-gradient-to-r from-[#9a7a2e] via-[#c9a84c] to-[#9a7a2e] text-white text-sm font-semibold tracking-wider hover:opacity-90 transition-opacity rounded-sm shadow-[0_0_15px_rgba(197,168,92,0.3)] hover:shadow-[0_0_20px_rgba(197,168,92,0.5)]"
          >
            {t('bookNow')}
          </a>

          {/* Language Switcher */}
          <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider pl-2 border-l border-white/20 select-none">
            <button 
              type="button"
              onClick={() => changeLocale('vi')}
              className={cn(
                "transition-colors duration-200 cursor-pointer",
                locale === 'vi' ? "text-primary-gold font-bold" : "text-white/60 hover:text-white"
              )}
            >
              VI
            </button>
            <span className="text-white/30 text-[11px]">|</span>
            <button 
              type="button"
              onClick={() => changeLocale('en')}
              className={cn(
                "transition-colors duration-200 cursor-pointer",
                locale === 'en' ? "text-primary-gold font-bold" : "text-white/60 hover:text-white"
              )}
            >
              EN
            </button>
          </div>
        </nav>

        {/* Mobile Right Bar */}
        <div className="md:hidden flex items-center gap-4">
          {/* Mobile Language Switcher */}
          <div className="flex items-center gap-1 text-xs font-semibold tracking-wider select-none">
            <button 
              type="button"
              onClick={() => changeLocale('vi')}
              className={cn(
                "transition-colors",
                locale === 'vi' ? "text-primary-gold font-bold" : "text-white/60"
              )}
            >
              VI
            </button>
            <span className="text-white/30 text-[10px]">|</span>
            <button 
              type="button"
              onClick={() => changeLocale('en')}
              className={cn(
                "transition-colors",
                locale === 'en' ? "text-primary-gold font-bold" : "text-white/60"
              )}
            >
              EN
            </button>
          </div>

          {/* Mobile Toggle */}
          <button 
            className="text-primary-gold p-2 cursor-pointer"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
          </button>
        </div>
      </div>

      {/* Mobile Nav */}
      <div className={cn(
        "fixed inset-0 bg-bg-dark/98 backdrop-blur-xl z-40 flex flex-col items-center justify-center gap-8 transition-transform duration-300 md:hidden",
        mobileMenuOpen ? "translate-x-0" : "translate-x-full"
      )}>
        <button 
          className="absolute top-6 right-6 text-primary-gold p-2"
          onClick={() => setMobileMenuOpen(false)}
        >
          <X size={32} />
        </button>
        {navLinks.map((link) => (
          <Link 
            key={link.name} 
            href={link.href}
            onClick={() => setMobileMenuOpen(false)}
            className="text-2xl tracking-widest text-text-light font-heading hover:text-primary-gold transition-colors duration-200"
          >
            {link.name}
          </Link>
        ))}
        <a 
          href="#rooms"
          onClick={() => setMobileMenuOpen(false)}
          className="mt-4 px-8 py-3 bg-gradient-to-r from-[#9a7a2e] via-[#c9a84c] to-[#9a7a2e] text-white text-lg font-semibold tracking-wider rounded-sm"
        >
          {t('bookNowMobile')}
        </a>
      </div>
    </header>
  );
}
