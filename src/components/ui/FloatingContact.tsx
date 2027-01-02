'use client';

import { usePathname } from 'next/navigation';
import { MessageCircle, Phone } from 'lucide-react';
import { buildZaloUrl, DEFAULT_HOTLINE } from '@/lib/booking';

export interface FloatingContactProps {
  zaloPhone?: string;
  hotline?: string;
}

const HIDDEN_PATH_PREFIXES = ['/admin', '/checkout', '/thank-you'] as const;

export function FloatingContact({
  zaloPhone,
  hotline,
}: FloatingContactProps = {}) {
  const pathname = usePathname();
  if (
    pathname &&
    HIDDEN_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    return null;
  }

  const fallbackPhone = process.env.NEXT_PUBLIC_ZALO_PHONE || DEFAULT_HOTLINE;
  const resolvedZalo = zaloPhone?.trim() || fallbackPhone;
  const resolvedHotline = hotline?.trim() || fallbackPhone;
  const zaloUrl = buildZaloUrl(
    resolvedZalo,
    'Chào 23 Residence, mình cần tư vấn đặt phòng!'
  );

  return (
    <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-[calc(0.75rem+env(safe-area-inset-right))] sm:bottom-[calc(1.25rem+env(safe-area-inset-bottom))] sm:right-[calc(1.25rem+env(safe-area-inset-right))] z-40 flex flex-col gap-2.5">
      <a
        href={zaloUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat Zalo 23 Residence"
        className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#0068FF] text-white shadow-lg hover:scale-105 active:scale-95 transition-transform flex items-center justify-center"
        title="Chat Zalo nhanh"
      >
        <MessageCircle className="w-5 h-5 sm:w-[22px] sm:h-[22px]" />
      </a>
      <a
        href={`tel:${resolvedHotline}`}
        aria-label={`Gọi hotline ${resolvedHotline}`}
        className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-primary-gold text-white shadow-lg hover:scale-105 active:scale-95 transition-transform flex items-center justify-center"
        title={`Hotline ${resolvedHotline}`}
      >
        <Phone className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
      </a>
    </div>
  );
}
