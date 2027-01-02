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
  title: '23 Residence - Khách sạn hiện đại tại trung tâm',
  description: 'Trải nghiệm không gian nghỉ dưỡng tuyệt vời tại 23 Residence. Đặt phòng ngay để nhận ưu đãi tốt nhất.',
  openGraph: {
    title: '23 Residence - Nâng tầm trải nghiệm lưu trú',
    description: 'Hệ thống phòng nghỉ hiện đại, đầy đủ tiện nghi với dịch vụ 24/7.',
    url: 'https://23residence.com',
    siteName: '23 Residence',
    locale: 'vi_VN',
    type: 'website',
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
