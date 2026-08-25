'use server';

import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';

export async function createBooking(formData: FormData) {
  const roomId = formData.get('roomId') as string;
  const checkInStr = formData.get('checkIn') as string;
  const checkOutStr = formData.get('checkOut') as string;
  const customerFirstName = formData.get('customerFirstName') as string;
  const customerLastName = formData.get('customerLastName') as string;
  const customerPhone = formData.get('customerPhone') as string;
  const customerEmail = formData.get('customerEmail') as string;
  const customerCountry = formData.get('customerCountry') as string;
  const specialReq = formData.get('specialReq') as string | null;
  const marketingOptIn = formData.get('marketingOptIn') === 'on';
  const bookingType = formData.get('bookingType') as string || 'DAILY';
  const checkInTime = formData.get('checkInTime') as string;

  if (!roomId || !checkInStr || !checkOutStr || !customerFirstName || !customerLastName || !customerPhone || !customerEmail || !customerCountry) {
    throw new Error('Missing required fields');
  }

  const room = await prisma.room.findUnique({
    where: { id: roomId }
  });

  if (!room) {
    throw new Error('Room not found');
  }

  let finalCheckIn = new Date(checkInStr);
  let finalCheckOut = new Date(checkOutStr || checkInStr);
  let totalPrice = room.price;
  
  const isWeekend = finalCheckIn.getDay() === 0 || finalCheckIn.getDay() === 6;
  const priceMultiplier = isWeekend ? ((room as any).weekendMultiplier || 1.0) : 1.0;
  
  if (bookingType === '2_HOURS') {
      totalPrice = room.price2h || room.price * 0.4;
      const [hours, minutes] = (checkInTime || '14:00').split(':').map(Number);
      finalCheckIn.setHours(hours, minutes, 0, 0);
      finalCheckOut = new Date(finalCheckIn);
      finalCheckOut.setHours(finalCheckOut.getHours() + 3);
  } else if (bookingType === '4_HOURS') {
      totalPrice = room.price4h || room.price * 0.6;
      const [hours, minutes] = (checkInTime || '14:00').split(':').map(Number);
      finalCheckIn.setHours(hours, minutes, 0, 0);
      finalCheckOut = new Date(finalCheckIn);
      finalCheckOut.setHours(finalCheckOut.getHours() + 4);
  } else if (bookingType === 'DAYTIME') {
      totalPrice = room.priceDaytime || room.price * 0.7;
      finalCheckIn.setHours(11, 0, 0, 0);
      finalCheckOut = new Date(finalCheckIn);
      finalCheckOut.setHours(20, 0, 0, 0);
  } else if (bookingType === 'OVERNIGHT') {
      totalPrice = room.priceOvernight || room.price * 0.8;
      finalCheckIn.setHours(22, 0, 0, 0);
      finalCheckOut = new Date(finalCheckIn);
      finalCheckOut.setDate(finalCheckOut.getDate() + 1);
      finalCheckOut.setHours(10, 0, 0, 0);
  } else {
      finalCheckIn.setHours(14, 0, 0, 0);
      finalCheckOut = new Date(checkOutStr);
      finalCheckOut.setHours(11, 0, 0, 0);
      const nights = Math.max(1, Math.ceil((finalCheckOut.getTime() - finalCheckIn.getTime()) / (1000 * 3600 * 24)));
      if (nights <= 0) throw new Error('Invalid dates');
      totalPrice = room.price * nights;
  }
  
  totalPrice = Math.round(totalPrice * priceMultiplier);

  let newBookingId = '';

  try {
    const booking = await prisma.$transaction(async (tx) => {
      // 1. Double Booking Prevention
      const overlaps = await tx.booking.findFirst({
        where: {
          roomId: roomId,
          status: { notIn: ['CANCELLED', 'NO_SHOW'] },
          checkIn: { lt: finalCheckOut },
          checkOut: { gt: finalCheckIn }
        }
      });

      if (overlaps) {
        throw new Error('DOUBLE_BOOKING');
      }

      // 2. Upsert Guest
      const guest = await tx.guest.upsert({
        where: { email: customerEmail },
        update: {
          firstName: customerFirstName,
          lastName: customerLastName,
          phone: customerPhone,
          country: customerCountry
        },
        create: {
          email: customerEmail,
          firstName: customerFirstName,
          lastName: customerLastName,
          phone: customerPhone,
          country: customerCountry
        }
      });

      // 3. Create Booking
      return await tx.booking.create({
        data: {
          roomId,
          guestId: guest.id,
          bookingType,
          marketingOptIn,
          checkIn: finalCheckIn,
          checkOut: finalCheckOut,
          totalPrice,
          status: 'PENDING',
          specialReq,
          source: 'WEBSITE'
        }
      });
    });
    newBookingId = booking.id;
  } catch (error: any) {
    if (error.message === 'DOUBLE_BOOKING') {
      redirect(`/checkout?roomId=${roomId}&checkIn=${checkInStr}&checkOut=${checkOutStr}&error=overlap`);
    }
    throw error;
  }

  redirect(`/thank-you?bookingId=${newBookingId}`);
}
