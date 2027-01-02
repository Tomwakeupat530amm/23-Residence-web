import type { Metadata, Viewport } from "next";
import { Montserrat, Playfair_Display } from "next/font/google";
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import { FloatingContact } from '@/components/ui/FloatingContact';
import { getSiteSettings } from '@/lib/settings';
import "./globals.css";

const montserrat = Montserrat({
  variable: "--font-sans",
  subsets: ["latin", "vietnamese"],
});

const playfair = Playfair_Display({
  variable: "--font-heading",
  subsets: ["latin", "vietnamese"],
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://23-residence-web-d8d2.vercel.app'),
  title: {
    default: '23 Residence — Căn hộ & Homestay Trung Tâm Hà Nội',
    template: '%s | 23 Residence',
  },
  description:
    'Hệ thống căn hộ dịch vụ & homestay riêng tư, hiện đại tại trung tâm Hà Nội. Đặt phòng linh hoạt theo giờ, qua đêm hoặc theo ngày.',
  openGraph: {
    title: '23 Residence — Căn hộ & Homestay Trung Tâm Hà Nội',
    description:
      'Không gian lưu trú riêng tư, tinh tế và đầy đủ tiện nghi tại trung tâm Hà Nội với hỗ trợ 24/7.',
    url: '/',
    siteName: '23 Residence',
    locale: 'vi_VN',
    alternateLocale: ['en_US'],
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: '23 Residence — Căn hộ & Homestay Trung Tâm Hà Nội',
    description:
      'Không gian lưu trú riêng tư, tinh tế và đầy đủ tiện nghi tại trung tâm Hà Nội.',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, messages, settings] = await Promise.all([
    getLocale(),
    getMessages(),
    getSiteSettings(),
  ]);

  return (
    <html
      lang={locale}
      className={`${montserrat.variable} ${playfair.variable} h-full antialiased overflow-x-clip`}
    >
      <body className="min-h-[100dvh] flex flex-col overflow-x-clip">
        <NextIntlClientProvider messages={messages} locale={locale}>
          {children}
          <FloatingContact
            zaloPhone={settings.zaloPhone}
            hotline={settings.hotline}
          />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
