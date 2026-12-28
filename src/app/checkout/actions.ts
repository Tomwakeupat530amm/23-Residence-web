'use server';

import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import {
  buildActiveBookingOverlapWhere,
  calculateBookingPrice,
  getBookingHoldExpiry,
  getPackageLabel,
  normalizeBookingType,
  resolveBookingWindow,
  type BookingWindow,
} from '@/lib/booking';
import { escapeTelegramHtml, sendTelegramMessage } from '@/lib/notify';

function isSerializationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === 'P2034' || code === '40001';
}

export async function createBooking(formData: FormData) {
  const roomId = ((formData.get('roomId') as string) || '').trim();
  const location = ((formData.get('location') as string) || 'all').trim();
  const checkInStr = ((formData.get('checkIn') as string) || '').trim();
  const checkOutStr = ((formData.get('checkOut') as string) || '').trim();
  const bookingType = normalizeBookingType(
    (formData.get('bookingType') as string) || 'DAILY'
  );
  const checkInTime = ((formData.get('checkInTime') as string) || '').trim();
  const adultsStr = ((formData.get('adults') as string) || '2').trim();
  const childrenStr = ((formData.get('children') as string) || '0').trim();

  const customerFirstName = (
    (formData.get('customerFirstName') as string) || ''
  ).trim();
  const customerLastName = (
    (formData.get('customerLastName') as string) || ''
  ).trim();
  const customerPhone = (
    (formData.get('customerPhone') as string) || ''
  ).trim();
  const customerEmail = ((formData.get('customerEmail') as string) || '')
    .trim()
    .toLowerCase();
  const customerCountry = (
    (formData.get('customerCountry') as string) || ''
  ).trim();
  const specialReqRaw = ((formData.get('specialReq') as string) || '').trim();
  const specialReq = specialReqRaw || null;
  const marketingOptIn = formData.get('marketingOptIn') === 'on';

  const adultsNum = Math.max(1, parseInt(adultsStr, 10) || 2);
  const childrenNum = Math.max(0, parseInt(childrenStr, 10) || 0);
  const totalGuests = adultsNum + childrenNum;

  const buildCheckoutRedirect = (errorCode: string) => {
    const sp = new URLSearchParams({
      roomId,
      location,
      bookingType,
      checkInTime,
      checkIn: checkInStr,
      checkOut: checkOutStr,
      adults: String(adultsNum),
      children: String(childrenNum),
      error: errorCode,
    });
    return `/checkout?${sp.toString()}`;
  };

  if (
    !roomId ||
    !checkInStr ||
    !customerFirstName ||
    !customerLastName ||
    !customerPhone ||
    !customerEmail ||
    !customerCountry
  ) {
    redirect(buildCheckoutRedirect('missing_fields'));
  }

  const now = new Date();
  let bookingWindow: BookingWindow | null = null;
  let windowError: string | null = null;

  try {
    bookingWindow = resolveBookingWindow({
      checkIn: checkInStr,
      checkOut: checkOutStr || undefined,
      bookingType,
      checkInTime: checkInTime || undefined,
      now,
      allowPast: false,
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INVALID_DATE';
    if (code === 'PAST_DATE') {
      windowError = 'past_date';
    } else if (code === 'PAST_TIME') {
      windowError = 'past_time';
    } else {
      windowError = 'invalid_date';
    }
  }

  if (windowError || !bookingWindow) {
    redirect(buildCheckoutRedirect(windowError || 'invalid_date'));
  }

  const resolvedWindow: BookingWindow = bookingWindow;

  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { property: true },
  });

  if (!room) {
    throw new Error('Room not found');
  }

  if (room.status === 'MAINTENANCE') {
    redirect(buildCheckoutRedirect('maintenance'));
  }

  if (room.capacity < totalGuests) {
    redirect(buildCheckoutRedirect('capacity'));
  }

  const price = calculateBookingPrice(room, resolvedWindow);

  let newBookingId = '';
  let doubleBookingDetected = false;

  const MAX_RETRIES = 2;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const booking = await prisma.$transaction(
        async (tx) => {
          const txNow = new Date();

          // 1. Double Booking Prevention (active bookings + unexpired PENDING holds)
          const overlap = await tx.booking.findFirst({
            where: {
              roomId,
              ...buildActiveBookingOverlapWhere(
                resolvedWindow.checkIn,
                resolvedWindow.checkOut,
                txNow
              ),
            },
            select: { id: true },
          });

          if (overlap) {
            throw new Error('DOUBLE_BOOKING');
          }

          // 2. Match existing guest by email OR phone to avoid unique collisions
          const existingGuest = await tx.guest.findFirst({
            where: {
              OR: [{ email: customerEmail }, { phone: customerPhone }],
            },
          });

          let guestId: string;
          if (existingGuest) {
            await tx.guest.update({
              where: { id: existingGuest.id },
              data: {
                firstName: customerFirstName,
                lastName: customerLastName,
                country: customerCountry,
                totalStays: { increment: 1 },
              },
            });
            guestId = existingGuest.id;
          } else {
            const createdGuest = await tx.guest.create({
              data: {
                email: customerEmail,
                phone: customerPhone,
                firstName: customerFirstName,
                lastName: customerLastName,
                country: customerCountry,
                totalStays: 1,
              },
            });
            guestId = createdGuest.id;
          }

          // 3. Create Booking with PENDING hold expiry
          return await tx.booking.create({
            data: {
              roomId,
              guestId,
              bookingType: resolvedWindow.bookingType,
              marketingOptIn,
              checkIn: resolvedWindow.checkIn,
              checkOut: resolvedWindow.checkOut,
              totalPrice: price.totalPrice,
              status: 'PENDING',
              expiresAt: getBookingHoldExpiry(txNow),
              specialReq,
              source: 'WEBSITE',
            },
          });
        },
        { isolationLevel: 'Serializable' }
      );

      newBookingId = booking.id;
      break;
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'DOUBLE_BOOKING') {
        doubleBookingDetected = true;
        break;
      }
      if (isSerializationError(error) && attempt < MAX_RETRIES) {
        continue;
      }
      throw error;
    }
  }

  if (doubleBookingDetected) {
    redirect(buildCheckoutRedirect('overlap'));
  }

  // Fire-and-forget Telegram notification (must not block redirect or fail booking)
  const guestFullName = `${customerLastName} ${customerFirstName}`.trim();
  const telegramMessage = [
    '<b>🛎 Đơn đặt phòng mới — 23 Residence</b>',
    `<b>Mã đơn:</b> <code>${escapeTelegramHtml(newBookingId)}</code>`,
    `<b>Cơ sở:</b> ${escapeTelegramHtml(room.property.name)}`,
    `<b>Phòng:</b> ${escapeTelegramHtml(room.name)}`,
    `<b>Gói:</b> ${escapeTelegramHtml(getPackageLabel(resolvedWindow.bookingType, 'vi'))}`,
    `<b>Thời gian (VN):</b> ${escapeTelegramHtml(resolvedWindow.displayCheckIn)} → ${escapeTelegramHtml(resolvedWindow.displayCheckOut)}`,
    `<b>Tổng tiền:</b> ${escapeTelegramHtml(price.totalPrice.toLocaleString('vi-VN'))} ₫`,
    `<b>Khách:</b> ${escapeTelegramHtml(guestFullName)} — ${escapeTelegramHtml(customerPhone)}`,
  ].join('\n');

  void sendTelegramMessage(telegramMessage).catch((err) => {
    console.error('Telegram notification error:', err);
  });

  redirect(`/thank-you?bookingId=${encodeURIComponent(newBookingId)}`);
}
