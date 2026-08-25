import { prisma } from '@/lib/prisma';
import Image from 'next/image';
import { createBooking } from './actions';
import { BookingProgress } from '@/components/ui/BookingProgress';
import { getLocale, getTranslations } from 'next-intl/server';
import Link from 'next/link';
type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
};

export default async function CheckoutPage({ searchParams }: Props) {
  const locale = await getLocale();
  const isEn = locale === 'en';
  const t = await getTranslations('Checkout');
  const params = await searchParams;
  const roomId = params.roomId as string | undefined;
  const checkInStr = params.checkIn as string | undefined;
  const checkOutStr = params.checkOut as string | undefined;
  const bookingType = (params.bookingType as string) || 'DAILY';
  const checkInTime = params.checkInTime as string | undefined;
  const errorParam = params.error as string | undefined;

  if (!roomId || !checkInStr || !checkOutStr || checkInStr === 'undefined' || checkOutStr === 'undefined') {
    return (
      <div className="min-h-screen pt-24 text-center">
        <h1 className="text-2xl font-heading text-text-dark">Thiếu thông tin đặt phòng</h1>
        <Link href="/" className="inline-block mt-6 px-6 py-3 bg-primary-gold text-white uppercase text-xs tracking-widest font-semibold hover:bg-[#b09349] transition-colors">Về trang chủ</Link>
      </div>
    );
  }

  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { property: true }
  });

  if (!room) {
    return (
      <div className="min-h-screen pt-24 text-center">
        <h1 className="text-2xl font-heading text-text-dark">Không tìm thấy phòng</h1>
      </div>
    );
  }

  let displayCheckIn = checkInStr;
  let displayCheckOut = checkOutStr;
  let totalPrice = room.price;
  let isPackage = true;
  let nights = 1;
  let packageTypeName = bookingType;
  
  const checkInDateObj = new Date(checkInStr);
  const isWeekend = checkInDateObj.getDay() === 0 || checkInDateObj.getDay() === 6;
  const priceMultiplier = isWeekend ? (room.weekendMultiplier || 1.0) : 1.0;
  
  if (bookingType === '2_HOURS') {
      totalPrice = room.price2h || room.price * 0.4;
      displayCheckIn = `${checkInStr} ${checkInTime || '14:00'}`;
      displayCheckOut = 'Tự động tính';
      packageTypeName = isEn ? '2 Hours (+1 Free)' : '2 giờ (Tặng 1 giờ)';
  } else if (bookingType === '4_HOURS') {
      totalPrice = room.price4h || room.price * 0.6;
      displayCheckIn = `${checkInStr} ${checkInTime || '14:00'}`;
      displayCheckOut = 'Tự động tính';
      packageTypeName = isEn ? '4 Hours' : '4 giờ';
  } else if (bookingType === 'DAYTIME') {
      totalPrice = room.priceDaytime || room.price * 0.7;
      displayCheckIn = `${checkInStr} 11:00`;
      displayCheckOut = `${checkInStr} 20:00`;
      packageTypeName = isEn ? 'Daytime (11:00 - 20:00)' : 'Trong ngày (11:00 - 20:00)';
  } else if (bookingType === 'OVERNIGHT') {
      totalPrice = room.priceOvernight || room.price * 0.8;
      displayCheckIn = `${checkInStr} 22:00`;
      const outDate = new Date(checkInStr);
      outDate.setDate(outDate.getDate() + 1);
      displayCheckOut = `${outDate.toISOString().split('T')[0]} 10:00`;
      packageTypeName = isEn ? 'Overnight (22:00 - 10:00)' : 'Qua đêm (22:00 - 10:00)';
  } else {
      isPackage = false;
      const checkInDate = new Date(checkInStr);
      const checkOutDate = new Date(checkOutStr);
      nights = Math.max(1, Math.ceil((checkOutDate.getTime() - checkInDate.getTime()) / (1000 * 3600 * 24)));
      totalPrice = room.price * nights;
      packageTypeName = isEn ? 'Daily' : 'Ngày đêm';
  }

  // Áp dụng hệ số cuối tuần cho tất cả các gói
  totalPrice = Math.round(totalPrice * priceMultiplier);

  return (
    <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16 font-sans">
      <BookingProgress currentStep={2} />
      <div className="container mx-auto px-4 md:px-8">
        <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
          <h1 className="text-2xl md:text-3xl font-heading text-text-dark uppercase tracking-wider text-center lg:text-left">
            {t('title')}
          </h1>
          <Link href={`/search?checkIn=${checkInStr}&checkOut=${checkOutStr}`} className="px-6 py-2 border border-primary-gold text-primary-gold hover:bg-primary-gold hover:text-white transition-colors duration-300 text-sm uppercase tracking-widest font-semibold rounded">
            {t('goBack')}
          </Link>
        </div>
        
        <div className="flex flex-col lg:flex-row gap-8 lg:gap-12 items-start">
          
          {/* Form Checkout */}
          <div className="w-full lg:w-2/3">
            {errorParam === 'overlap' && (
              <div className="mb-6 p-4 bg-red-50 border-l-4 border-red-500 text-red-700 text-sm">
                <p className="font-bold">{t('bookingError')}</p>
                <p>{t('bookingErrorDesc')}</p>
              </div>
            )}
            
            <div className="bg-white p-6 md:p-8 shadow-sm border border-gray-100">
              <h2 className="text-lg font-heading text-text-dark mb-6 border-b border-gray-100 pb-4">
              {t('guestInfo')}
            </h2>
            
            <form action={createBooking} className="space-y-6">
              <input type="hidden" name="roomId" value={roomId} />
              <input type="hidden" name="checkIn" value={checkInStr} />
              <input type="hidden" name="checkOut" value={checkOutStr} />
              <input type="hidden" name="bookingType" value={bookingType} />
              <input type="hidden" name="checkInTime" value={checkInTime || ''} />
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">{t('firstName')}</label>
                  <input 
                    type="text" 
                    name="customerFirstName" 
                    required 
                    className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">{t('lastName')}</label>
                  <input 
                    type="text" 
                    name="customerLastName" 
                    required 
                    className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('email')}</label>
                <input 
                  type="email" 
                  name="customerEmail" 
                  required
                  className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('phone')}</label>
                <input 
                  type="tel" 
                  name="customerPhone" 
                  required 
                  className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('country')}</label>
                <select 
                  name="customerCountry"
                  required
                  className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors bg-white"
                  defaultValue=""
                >
                  <option value="" disabled>{t('countryPlaceholder')}</option>
                  <option value="Vietnam">{t('countryVN')}</option>
                  <option value="Japan">{t('countryJP')}</option>
                  <option value="South Korea">{t('countryKR')}</option>
                  <option value="China">{t('countryCN')}</option>
                  <option value="United States">{t('countryUS')}</option>
                  <option value="Other">{t('countryOther')}</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('specialReq')}</label>
                <textarea 
                  name="specialReq" 
                  rows={4}
                  className="w-full border border-gray-300 rounded focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
                  placeholder={t('specialReqPlaceholder')}
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <input 
                  type="checkbox" 
                  id="marketingOptIn"
                  name="marketingOptIn" 
                  className="w-5 h-5 border-gray-300 rounded text-primary-gold focus:ring-primary-gold"
                />
                <label htmlFor="marketingOptIn" className="text-sm text-gray-700">
                  {t('marketingOptIn')}
                </label>
              </div>

              <div className="pt-6">
                <button 
                  type="submit"
                  className="w-full px-8 py-4 bg-text-dark text-white uppercase text-sm tracking-widest font-semibold hover:bg-primary-gold transition-colors duration-300"
                >
                  {t('confirmBooking')}
                </button>
              </div>
            </form>
            </div>
          </div>

          {/* Booking Summary */}
          <div className="w-full lg:w-1/3 bg-white p-6 shadow-sm border border-gray-100">
            <h2 className="text-lg font-heading text-text-dark mb-6 border-b border-gray-100 pb-4">
              {t('orderSummary')}
            </h2>
            
            <div className="relative w-full h-40 mb-6">
              <Image 
                src={room.images[0] || '/images/hero-1.jpg'} 
                alt={room.name} 
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover"
              />
            </div>

            <div className="space-y-4 text-sm text-gray-600">
              <div>
                <span className="block text-xs uppercase tracking-wider font-semibold text-gray-400 mb-1">{t('property')}</span>
                <span className="font-semibold text-text-dark">{isEn && room.property.nameEn ? room.property.nameEn : room.property.name}</span>
              </div>
              
              <div>
                <span className="block text-xs uppercase tracking-wider font-semibold text-gray-400 mb-1">{t('room')}</span>
                <span className="font-semibold text-text-dark">{isEn && room.nameEn ? room.nameEn : room.name}</span>
              </div>
              
              <div className="flex justify-between">
                <span className="font-semibold">{t('package')}</span>
                <span className="text-primary-gold font-medium text-right max-w-[60%]">{packageTypeName}</span>
              </div>
              
              <div className="flex justify-between border-t border-gray-100 pt-4">
                <span className="font-semibold">{t('checkIn')}</span>
                <span>{displayCheckIn}</span>
              </div>
              
              {(!isPackage || bookingType === 'DAYTIME' || bookingType === 'OVERNIGHT') && (
                <div className="flex justify-between">
                  <span className="font-semibold">{t('checkOut')}</span>
                  <span>{displayCheckOut}</span>
                </div>
              )}
              
              {!isPackage && (
                <div className="flex justify-between">
                  <span className="font-semibold">{t('totalNights')}</span>
                  <span>{nights} {isEn ? 'night(s)' : 'đêm'}</span>
                </div>
              )}
              
              <div className="flex justify-between">
                <span className="font-semibold">{isPackage ? t('packagePrice') : t('pricePerNight')}</span>
                <span>
                  {isPackage 
                    ? totalPrice.toLocaleString(isEn ? 'en-US' : 'vi-VN') 
                    : room.price.toLocaleString(isEn ? 'en-US' : 'vi-VN')} {isEn ? 'VND' : '₫'}
                </span>
              </div>
              
              <div className="flex justify-between border-t border-gray-100 pt-4 text-base">
                <span className="font-bold text-text-dark">{t('totalAmount')}</span>
                <span className="font-bold text-primary-gold">{totalPrice.toLocaleString(isEn ? 'en-US' : 'vi-VN')} {isEn ? 'VND' : '₫'}</span>
              </div>
            </div>
          </div>
          
        </div>
      </div>
    </div>
  );
}
