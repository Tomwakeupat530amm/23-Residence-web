import React from 'react';
import { prisma } from '@/lib/prisma';
import Image from 'next/image';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { BookingProgress } from '@/components/ui/BookingProgress';

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
};

export default async function SearchPage({ searchParams }: Props) {
  const locale = await getLocale();
  const isEn = locale === 'en';
  const t = await getTranslations('Search');
  const params = await searchParams;
  const locationId = params.location as string | undefined;
  const checkIn = params.checkIn as string | undefined;
  const checkOut = params.checkOut as string | undefined;
  const adults = params.adults as string | undefined;
  const children = params.children as string | undefined;

  const whereClause: any = {};
  if (locationId && locationId !== 'all') {
    whereClause.property = { slug: locationId };
  }
  
  const totalGuests = (parseInt(adults || '2') + parseInt(children || '0')) || 2;
  whereClause.capacity = { gte: totalGuests };

  const rooms = await prisma.room.findMany({
    where: whereClause,
    include: {
      property: true,
    },
    orderBy: {
      price: 'asc',
    },
  });

  return (
    <div className="min-h-screen bg-[#FDFBF7] pt-24 pb-16">
      <BookingProgress currentStep={1} />
      <div className="container mx-auto px-4 md:px-8">
        <h1 className="text-2xl md:text-4xl font-heading text-text-dark mb-4 uppercase tracking-wider">
          {t('title')}
        </h1>
        
        <div className="mb-10 text-sm text-gray-600 flex flex-wrap gap-4 items-center bg-white p-4 rounded shadow-sm border border-gray-100">
          <div>
            <span className="font-semibold text-primary-gold">{t('checkIn')}</span> {checkIn || t('today')}
          </div>
          <div>
            <span className="font-semibold text-primary-gold">{t('checkOut')}</span> {checkOut || t('tomorrow')}
          </div>
          <div>
            <span className="font-semibold text-primary-gold">{t('guests')}</span> {adults || '2'} {t('adults')}, {children || '0'} {t('children')}
          </div>
        </div>

        {rooms.length === 0 ? (
          <div className="text-center py-20 bg-white shadow-sm border border-gray-100">
            <h2 className="text-xl font-heading text-text-dark mb-2">{t('oops')}</h2>
            <p className="text-gray-500">{t('noRoomsDesc')}</p>
            <Link href="/" className="inline-block mt-6 px-6 py-3 bg-primary-gold text-white uppercase text-xs tracking-widest font-semibold hover:bg-[#b09349] transition-colors">
              {t('searchAgain')}
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {rooms.map((room) => (
              <div key={room.id} className="bg-white group overflow-hidden shadow-md hover:shadow-xl transition-all duration-300">
                <div className="relative h-64 overflow-hidden">
                  <Image 
                    src={room.images[0] || '/images/hero-1.jpg'} 
                    alt={room.name} 
                    fill 
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-700 ease-in-out" 
                  />
                  <div className="absolute top-4 right-4 bg-primary-gold text-white text-xs font-bold px-3 py-1 uppercase tracking-wider shadow-lg">
                    {room.property.name}
                  </div>
                </div>
                <div className="p-6">
                  <h3 className="text-xl font-heading text-text-dark mb-2">{isEn && room.nameEn ? room.nameEn : room.name}</h3>
                  <p className="text-sm text-gray-600 line-clamp-2 mb-4 leading-relaxed">{isEn && room.descriptionEn ? room.descriptionEn : room.description}</p>
                  
                  <div className="flex items-center gap-4 text-xs text-gray-500 mb-6 uppercase tracking-wider font-semibold">
                    <span>👤 {t('max')} {room.capacity} {t('guestsMax')}</span>
                  </div>
                  
                  <div className="flex items-end justify-between border-t border-gray-100 pt-4">
                    <div>
                      <span className="text-xs text-gray-500 block uppercase tracking-wider mb-1">{t('pricePerNight')}</span>
                      <span className="text-lg md:text-xl font-bold text-primary-gold">
                        {room.price.toLocaleString(isEn ? 'en-US' : 'vi-VN')} {isEn ? 'VND' : '₫'}
                      </span>
                    </div>
                    <Link 
                      href={`/checkout?roomId=${room.id}&checkIn=${checkIn}&checkOut=${checkOut}`}
                      className="px-6 py-2.5 bg-text-dark text-white text-xs font-semibold uppercase tracking-widest hover:bg-primary-gold transition-colors duration-300"
                    >
                      {t('bookNow')}
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
