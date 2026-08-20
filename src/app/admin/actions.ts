'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';
import { signToken } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase';

export async function login(prevState: any, formData: FormData) {
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;

  if (!email || !password) {
    return { error: 'Vui lòng nhập email và mật khẩu' };
  }

  const user = await prisma.user.findUnique({
    where: { email }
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
    name: user.name
  };

  const token = await signToken(payload);

  const cookieStore = await cookies();
  cookieStore.set('admin_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 // 1 day
  });
  
  redirect('/admin');
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete('admin_token');
  redirect('/admin/login');
}

export async function updateBookingStatus(bookingId: string, status: any) {
  await prisma.booking.update({
    where: { id: bookingId },
    data: { status }
  });

  revalidatePath('/admin', 'layout');
}

export async function createProperty(formData: FormData) {
  const name = formData.get('name') as string;
  const address = formData.get('address') as string;
  const description = formData.get('description') as string;

  if (!name || !address) {
    throw new Error('Vui lòng nhập tên và địa chỉ cơ sở');
  }

  // Generate a simple slug from name (e.g., "Tòa Đào Tấn" -> "toa-dao-tan")
  const baseSlug = name.toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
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
      status: 'ACTIVE'
    }
  });

  revalidatePath('/admin', 'layout');
}

export async function updatePropertyDetails(propertyId: string, formData: FormData) {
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
      status: status || 'ACTIVE'
    }
  });

  revalidatePath('/admin', 'layout');
}

export async function uploadPropertyImage(formData: FormData) {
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
    .from('rooms')
    .upload(filePath, buffer, {
      contentType: file.type,
      upsert: false
    });

  if (error) {
    throw new Error(`Lỗi khi tải ảnh lên: ${error.message}`);
  }

  const { data: publicUrlData } = supabaseAdmin.storage
    .from('rooms')
    .getPublicUrl(filePath);

  const publicUrl = publicUrlData.publicUrl;

  const property = await prisma.property.findUnique({ where: { id: propertyId } });
  if (!property) {
    throw new Error('Không tìm thấy cơ sở');
  }

  if (type === 'cover') {
    await prisma.property.update({
      where: { id: propertyId },
      data: { coverImage: publicUrl }
    });
  } else {
    await prisma.property.update({
      where: { id: propertyId },
      data: {
        galleryImages: [...property.galleryImages, publicUrl]
      }
    });
  }

  revalidatePath('/admin', 'layout');
  return publicUrl;
}

export async function deletePropertyImage(propertyId: string, imageUrl: string, type: 'cover' | 'gallery') {
  const urlParts = imageUrl.split('/public/rooms/');
  
  if (urlParts.length >= 2) {
    const filePath = urlParts[1];
    const { error } = await supabaseAdmin.storage
      .from('rooms')
      .remove([filePath]);

    if (error) {
      console.error(`Lỗi khi xóa ảnh trên cloud: ${error.message}`);
    }
  }

  const property = await prisma.property.findUnique({ where: { id: propertyId } });
  if (!property) {
    throw new Error('Không tìm thấy cơ sở');
  }

  if (type === 'cover') {
    await prisma.property.update({
      where: { id: propertyId },
      data: { coverImage: null }
    });
  } else {
    await prisma.property.update({
      where: { id: propertyId },
      data: {
        galleryImages: property.galleryImages.filter((img) => img !== imageUrl)
      }
    });
  }

  revalidatePath('/admin', 'layout');
}

export async function createRoom(formData: FormData) {
  const propertyId = formData.get('propertyId') as string;
  const name = formData.get('name') as string;
  const roomType = formData.get('roomType') as string;
  const priceStr = formData.get('price') as string;
  const price = parseFloat(priceStr.replace(/,/g, ''));
  const capacity = parseInt(formData.get('capacity') as string, 10);
  const description = formData.get('description') as string;
  
  const area = formData.get('area') as string;
  const bedType = formData.get('bedType') as string;
  const amenitiesStr = formData.get('amenities') as string;
  const amenities = amenitiesStr ? amenitiesStr.split(',').map(s => s.trim()).filter(s => s) : [];

  if (!propertyId || !name || !roomType || isNaN(price) || isNaN(capacity)) {
    throw new Error('Vui lòng nhập đầy đủ thông tin bắt buộc và đúng định dạng');
  }

  await prisma.room.create({
    data: {
      propertyId,
      name,
      roomType,
      price,
      capacity,
      description: description || '',
      status: 'AVAILABLE',
      images: [],
      area: area || null,
      bedType: bedType || null,
      amenities
    }
  });

  revalidatePath('/admin', 'layout');
}

export async function createManualBooking(formData: FormData) {
  const roomId = formData.get('roomId') as string;
  const firstName = formData.get('firstName') as string;
  const lastName = formData.get('lastName') as string;
  const phone = formData.get('phone') as string;
  const email = formData.get('email') as string;
  const checkIn = new Date(formData.get('checkIn') as string);
  const checkOut = new Date(formData.get('checkOut') as string);
  const totalPrice = parseFloat(formData.get('totalPrice') as string);
  const specialReq = formData.get('specialReq') as string;
  const paymentStatus = formData.get('paymentStatus') as string;
  const source = formData.get('source') as string;

  if (!roomId || !firstName || !lastName || !phone || !checkIn || !checkOut || isNaN(totalPrice)) {
    throw new Error('Vui lòng nhập đầy đủ thông tin bắt buộc');
  }

  // Check for collision
  const overlappingBookings = await prisma.booking.findMany({
    where: {
      roomId,
      status: { notIn: ['CANCELLED', 'NO_SHOW'] },
      checkIn: { lt: checkOut },
      checkOut: { gt: checkIn }
    }
  });

  if (overlappingBookings.length > 0) {
    throw new Error('Phòng đã có người đặt trong khoảng thời gian này!');
  }

  // Find or create guest by phone or email
  let guest = await prisma.guest.findFirst({
    where: {
      OR: [
        { phone },
        ...(email ? [{ email }] : [])
      ]
    }
  });

  if (guest) {
    // Update existing guest
    guest = await prisma.guest.update({
      where: { id: guest.id },
      data: {
        totalStays: { increment: 1 },
        firstName, // update name in case it changed
        lastName,
      }
    });
  } else {
    // Create new guest
    guest = await prisma.guest.create({
      data: {
        firstName,
        lastName,
        phone,
        email: email || `${phone}@noemail.com`, // email is unique, so generate a dummy one if not provided
        totalStays: 1
      }
    });
  }

  // Create booking
  await prisma.booking.create({
    data: {
      roomId,
      guestId: guest.id,
      checkIn,
      checkOut,
      totalPrice,
      paymentStatus: paymentStatus || 'UNPAID',
      status: 'CONFIRMED', // Manual bookings are usually confirmed right away
      source: source || 'MANUAL',
      specialReq: specialReq || null
    }
  });

  revalidatePath('/admin', 'layout');
}

export async function updateRoom(roomId: string, formData: FormData) {
  const name = formData.get('name') as string;
  const roomType = formData.get('roomType') as string;
  const priceStr = formData.get('price') as string;
  const price = parseFloat(priceStr.replace(/,/g, ''));
  const capacity = parseInt(formData.get('capacity') as string, 10);
  const description = formData.get('description') as string;
  const status = formData.get('status') as string;

  const area = formData.get('area') as string;
  const bedType = formData.get('bedType') as string;
  const amenitiesStr = formData.get('amenities') as string;
  const amenities = amenitiesStr ? amenitiesStr.split(',').map(s => s.trim()).filter(s => s) : [];

  if (!name || !roomType || isNaN(price) || isNaN(capacity) || !status) {
    throw new Error('Vui lòng nhập đầy đủ thông tin bắt buộc và đúng định dạng');
  }

  await prisma.room.update({
    where: { id: roomId },
    data: {
      name,
      roomType,
      price,
      capacity,
      description: description || '',
      status,
      area: area || null,
      bedType: bedType || null,
      amenities
    }
  });

  revalidatePath('/admin', 'layout');
}

export async function setRoomCoverImage(roomId: string, imageUrl: string) {
  const room = await prisma.room.findUnique({
    where: { id: roomId }
  });

  if (!room || !room.images) return;

  const newImages = [
    imageUrl,
    ...room.images.filter((img) => img !== imageUrl)
  ];

  await prisma.room.update({
    where: { id: roomId },
    data: { images: newImages }
  });

  revalidatePath('/admin', 'layout');
}

export async function updatePaymentStatus(bookingId: string, status: string) {
  await prisma.booking.update({
    where: { id: bookingId },
    data: { paymentStatus: status }
  });

  revalidatePath('/admin', 'layout');
}

export async function uploadRoomImage(roomId: string, formData: FormData) {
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

  const { data, error } = await supabaseAdmin.storage
    .from('rooms')
    .upload(filePath, buffer, {
      contentType: file.type,
      upsert: false
    });

  if (error) {
    throw new Error(`Lỗi khi tải ảnh lên: ${error.message}`);
  }

  const { data: publicUrlData } = supabaseAdmin.storage
    .from('rooms')
    .getPublicUrl(filePath);

  const publicUrl = publicUrlData.publicUrl;

  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) {
    throw new Error('Không tìm thấy phòng');
  }

  await prisma.room.update({
    where: { id: roomId },
    data: {
      images: [...room.images, publicUrl]
    }
  });

  revalidatePath('/admin', 'layout');
  return publicUrl;
}

export async function deleteRoomImage(roomId: string, imageUrl: string) {
  const urlParts = imageUrl.split('/public/rooms/');
  
  if (urlParts.length >= 2) {
    const filePath = urlParts[1];
    const { error } = await supabaseAdmin.storage
      .from('rooms')
      .remove([filePath]);

    if (error) {
      console.error(`Lỗi khi xóa ảnh trên cloud: ${error.message}`);
    }
  }

  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) {
    throw new Error('Không tìm thấy phòng');
  }

  await prisma.room.update({
    where: { id: roomId },
    data: {
      images: room.images.filter((img) => img !== imageUrl)
    }
  });

  revalidatePath('/admin', 'layout');
}
