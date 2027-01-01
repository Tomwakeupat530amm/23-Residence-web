'use server';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import {
  VIETNAM_OFFSET,
  buildActiveBookingOverlapWhere,
  calculateBookingPrice,
  formatVietnamDateTime,
  getPackageLabel,
  normalizeBookingType,
  resolveBookingWindow,
  type BookingWindow,
} from '@/lib/booking';
import {
  calculateOptimalComboQuote,
  computeLosDiscount,
  type ComboSegment,
} from '@/lib/combo-engine';
import { getSiteSettings } from '@/lib/settings';
import { ensureDayladauFresh } from '@/lib/dayladau';
import { escapeTelegramHtml, sendTelegramMessage } from '@/lib/notify';

const NAIVE_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const MAX_BOOKING_RANGE_MS = 60 * 24 * 60 * 60 * 1000; // 60 days
const PLACEHOLDER_EMAIL_DOMAIN = '@booking.local';

function isSerializationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === 'P2034' || code === '40001';
}

function parseIsoOrVnDateTime(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let date: Date;
  if (NAIVE_DATETIME_REGEX.test(trimmed)) {
    const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
    date = new Date(`${withSeconds}${VIETNAM_OFFSET}`);
  } else {
    date = new Date(trimmed);
  }

  return Number.isNaN(date.getTime()) ? null : date;
}

function splitFullName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const normalized = fullName.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return { firstName: '', lastName: '' };
  }
  const parts = normalized.split(' ');
  if (parts.length === 1) {
    return { lastName: '', firstName: parts[0] };
  }
  return {
    lastName: parts.slice(0, -1).join(' '),
    firstName: parts[parts.length - 1],
  };
}

function isPlaceholderEmail(email: string | null | undefined): boolean {
  return Boolean(
    email && email.trim().toLowerCase().endsWith(PLACEHOLDER_EMAIL_DOMAIN)
  );
}

function buildPlaceholderEmail(phone: string): string {
  const phoneDigits = phone.replace(/\D/g, '');
  return `guest+${phoneDigits || `${Date.now()}${Math.floor(Math.random() * 1000)}`}${PLACEHOLDER_EMAIL_DOMAIN}`;
}

export async function createBooking(formData: FormData) {
  const roomId = ((formData.get('roomId') as string) || '').trim();
  const location = ((formData.get('location') as string) || 'all').trim();
  const startAtRaw = ((formData.get('startAt') as string) || '').trim();
  const endAtRaw = ((formData.get('endAt') as string) || '').trim();
  const checkInStr = ((formData.get('checkIn') as string) || '').trim();
  const checkOutStr = ((formData.get('checkOut') as string) || '').trim();
  const bookingType = normalizeBookingType(
    (formData.get('bookingType') as string) || 'DAILY'
  );
  const checkInTime = ((formData.get('checkInTime') as string) || '').trim();
  const adultsStr = ((formData.get('adults') as string) || '2').trim();
  const childrenStr = ((formData.get('children') as string) || '0').trim();

  const customerFullNameRaw = (
    (formData.get('customerFullName') as string) || ''
  ).trim();
  const legacyFirstName = (
    (formData.get('customerFirstName') as string) || ''
  ).trim();
  const legacyLastName = (
    (formData.get('customerLastName') as string) || ''
  ).trim();

  let customerFirstName: string;
  let customerLastName: string;
  let hasValidName: boolean;

  if (customerFullNameRaw) {
    const split = splitFullName(customerFullNameRaw);
    customerFirstName = split.firstName;
    customerLastName = split.lastName;
    hasValidName = Boolean(customerFirstName);
  } else {
    customerFirstName = legacyFirstName;
    customerLastName = legacyLastName;
    hasValidName = Boolean(legacyFirstName && legacyLastName);
  }

  const customerPhone = (
    (formData.get('customerPhone') as string) || ''
  ).trim();
  const customerEmailRaw = ((formData.get('customerEmail') as string) || '')
    .trim()
    .toLowerCase();
  const hasRealEmail = Boolean(
    customerEmailRaw && !isPlaceholderEmail(customerEmailRaw)
  );
  const resolvedEmail = hasRealEmail
    ? customerEmailRaw
    : buildPlaceholderEmail(customerPhone);

  const customerCountry =
    ((formData.get('customerCountry') as string) || '').trim() || 'Vietnam';
  const specialReqRaw = ((formData.get('specialReq') as string) || '').trim();
  const specialReq = specialReqRaw || null;
  const marketingOptIn = formData.get('marketingOptIn') === 'on';

  const adultsNum = Math.max(1, parseInt(adultsStr, 10) || 2);
  const childrenNum = Math.max(0, parseInt(childrenStr, 10) || 0);
  const totalGuests = adultsNum + childrenNum;

  const isCustomRange = Boolean(startAtRaw && endAtRaw);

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
    if (startAtRaw) sp.set('startAt', startAtRaw);
    if (endAtRaw) sp.set('endAt', endAtRaw);
    return `/checkout?${sp.toString()}`;
  };

  if (
    !roomId ||
    (!isCustomRange && !checkInStr) ||
    !hasValidName ||
    !customerPhone
  ) {
    redirect(buildCheckoutRedirect('missing_fields'));
  }

  const now = new Date();

  let checkIn: Date;
  let checkOut: Date;
  let legacyWindow: BookingWindow | null = null;

  if (isCustomRange) {
    const parsedStart = parseIsoOrVnDateTime(startAtRaw);
    const parsedEnd = parseIsoOrVnDateTime(endAtRaw);

    if (
      !parsedStart ||
      !parsedEnd ||
      parsedStart.getTime() >= parsedEnd.getTime() ||
      parsedEnd.getTime() - parsedStart.getTime() > MAX_BOOKING_RANGE_MS
    ) {
      redirect(buildCheckoutRedirect('invalid_date'));
    }

    if (parsedStart.getTime() < now.getTime() - 5 * 60 * 1000) {
      redirect(buildCheckoutRedirect('past_time'));
    }

    checkIn = parsedStart;
    checkOut = parsedEnd;
  } else {
    let windowError: string | null = null;
    try {
      legacyWindow = resolveBookingWindow({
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

    if (windowError || !legacyWindow) {
      redirect(buildCheckoutRedirect(windowError || 'invalid_date'));
    }

    checkIn = legacyWindow.checkIn;
    checkOut = legacyWindow.checkOut;
  }

  const [room, settings] = await Promise.all([
    prisma.room.findUnique({
      where: { id: roomId },
      include: { property: true },
    }),
    getSiteSettings(),
  ]);

  if (!room) {
    throw new Error('Room not found');
  }

  if (
    room.status === 'MAINTENANCE' ||
    !room.allowOnlineBooking ||
    room.property.status !== 'ACTIVE'
  ) {
    redirect(buildCheckoutRedirect('maintenance'));
  }

  if (room.capacity < totalGuests) {
    redirect(buildCheckoutRedirect('capacity'));
  }

  let totalPrice: number;
  let discountAmount = 0;
  let resolvedBookingType: string;
  let comboBreakdown: ComboSegment[] | undefined;
  let packageLabelForTelegram: string;
  let displayCheckIn: string;
  let displayCheckOut: string;

  if (isCustomRange) {
    const [combos, overrides, specialDateRules] = await Promise.all([
      prisma.pricingCombo.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.roomPricingOverride.findMany({
        where: { roomId: room.id },
      }),
      prisma.specialDateRule.findMany({
        where: { isActive: true },
      }),
    ]);

    const quote = calculateOptimalComboQuote({
      room,
      startAt: checkIn,
      endAt: checkOut,
      combos,
      overrides,
      specialDateRules,
      settings,
      losDiscount3NightsPct: settings.losDiscount3NightsPct,
      losDiscount7NightsPct: settings.losDiscount7NightsPct,
    });

    totalPrice = quote.totalPrice;
    discountAmount = quote.losDiscount?.amount ?? 0;
    resolvedBookingType = quote.primaryComboCode;
    comboBreakdown = quote.segments;
    packageLabelForTelegram = quote.primaryLabel;
    displayCheckIn = formatVietnamDateTime(checkIn, 'vi');
    displayCheckOut = formatVietnamDateTime(checkOut, 'vi');
  } else {
    const resolvedWindow = legacyWindow as BookingWindow;
    const price = calculateBookingPrice(room, resolvedWindow);
    if (resolvedWindow.bookingType === 'DAILY' && resolvedWindow.nights >= 3) {
      const los = computeLosDiscount({
        nights: resolvedWindow.nights,
        subtotal: price.totalPrice,
        losDiscount3NightsPct: settings.losDiscount3NightsPct,
        losDiscount7NightsPct: settings.losDiscount7NightsPct,
      });
      discountAmount = los.amount;
      totalPrice = Math.max(0, price.totalPrice - los.amount);
    } else {
      totalPrice = price.totalPrice;
    }
    resolvedBookingType = resolvedWindow.bookingType;
    packageLabelForTelegram = getPackageLabel(resolvedWindow.bookingType, 'vi');
    displayCheckIn = resolvedWindow.displayCheckIn;
    displayCheckOut = resolvedWindow.displayCheckOut;
  }

  const bufferMinutes =
    room.cleaningBufferMinutes ??
    room.property.cleaningBufferMinutes ??
    settings.cleaningBufferMinutes ??
    60;
  const bufferMs = Math.max(0, bufferMinutes) * 60 * 1000;
  const holdMinutes = settings.holdMinutes > 0 ? settings.holdMinutes : 30;

  let newBookingId = '';
  let doubleBookingDetected = false;

  await ensureDayladauFresh();

  const MAX_RETRIES = 2;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const booking = await prisma.$transaction(
        async (tx) => {
          const txNow = new Date();
          const bufferedStart = new Date(checkIn.getTime() - bufferMs);
          const bufferedEnd = new Date(checkOut.getTime() + bufferMs);

          // 1. Double Booking Prevention (active bookings + unexpired PENDING holds + cleaning buffer)
          // Conflict if booking.checkIn < endAt + bufferMs && booking.checkOut + bufferMs > startAt
          const overlap = await tx.booking.findFirst({
            where: {
              roomId,
              ...buildActiveBookingOverlapWhere(
                bufferedStart,
                bufferedEnd,
                txNow
              ),
            },
            select: { id: true },
          });

          if (overlap) {
            throw new Error('DOUBLE_BOOKING');
          }

          // 2. Admin RoomBlock conflict check (including cleaning buffer)
          const blockOverlap = await tx.roomBlock.findFirst({
            where: {
              roomId,
              startAt: { lt: bufferedEnd },
              endAt: { gt: bufferedStart },
            },
            select: { id: true },
          });

          if (blockOverlap) {
            throw new Error('DOUBLE_BOOKING');
          }

          // 3. Look up existing guest by phone first, then by email (real or deterministic placeholder)
          // so repeat guests reuse their record cleanly without P2002 collisions.
          const existingByPhone = await tx.guest.findUnique({
            where: { phone: customerPhone },
          });
          const existingGuest =
            existingByPhone ??
            (await tx.guest.findUnique({
              where: { email: resolvedEmail },
            }));

          let guestId: string;
          if (existingGuest) {
            const updateData: Prisma.GuestUpdateInput = {
              firstName: customerFirstName,
              lastName: customerLastName,
              country: customerCountry,
              totalStays: { increment: 1 },
            };

            // Upgrade placeholder email to real email when provided (never overwrite a real email with a placeholder)
            if (
              hasRealEmail &&
              isPlaceholderEmail(existingGuest.email) &&
              existingGuest.email !== customerEmailRaw
            ) {
              const emailOwner = await tx.guest.findUnique({
                where: { email: customerEmailRaw },
                select: { id: true },
              });
              if (!emailOwner || emailOwner.id === existingGuest.id) {
                updateData.email = customerEmailRaw;
              }
            }

            await tx.guest.update({
              where: { id: existingGuest.id },
              data: updateData,
            });
            guestId = existingGuest.id;
          } else {
            const createdGuest = await tx.guest.create({
              data: {
                email: resolvedEmail,
                phone: customerPhone,
                firstName: customerFirstName,
                lastName: customerLastName,
                country: customerCountry,
                totalStays: 1,
              },
            });
            guestId = createdGuest.id;
          }

          // 4. Create Booking with authoritative DP quote and configured PENDING hold expiry
          return await tx.booking.create({
            data: {
              roomId,
              guestId,
              bookingType: resolvedBookingType,
              marketingOptIn,
              checkIn,
              checkOut,
              totalPrice,
              discountAmount,
              comboBreakdown: comboBreakdown
                ? (comboBreakdown as unknown as Prisma.InputJsonValue)
                : undefined,
              status: 'PENDING',
              expiresAt: new Date(txNow.getTime() + holdMinutes * 60 * 1000),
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
  const telegramLines = [
    '<b>🛎 Đơn đặt phòng mới — 23 Residence</b>',
    `<b>Mã đơn:</b> <code>${escapeTelegramHtml(newBookingId)}</code>`,
    `<b>Cơ sở:</b> ${escapeTelegramHtml(room.property.name)}`,
    `<b>Phòng:</b> ${escapeTelegramHtml(room.name)}`,
    `<b>Gói:</b> ${escapeTelegramHtml(packageLabelForTelegram)}`,
    `<b>Thời gian (VN):</b> ${escapeTelegramHtml(displayCheckIn)} → ${escapeTelegramHtml(displayCheckOut)}`,
    `<b>Tổng tiền:</b> ${escapeTelegramHtml(totalPrice.toLocaleString('vi-VN'))} ₫`,
    `<b>Khách:</b> ${escapeTelegramHtml(guestFullName)} — ${escapeTelegramHtml(customerPhone)}`,
  ];
  if (hasRealEmail) {
    telegramLines.push(`<b>Email:</b> ${escapeTelegramHtml(customerEmailRaw)}`);
  }

  void sendTelegramMessage(telegramLines.join('\n')).catch((err) => {
    console.error('Telegram notification error:', err);
  });

  redirect(`/thank-you?bookingId=${encodeURIComponent(newBookingId)}`);
}
