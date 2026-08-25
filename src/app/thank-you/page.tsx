import { prisma } from '@/lib/prisma';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { BookingProgress } from '@/components/ui/BookingProgress';

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
};

export default async function ThankYouPage({ searchParams }: Props) {
  const locale = await getLocale();
  const isEn = locale === 'en';
  const t = await getTranslations('ThankYou');
  const params = await searchParams;
  const bookingId = params.bookingId as string | undefined;

  if (!bookingId) {
    return (
      <div className="min-h-screen pt-24 text-center">
        <h1 className="text-2xl font-heading text-text-dark">{isEn ? 'Booking ID not found' : 'Không tìm thấy mã đơn hàng'}</h1>
      </div>
    );
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      room: {
        include: { property: true }
      },
      guest: true
    }
  });

  if (!booking) {
    return (
      <div className="min-h-screen pt-24 text-center">
        <h1 className="text-2xl font-heading text-text-dark">{t('notFound')}</h1>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16 font-sans">
      <BookingProgress currentStep={3} />
      <div className="container mx-auto px-4 max-w-2xl text-center">
        <div className="bg-white p-8 md:p-12 shadow-lg border-t-4 border-primary-gold relative overflow-hidden">
          {/* Decorative Elements */}
          <div className="absolute top-0 left-0 w-16 h-16 border-t border-l border-primary-gold opacity-20 m-2"></div>
          <div className="absolute top-0 right-0 w-16 h-16 border-t border-r border-primary-gold opacity-20 m-2"></div>
          
          <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-6 text-green-600">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>

          <div className="flex flex-col md:flex-row justify-between items-center mb-2 gap-4">
            <h1 className="text-2xl md:text-3xl font-heading text-text-dark uppercase tracking-widest text-center md:text-left">
              {t('successTitle')}
            </h1>
            <Link href="/" className="px-6 py-2 border border-primary-gold text-primary-gold hover:bg-primary-gold hover:text-white transition-colors duration-300 text-sm uppercase tracking-widest font-semibold rounded">
              {t('backToHome')}
            </Link>
          </div>
          <p className="text-gray-500 mb-8 text-sm">
            {t('successDesc')}
          </p>

          <div className="bg-gray-50 p-6 rounded text-left mb-8 space-y-4">
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">{t('bookingId')}</p>
              <p className="text-lg font-mono text-primary-gold">{booking.id}</p>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">{t('guest')}</p>
                <p className="font-semibold text-text-dark">{booking.guest.lastName} {booking.guest.firstName}</p>
                <p className="text-sm text-gray-600">{booking.guest.phone}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">{t('totalPrice')}</p>
                <p className="font-bold text-primary-gold text-lg">{booking.totalPrice.toLocaleString(isEn ? 'en-US' : 'vi-VN')} {isEn ? 'VND' : '₫'}</p>
                <p className="text-xs text-green-600 mt-1 uppercase tracking-wider font-semibold">{t('payAtProperty')}</p>
              </div>
            </div>

            <div className="border-t border-gray-200 pt-4 mt-2">
              <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">{t('roomDetails')}</p>
              <p className="font-semibold text-text-dark">{isEn && booking.room.nameEn ? booking.room.nameEn : booking.room.name} - {isEn && booking.room.property.nameEn ? booking.room.property.nameEn : booking.room.property.name}</p>
              <p className="text-sm text-gray-600">
                {booking.checkIn.toLocaleDateString(isEn ? 'en-US' : 'vi-VN')} ➔ {booking.checkOut.toLocaleDateString(isEn ? 'en-US' : 'vi-VN')}
              </p>
            </div>
          </div>

          {/* Payment Information Block */}
          <div className="bg-[#fcf8ec] p-6 rounded text-left mb-8 border border-[#e6d093]">
            <h3 className="font-heading text-lg text-primary-gold mb-4 uppercase tracking-wider">
              {t('paymentInstructions')}
            </h3>
            <p className="text-sm text-gray-700 mb-4">
              {t('paymentDesc')}
            </p>
            
            <div className="space-y-2 text-sm text-gray-800 font-medium">
              <div className="flex justify-between border-b border-[#e6d093]/50 pb-2">
                <span className="text-gray-500 uppercase text-xs tracking-wider">{t('bank')}:</span>
                <span>Vietcombank (VCB)</span>
              </div>
              <div className="flex justify-between border-b border-[#e6d093]/50 pb-2">
                <span className="text-gray-500 uppercase text-xs tracking-wider">{t('accountName')}:</span>
                <span>23 RESIDENCE</span>
              </div>
              <div className="flex justify-between border-b border-[#e6d093]/50 pb-2">
                <span className="text-gray-500 uppercase text-xs tracking-wider">{t('accountNo')}:</span>
                <span className="font-bold text-primary-gold tracking-widest">1023 456 789</span>
              </div>
              <div className="flex justify-between border-b border-[#e6d093]/50 pb-2">
                <span className="text-gray-500 uppercase text-xs tracking-wider">{t('transferMessage')}:</span>
                <span>{booking.id}</span>
              </div>
              <div className="flex justify-between pt-2">
                <span className="text-gray-500 uppercase text-xs tracking-wider">{t('amount')}:</span>
                <span className="font-bold text-red-600 text-base">{booking.totalPrice.toLocaleString(isEn ? 'en-US' : 'vi-VN')} {isEn ? 'VND' : '₫'}</span>
              </div>
            </div>
          </div>

          <Link 
            href="/"
            className="inline-block px-8 py-4 bg-text-dark text-white uppercase text-xs tracking-widest font-semibold hover:bg-primary-gold transition-colors duration-300"
          >
            {t('backToHome')}
          </Link>
        </div>
      </div>
    </div>
  );
}
