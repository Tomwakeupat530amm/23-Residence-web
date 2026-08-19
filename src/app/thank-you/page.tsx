import React from 'react';
import { prisma } from '@/lib/prisma';
import Link from 'next/link';

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
};

export default async function ThankYouPage({ searchParams }: Props) {
  const params = await searchParams;
  const bookingId = params.bookingId as string | undefined;

  if (!bookingId) {
    return (
      <div className="min-h-screen pt-24 text-center">
        <h1 className="text-2xl font-heading text-text-dark">Không tìm thấy mã đơn hàng</h1>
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
        <h1 className="text-2xl font-heading text-text-dark">Không tìm thấy đơn hàng</h1>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FDFBF7] pt-32 pb-16 font-sans flex items-center justify-center">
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

          <h1 className="text-2xl md:text-3xl font-heading text-text-dark mb-2 uppercase tracking-widest">
            Đặt Phòng Thành Công
          </h1>
          <p className="text-gray-500 mb-8 text-sm">
            Cảm ơn bạn đã lựa chọn 23 Residence. Đơn đặt phòng của bạn đã được ghi nhận.
          </p>

          <div className="bg-gray-50 p-6 rounded text-left mb-8 space-y-4">
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">Mã Đơn Hàng</p>
              <p className="text-lg font-mono text-primary-gold">{booking.id}</p>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">Khách Hàng</p>
                <p className="font-semibold text-text-dark">{booking.guest.lastName} {booking.guest.firstName}</p>
                <p className="text-sm text-gray-600">{booking.guest.phone}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">Tổng Tiền</p>
                <p className="font-bold text-primary-gold text-lg">{booking.totalPrice.toLocaleString('vi-VN')} ₫</p>
                <p className="text-xs text-green-600 mt-1 uppercase tracking-wider font-semibold">Thanh toán tại chỗ</p>
              </div>
            </div>

            <div className="border-t border-gray-200 pt-4 mt-2">
              <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">Chi Tiết Phòng</p>
              <p className="font-semibold text-text-dark">{booking.room.name} - {booking.room.property.name}</p>
              <p className="text-sm text-gray-600">
                {booking.checkIn.toLocaleDateString('vi-VN')} ➔ {booking.checkOut.toLocaleDateString('vi-VN')}
              </p>
            </div>
          </div>

          <Link 
            href="/"
            className="inline-block px-8 py-4 bg-text-dark text-white uppercase text-xs tracking-widest font-semibold hover:bg-primary-gold transition-colors duration-300"
          >
            Trở về Trang Chủ
          </Link>
        </div>
      </div>
    </div>
  );
}
