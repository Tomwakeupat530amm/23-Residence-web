'use client';

import { usePathname } from 'next/navigation';
import { MessageCircle, Phone } from 'lucide-react';
import { buildZaloUrl, DEFAULT_HOTLINE } from '@/lib/booking';

export function FloatingContact() {
  const pathname = usePathname();
  if (pathname?.startsWith('/admin')) return null;

  const phone = process.env.NEXT_PUBLIC_ZALO_PHONE || DEFAULT_HOTLINE;
  const zaloUrl = buildZaloUrl(
    phone,
    'Chào 23 Residence, mình cần tư vấn đặt phòng!'
  );

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col gap-2.5">
      <a
        href={zaloUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat Zalo 23 Residence"
        className="w-12 h-12 rounded-full bg-[#0068FF] text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
        title="Chat Zalo nhanh"
      >
        <MessageCircle size={22} />
      </a>
      <a
        href={`tel:${phone}`}
        aria-label={`Gọi hotline ${phone}`}
        className="w-12 h-12 rounded-full bg-primary-gold text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
        title={`Hotline ${phone}`}
      >
        <Phone size={20} />
      </a>
    </div>
  );
}
