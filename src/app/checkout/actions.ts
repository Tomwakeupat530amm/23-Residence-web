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

  if (!roomId || !checkInStr || !checkOutStr || !customerFirstName || !customerLastName || !customerPhone || !customerEmail || !customerCountry) {
    throw new Error('Missing required fields');
  }

  // Calculate total price based on dates
  const checkIn = new Date(checkInStr);
  const checkOut = new Date(checkOutStr);
  const nights = Math.max(1, Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 3600 * 24)));
  
  if (nights <= 0) {
    throw new Error('Invalid dates');
  }

  const room = await prisma.room.findUnique({
    where: { id: roomId }
  });

  if (!room) {
    throw new Error('Room not found');
  }

  const totalPrice = room.price * nights;

  let newBookingId = '';

  try {
    const booking = await prisma.$transaction(async (tx) => {
      // 1. Double Booking Prevention
      const overlaps = await tx.booking.findFirst({
        where: {
          roomId: roomId,
          status: { notIn: ['CANCELLED', 'NO_SHOW'] },
          checkIn: { lt: checkOut },
          checkOut: { gt: checkIn }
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
          marketingOptIn,
          checkIn,
          checkOut,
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
