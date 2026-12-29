'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';
import { requireAdmin, signToken } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase';
import { STORAGE_BUCKET, extractStorageObjectPath } from '@/lib/storage';
import {
  VIETNAM_OFFSET,
  buildActiveBookingOverlapWhere,
  calculateBookingPrice,
  getVietnamDateParts,
  isVietnamWeekend,
  normalizeBookingType,
  parseVietnamDateTime,
  resolveBookingWindow,
  type BookingWindow,
} from '@/lib/booking';

const LEGACY_ROOMS_BUCKET = 'rooms';

const ALLOWED_BOOKING_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'CHECKED_IN',
  'CHECKED_OUT',
  'CANCELLED',
  'NO_SHOW',
] as const;

const ALLOWED_PAYMENT_STATUSES = ['UNPAID', 'PARTIAL', 'PAID'] as const;

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const NAIVE_DATETIME_LOCAL_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

function parseRequiredNumber(raw: FormDataEntryValue | null): number {
  if (typeof raw !== 'string') return NaN;
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return NaN;
  return parseFloat(cleaned);
}

function parseOptionalPrice(raw: FormDataEntryValue | null): number | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const parsed = parseFloat(cleaned);
  if (Number.isNaN(parsed) || parsed < 0) {
    throw new Error('Giá phòng không hợp lệ');
  }
  return parsed;
}

function parseWeekendMultiplier(raw: FormDataEntryValue | null): number {
  if (typeof raw !== 'string') return 1.0;
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return 1.0;
  const parsed = parseFloat(cleaned);
  if (Number.isNaN(parsed)) {
    throw new Error('Hệ số giá cuối tuần không hợp lệ');
  }
  return Math.max(1.0, parsed);
}

function parseFlexibleDateTime(
  raw: string,
  defaultTimeIfDateOnly: string
): Date {
  const trimmed = raw.trim();
  if (DATE_ONLY_REGEX.test(trimmed)) {
    return parseVietnamDateTime(trimmed, defaultTimeIfDateOnly);
  }
  if (NAIVE_DATETIME_LOCAL_REGEX.test(trimmed)) {
    const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
    return new Date(`${withSeconds}${VIETNAM_OFFSET}`);
  }
  return new Date(trimmed);
}

async function removeStorageImage(imageUrl: string, fallbackBucket: string) {
  const primaryPath = extractStorageObjectPath(imageUrl, STORAGE_BUCKET);
  if (primaryPath) {
    const { error } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .remove([primaryPath]);

    if (error) {
      console.error(
        `Lỗi khi xóa ảnh trên cloud (${STORAGE_BUCKET}): ${error.message}`
      );
    }
    return;
  }

  if (fallbackBucket !== STORAGE_BUCKET) {
    const legacyPath = extractStorageObjectPath(imageUrl, fallbackBucket);
    if (legacyPath) {
      const { error } = await supabaseAdmin.storage
        .from(fallbackBucket)
        .remove([legacyPath]);

      if (error) {
        console.error(
          `Lỗi khi xóa ảnh trên cloud (${fallbackBucket}): ${error.message}`
        );
      }
    }
  }
}

function revalidateBookingRelatedPaths() {
  revalidatePath('/admin', 'layout');
  revalidatePath('/admin');
  revalidatePath('/admin/housekeeping');
  revalidatePath('/admin/rooms');
  revalidatePath('/admin/bookings');
  revalidatePath('/admin/calendar');
  revalidatePath('/search');
  revalidatePath('/');
}

export async function login(
  prevState: { error?: string } | null,
  formData: FormData
) {
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;

  if (!email || !password) {
    return { error: 'Vui lòng nhập email và mật khẩu' };
  }

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    return { error: 'Tài khoản không tồn tại' };
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);

  if (!isValid) {
    return { error: 'Mật khẩu không chính xác' };
  }

  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
  };

  const token = await signToken(payload);

  const cookieStore = await cookies();
  cookieStore.set('admin_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24, // 1 day
  });

  redirect('/admin');
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete('admin_token');
  redirect('/admin/login');
}

export async function changeAdminPassword(
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  const session = await requireAdmin();

  const currentPassword = (formData.get('currentPassword') as string | null) ?? '';
  const newPassword = (formData.get('newPassword') as string | null) ?? '';
  const confirmPassword = (formData.get('confirmPassword') as string | null) ?? '';

  if (!currentPassword || !newPassword || !confirmPassword) {
    return {
      success: false,
      error: 'Vui lòng điền đầy đủ mật khẩu hiện tại, mật khẩu mới và xác nhận.',
    };
  }

  if (newPassword.length < 8) {
    return {
      success: false,
      error: 'Mật khẩu mới phải có ít nhất 8 ký tự.',
    };
  }

  if (confirmPassword !== newPassword) {
    return {
      success: false,
      error: 'Mật khẩu xác nhận không khớp với mật khẩu mới.',
    };
  }

  if (newPassword === currentPassword) {
    return {
      success: false,
      error: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
    };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.sub },
    });

    if (!user) {
      return {
        success: false,
        error: 'Không tìm thấy tài khoản quản trị.',
      };
    }

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) {
      return {
        success: false,
        error: 'Mật khẩu hiện tại không chính xác.',
      };
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    return { success: true };
  } catch (error) {
    console.error('Lỗi khi đổi mật khẩu quản trị:', error);
    return {
      success: false,
      error: 'Đã xảy ra lỗi khi cập nhật mật khẩu. Vui lòng thử lại.',
    };
  }
}

export async function updateBookingStatus(bookingId: string, status: string) {
  await requireAdmin();

  if (
    !ALLOWED_BOOKING_STATUSES.includes(
      status as (typeof ALLOWED_BOOKING_STATUSES)[number]
    )
  ) {
    throw new Error('Trạng thái đặt phòng không hợp lệ');
  }

  await prisma.$transaction(async (tx) => {
    const updatedBooking = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status,
        ...(status === 'CONFIRMED' || status === 'CHECKED_IN'
          ? { expiresAt: null }
          : {}),
      },
      select: { id: true, roomId: true },
    });

    if (status === 'CHECKED_OUT') {
      await tx.room.update({
        where: { id: updatedBooking.roomId },
        data: { status: 'CLEANING' },
      });
    }
  });

  revalidateBookingRelatedPaths();
}

export async function createProperty(formData: FormData) {
  await requireAdmin();

  const name = formData.get('name') as string;
  const address = formData.get('address') as string;
  const description = formData.get('description') as string;

  if (!name || !address) {
    throw new Error('Vui lòng nhập tên và địa chỉ cơ sở');
  }

  // Generate a simple slug from name (e.g., "Tòa Đào Tấn" -> "toa-dao-tan")
  const baseSlug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .replace(/\s+/g, '-');

  const uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

  await prisma.property.create({
    data: {
      name,
      address,
      description: description || null,
      slug: uniqueSlug,
      status: 'ACTIVE',
    },
  });

  revalidatePath('/admin', 'layout');
}

export async function updatePropertyDetails(
  propertyId: string,
  formData: FormData
) {
  await requireAdmin();

  const name = formData.get('name') as string;
  const address = formData.get('address') as string;
  const description = formData.get('description') as string;
  const priceRange = formData.get('priceRange') as string;
  const area = formData.get('area') as string;
  const capacityRange = formData.get('capacityRange') as string;
  const badge = formData.get('badge') as string;
  const amenitiesStr = formData.get('amenities') as string;
  const nearbyStr = formData.get('nearby') as string;
  const status = formData.get('status') as string;

  if (!name || !address) {
    throw new Error('Vui lòng nhập tên và địa chỉ cơ sở');
  }

  let amenities = null;
  try {
    if (amenitiesStr) amenities = JSON.parse(amenitiesStr);
  } catch (e) {
    // ignore
  }

  let nearby: string[] = [];
  try {
    if (nearbyStr) {
      nearby = JSON.parse(nearbyStr);
    }
  } catch (e) {
    // ignore
  }

  const englishFields: {
    nameEn?: string | null;
    descriptionEn?: string | null;
    priceRangeEn?: string | null;
    badgeEn?: string | null;
  } = {};

  if (formData.has('nameEn')) {
    const val = String(formData.get('nameEn') ?? '').trim();
    englishFields.nameEn = val || null;
  }
  if (formData.has('descriptionEn')) {
    const val = String(formData.get('descriptionEn') ?? '').trim();
    englishFields.descriptionEn = val || null;
  }
  if (formData.has('priceRangeEn')) {
    const val = String(formData.get('priceRangeEn') ?? '').trim();
    englishFields.priceRangeEn = val || null;
  }
  if (formData.has('badgeEn')) {
    const val = String(formData.get('badgeEn') ?? '').trim();
    englishFields.badgeEn = val || null;
  }

  await prisma.property.update({
    where: { id: propertyId },
    data: {
      name,
      address,
      description: description || null,
      priceRange: priceRange || null,
      area: area || null,
      capacityRange: capacityRange || null,
      badge: badge || null,
      amenities,
      nearby,
      status: status || 'ACTIVE',
      ...englishFields,
    },
  });

  revalidatePath('/admin', 'layout');
  revalidatePath('/');
  revalidatePath('/search');
  revalidatePath('/admin/properties');
  revalidatePath(`/admin/properties/${propertyId}`);
}

export async function uploadPropertyImage(formData: FormData) {
  await requireAdmin();

  const propertyId = formData.get('propertyId') as string;
  const type = formData.get('type') as 'cover' | 'gallery';
  const file = formData.get('file') as File;

  if (!propertyId || !type) {
    throw new Error('Thiếu thông tin bắt buộc');
  }

  if (!file) {
    throw new Error('Vui lòng chọn ảnh để tải lên');
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Chỉ chấp nhận file định dạng hình ảnh');
  }

  if (file.size > 50 * 1024 * 1024) {
    throw new Error('Dung lượng ảnh tối đa là 50MB');
  }

  const fileExt = file.name.split('.').pop();
  const fileName = `property_${propertyId}_${Date.now()}.${fileExt}`;
  const filePath = `properties/${fileName}`;

  const arrayBuffer = await file.arrayBuffer();
  const buffer = new Uint8Array(arrayBuffer);

  const { error } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (error) {
    throw new Error(`Lỗi khi tải ảnh lên: ${error.message}`);
  }

  const { data: publicUrlData } = supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(filePath);

  const publicUrl = publicUrlData.publicUrl;

  const property = await prisma.property.findUnique({
    where: { id: propertyId },
  });
  if (!property) {
    throw new Error('Không tìm thấy cơ sở');
  }

  if (type === 'cover') {
    await prisma.property.update({
      where: { id: propertyId },
      data: { coverImage: publicUrl },
    });
  } else {
    await prisma.property.update({
      where: { id: propertyId },
      data: {
        galleryImages: [...property.galleryImages, publicUrl],
      },
    });
  }

  revalidatePath('/admin', 'layout');
  revalidatePath('/');
  revalidatePath('/search');
  return publicUrl;
}

export async function deletePropertyImage(
  propertyId: string,
  imageUrl: string,
  type: 'cover' | 'gallery'
) {
  await requireAdmin();

  await removeStorageImage(imageUrl, LEGACY_ROOMS_BUCKET);

  const property = await prisma.property.findUnique({
    where: { id: propertyId },
  });
  if (!property) {
    throw new Error('Không tìm thấy cơ sở');
  }

  if (type === 'cover') {
    await prisma.property.update({
      where: { id: propertyId },
      data: { coverImage: null },
    });
  } else {
    await prisma.property.update({
      where: { id: propertyId },
      data: {
        galleryImages: property.galleryImages.filter((img) => img !== imageUrl),
      },
    });
  }

  revalidatePath('/admin', 'layout');
  revalidatePath('/');
  revalidatePath('/search');
}

export async function createRoom(formData: FormData) {
  await requireAdmin();

  const propertyId = formData.get('propertyId') as string;
  const name = formData.get('name') as string;
  const roomType = formData.get('roomType') as string;
  const price = parseRequiredNumber(formData.get('price'));
  const capacity = parseInt(formData.get('capacity') as string, 10);
  const description = formData.get('description') as string;

  const price2h = parseOptionalPrice(formData.get('price2h'));
  const price4h = parseOptionalPrice(formData.get('price4h'));
  const priceDaytime = parseOptionalPrice(formData.get('priceDaytime'));
  const priceOvernight = parseOptionalPrice(formData.get('priceOvernight'));
  const weekendMultiplier = parseWeekendMultiplier(
    formData.get('weekendMultiplier')
  );

  const area = formData.get('area') as string;
  const bedType = formData.get('bedType') as string;
  const amenitiesStr = formData.get('amenities') as string;
  const amenities = amenitiesStr
    ? amenitiesStr
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s)
    : [];

  if (
    !propertyId ||
    !name ||
    !roomType ||
    Number.isNaN(price) ||
    price < 0 ||
    Number.isNaN(capacity)
  ) {
    throw new Error('Vui lòng nhập đầy đủ thông tin bắt buộc và đúng định dạng');
  }

  await prisma.room.create({
    data: {
      propertyId,
      name,
      roomType,
      price,
      price2h,
      price4h,
      priceDaytime,
      priceOvernight,
      weekendMultiplier,
      capacity,
      description: description || '',
      status: 'AVAILABLE',
      images: [],
      area: area || null,
      bedType: bedType || null,
      amenities,
    },
  });

  revalidatePath('/admin', 'layout');
  revalidatePath('/admin/rooms');
  revalidatePath('/');
  revalidatePath('/search');
  revalidatePath('/checkout');
}

export async function createManualBooking(formData: FormData) {
  await requireAdmin();

  const roomId = (formData.get('roomId') as string | null)?.trim() || '';
  const firstName = (formData.get('firstName') as string | null)?.trim() || '';
  const lastName = (formData.get('lastName') as string | null)?.trim() || '';
  const phone = (formData.get('phone') as string | null)?.trim() || '';
  const email = (formData.get('email') as string | null)?.trim() || '';
  const rawBookingType =
    (formData.get('bookingType') as string | null)?.trim() || '';
  const bookingType = normalizeBookingType(rawBookingType);

  const rawCheckInDate =
    (formData.get('checkInDate') as string | null)?.trim() || '';
  const rawCheckOutDate =
    (formData.get('checkOutDate') as string | null)?.trim() || '';
  const rawCheckInTime =
    (formData.get('checkInTime') as string | null)?.trim() || '';
  const rawCheckIn = (formData.get('checkIn') as string | null)?.trim() || '';
  const rawCheckOut = (formData.get('checkOut') as string | null)?.trim() || '';

  const totalPriceRaw = formData.get('totalPrice');
  const parsedTotalPrice =
    typeof totalPriceRaw === 'string' && totalPriceRaw.trim() !== ''
      ? parseFloat(totalPriceRaw.replace(/,/g, '').trim())
      : NaN;

  const specialReq = (formData.get('specialReq') as string | null)?.trim() || '';
  const rawPaymentStatus =
    (formData.get('paymentStatus') as string | null)?.trim() || 'UNPAID';
  const paymentStatus = ALLOWED_PAYMENT_STATUSES.includes(
    rawPaymentStatus as (typeof ALLOWED_PAYMENT_STATUSES)[number]
  )
    ? rawPaymentStatus
    : 'UNPAID';
  const source = (formData.get('source') as string | null)?.trim() || 'MANUAL';

  if (!roomId || !firstName || !lastName || !phone) {
    throw new Error('Vui lòng nhập đầy đủ thông tin bắt buộc');
  }

  if (!Number.isNaN(parsedTotalPrice) && parsedTotalPrice < 0) {
    throw new Error('Tổng tiền không hợp lệ');
  }

  let checkIn: Date;
  let checkOut: Date;
  let resolvedWindow: BookingWindow | null = null;

  const dateInCandidate =
    rawCheckInDate || (DATE_ONLY_REGEX.test(rawCheckIn) ? rawCheckIn : '');
  const dateOutCandidate =
    rawCheckOutDate ||
    (DATE_ONLY_REGEX.test(rawCheckOut) ? rawCheckOut : undefined);

  if (dateInCandidate) {
    try {
      resolvedWindow = resolveBookingWindow({
        checkIn: dateInCandidate,
        checkOut: dateOutCandidate,
        bookingType,
        checkInTime: rawCheckInTime || undefined,
        allowPast: true,
      });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'INVALID_DATE_RANGE') {
        throw new Error('Ngày trả phòng phải sau ngày nhận phòng');
      }
      throw new Error('Ngày nhận/trả phòng không hợp lệ');
    }
    checkIn = resolvedWindow.checkIn;
    checkOut = resolvedWindow.checkOut;
  } else if (rawCheckIn) {
    checkIn = parseFlexibleDateTime(rawCheckIn, '14:00');
    if (Number.isNaN(checkIn.getTime())) {
      throw new Error('Ngày nhận phòng không hợp lệ');
    }

    if (!rawCheckOut && bookingType !== 'DAILY') {
      const inParts = getVietnamDateParts(checkIn);
      const inferredTime =
        rawCheckInTime ||
        `${String(inParts.hour).padStart(2, '0')}:${String(inParts.minute).padStart(2, '0')}`;
      resolvedWindow = resolveBookingWindow({
        checkIn: inParts.dateStr,
        bookingType,
        checkInTime: inferredTime,
        allowPast: true,
      });
      checkIn = resolvedWindow.checkIn;
      checkOut = resolvedWindow.checkOut;
    } else if (rawCheckOut) {
      checkOut = parseFlexibleDateTime(rawCheckOut, '11:00');
      if (Number.isNaN(checkOut.getTime())) {
        throw new Error('Ngày trả phòng không hợp lệ');
      }
    } else {
      throw new Error('Vui lòng nhập đầy đủ ngày nhận và trả phòng');
    }
  } else {
    throw new Error('Vui lòng nhập đầy đủ ngày nhận và trả phòng');
  }

  if (checkOut <= checkIn) {
    throw new Error('Ngày trả phòng phải sau ngày nhận phòng');
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        const room = await tx.room.findUnique({
          where: { id: roomId },
          select: {
            id: true,
            price: true,
            price2h: true,
            price4h: true,
            priceDaytime: true,
            priceOvernight: true,
            weekendMultiplier: true,
          },
        });

        if (!room) {
          throw new Error('Không tìm thấy phòng');
        }

        // Check for active booking overlap inside Serializable transaction
        const overlappingBooking = await tx.booking.findFirst({
          where: {
            roomId,
            ...buildActiveBookingOverlapWhere(checkIn, checkOut),
          },
          select: { id: true },
        });

        if (overlappingBooking) {
          throw new Error('Phòng đã có người đặt trong khoảng thời gian này!');
        }

        // Compute default price if totalPrice is blank or NaN
        let totalPrice = parsedTotalPrice;
        if (Number.isNaN(totalPrice)) {
          const pricingWindow: BookingWindow =
            resolvedWindow ??
            (() => {
              const inParts = getVietnamDateParts(checkIn);
              const outParts = getVietnamDateParts(checkOut);
              const diffDays = Math.max(
                1,
                Math.round(
                  (Date.parse(`${outParts.dateStr}T00:00:00Z`) -
                    Date.parse(`${inParts.dateStr}T00:00:00Z`)) /
                    (24 * 3600 * 1000)
                )
              );
              return {
                bookingType,
                checkIn,
                checkOut,
                checkInDateStr: inParts.dateStr,
                checkOutDateStr: outParts.dateStr,
                checkInTimeStr: `${String(inParts.hour).padStart(2, '0')}:${String(inParts.minute).padStart(2, '0')}`,
                nights: bookingType === 'DAILY' ? diffDays : 1,
                isPackage: bookingType !== 'DAILY',
                isWeekend: isVietnamWeekend(checkIn),
                displayCheckIn: inParts.dateStr,
                displayCheckOut: outParts.dateStr,
              };
            })();
          totalPrice = calculateBookingPrice(room, pricingWindow).totalPrice;
        }

        // Match guest by phone OR email cleanly without P2002 collisions
        const normalizedEmail = email.toLowerCase();
        const fallbackEmail = `${phone.replace(/\s+/g, '')}@noemail.com`;
        const emailLookup = normalizedEmail || fallbackEmail;

        const matchingGuests = await tx.guest.findMany({
          where: {
            OR: [
              { phone },
              { email: { equals: emailLookup, mode: 'insensitive' } },
            ],
          },
        });

        const guestByPhone = matchingGuests.find((g) => g.phone === phone);
        const guestByEmail = matchingGuests.find(
          (g) => g.email.toLowerCase() === emailLookup
        );

        let guest = guestByPhone ?? guestByEmail ?? null;

        if (guest) {
          const updateData: {
            firstName: string;
            lastName: string;
            totalStays: { increment: number };
            email?: string;
          } = {
            firstName,
            lastName,
            totalStays: { increment: 1 },
          };

          if (
            normalizedEmail &&
            guest.email.toLowerCase() !== normalizedEmail &&
            (!guestByEmail || guestByEmail.id === guest.id)
          ) {
            updateData.email = normalizedEmail;
          }

          guest = await tx.guest.update({
            where: { id: guest.id },
            data: updateData,
          });
        } else {
          const safeEmail = matchingGuests.some(
            (g) => g.email.toLowerCase() === emailLookup
          )
            ? `${phone.replace(/\s+/g, '')}-${Date.now()}@noemail.com`
            : emailLookup;

          guest = await tx.guest.create({
            data: {
              firstName,
              lastName,
              phone,
              email: safeEmail,
              totalStays: 1,
            },
          });
        }

        await tx.booking.create({
          data: {
            roomId,
            guestId: guest.id,
            bookingType,
            checkIn,
            checkOut,
            totalPrice,
            paymentStatus,
            status: 'CONFIRMED',
            source,
            specialReq: specialReq || null,
            expiresAt: null,
          },
        });
      },
      { isolationLevel: 'Serializable' }
    );
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'P2034') {
      throw new Error(
        'Phòng vừa có giao dịch đặt khác cùng lúc, vui lòng thử lại!'
      );
    }
    throw err;
  }

  revalidateBookingRelatedPaths();
}

export async function updateRoom(roomId: string, formData: FormData) {
  await requireAdmin();

  const name = formData.get('name') as string;
  const roomType = formData.get('roomType') as string;
  const price = parseRequiredNumber(formData.get('price'));
  const capacity = parseInt(formData.get('capacity') as string, 10);
  const description = formData.get('description') as string;
  const status = formData.get('status') as string;

  const price2h = parseOptionalPrice(formData.get('price2h'));
  const price4h = parseOptionalPrice(formData.get('price4h'));
  const priceDaytime = parseOptionalPrice(formData.get('priceDaytime'));
  const priceOvernight = parseOptionalPrice(formData.get('priceOvernight'));
  const weekendMultiplier = parseWeekendMultiplier(
    formData.get('weekendMultiplier')
  );

  const area = formData.get('area') as string;
  const bedType = formData.get('bedType') as string;
  const amenitiesStr = formData.get('amenities') as string;
  const amenities = amenitiesStr
    ? amenitiesStr
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s)
    : [];

  if (
    !name ||
    !roomType ||
    Number.isNaN(price) ||
    price < 0 ||
    Number.isNaN(capacity) ||
    !status
  ) {
    throw new Error('Vui lòng nhập đầy đủ thông tin bắt buộc và đúng định dạng');
  }

  await prisma.room.update({
    where: { id: roomId },
    data: {
      name,
      roomType,
      price,
      price2h,
      price4h,
      priceDaytime,
      priceOvernight,
      weekendMultiplier,
      capacity,
      description: description || '',
      status,
      area: area || null,
      bedType: bedType || null,
      amenities,
    },
  });

  revalidatePath('/admin', 'layout');
  revalidatePath('/admin/rooms');
  revalidatePath('/');
  revalidatePath('/search');
  revalidatePath('/checkout');
}

export async function setRoomCoverImage(roomId: string, imageUrl: string) {
  await requireAdmin();

  const room = await prisma.room.findUnique({
    where: { id: roomId },
  });

  if (!room || !room.images) return;

  const newImages = [
    imageUrl,
    ...room.images.filter((img) => img !== imageUrl),
  ];

  await prisma.room.update({
    where: { id: roomId },
    data: { images: newImages },
  });

  revalidatePath('/admin', 'layout');
  revalidatePath('/');
  revalidatePath('/search');
}

export async function updatePaymentStatus(bookingId: string, status: string) {
  await requireAdmin();

  if (
    !ALLOWED_PAYMENT_STATUSES.includes(
      status as (typeof ALLOWED_PAYMENT_STATUSES)[number]
    )
  ) {
    throw new Error('Trạng thái thanh toán không hợp lệ');
  }

  await prisma.booking.update({
    where: { id: bookingId },
    data: {
      paymentStatus: status,
      ...(status === 'PAID' ? { expiresAt: null } : {}),
    },
  });

  revalidateBookingRelatedPaths();
}

export async function uploadRoomImage(roomId: string, formData: FormData) {
  await requireAdmin();

  const file = formData.get('file') as File;
  if (!file) {
    throw new Error('Vui lòng chọn ảnh để tải lên');
  }

  // Ensure it's an image
  if (!file.type.startsWith('image/')) {
    throw new Error('Chỉ chấp nhận file định dạng hình ảnh');
  }

  // Ensure it's < 50MB
  if (file.size > 50 * 1024 * 1024) {
    throw new Error('Dung lượng ảnh tối đa là 50MB');
  }

  const fileExt = file.name.split('.').pop();
  const fileName = `${roomId}_${Date.now()}.${fileExt}`;
  const filePath = `rooms/${fileName}`;

  const arrayBuffer = await file.arrayBuffer();
  const buffer = new Uint8Array(arrayBuffer);

  const { error } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (error) {
    throw new Error(`Lỗi khi tải ảnh lên: ${error.message}`);
  }

  const { data: publicUrlData } = supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(filePath);

  const publicUrl = publicUrlData.publicUrl;

  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) {
    throw new Error('Không tìm thấy phòng');
  }

  await prisma.room.update({
    where: { id: roomId },
    data: {
      images: [...room.images, publicUrl],
    },
  });

  revalidatePath('/admin', 'layout');
  revalidatePath('/');
  revalidatePath('/search');
  return publicUrl;
}

export async function deleteRoomImage(roomId: string, imageUrl: string) {
  await requireAdmin();

  await removeStorageImage(imageUrl, LEGACY_ROOMS_BUCKET);

  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) {
    throw new Error('Không tìm thấy phòng');
  }

  await prisma.room.update({
    where: { id: roomId },
    data: {
      images: room.images.filter((img) => img !== imageUrl),
    },
  });

  revalidatePath('/admin', 'layout');
  revalidatePath('/');
  revalidatePath('/search');
}
