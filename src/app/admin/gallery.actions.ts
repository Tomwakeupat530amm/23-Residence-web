'use server';

import { supabaseAdmin } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';

const BUCKET_NAME = 'gallery';

async function ensureBucketExists() {
  const { data: buckets } = await supabaseAdmin.storage.listBuckets();
  const bucketExists = buckets?.find((b) => b.name === BUCKET_NAME);
  if (!bucketExists) {
    await supabaseAdmin.storage.createBucket(BUCKET_NAME, { public: true });
  }
}

export async function uploadGalleryImages(formData: FormData) {
  try {
    await ensureBucketExists();

    const files = formData.getAll('images') as File[];
    if (!files || files.length === 0) {
      return { success: false, error: 'Không tìm thấy file.' };
    }

    // Process uploads sequentially in batches of 5 to avoid Rate Limit/Hanging
    const validResults: { url: string; title: string }[] = [];
    const BATCH_SIZE = 5;
    
    for (let i = 0; i < files.length; i += BATCH_SIZE) {
      const batch = files.slice(i, i + BATCH_SIZE);
      const batchPromises = batch.map(async (file) => {
        const fileExt = file.name.split('.').pop() || 'jpg';
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`;
        const filePath = `images/${fileName}`;

        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        const { error: uploadError } = await supabaseAdmin.storage
          .from(BUCKET_NAME)
          .upload(filePath, buffer, {
            contentType: file.type || 'image/jpeg',
            upsert: false
          });

        if (uploadError) {
          console.error('Lỗi upload Supabase:', uploadError);
          return null;
        }

        const { data: { publicUrl } } = supabaseAdmin.storage
          .from(BUCKET_NAME)
          .getPublicUrl(filePath);

        return {
          url: publicUrl,
          title: file.name
        };
      });

      const results = await Promise.all(batchPromises);
      const successful = results.filter((res) => res !== null) as { url: string; title: string }[];
      validResults.push(...successful);
    }

    if (validResults.length === 0) {
      return { success: false, error: 'Upload ảnh lên máy chủ thất bại.' };
    }

    // Find the current max order
    const maxOrderRes = await prisma.galleryImage.findFirst({
      orderBy: { order: 'desc' }
    });
    let currentOrder = maxOrderRes?.order ?? 0;

    // Create DB records
    const dbPromises = validResults.map((res) => {
      currentOrder += 1;
      return prisma.galleryImage.create({
        data: {
          url: res.url,
          title: res.title,
          order: currentOrder
        }
      });
    });

    await Promise.all(dbPromises);

    revalidatePath('/');
    revalidatePath('/admin/gallery');

    return { success: true, count: validResults.length };
  } catch (error) {
    console.error('Upload Error:', error);
    return { success: false, error: 'Đã xảy ra lỗi khi tải ảnh lên.' };
  }
}

export async function deleteGalleryImage(id: string, url: string) {
  try {
    const pathSegments = url.split(`/${BUCKET_NAME}/`);
    if (pathSegments.length > 1) {
      const filePath = pathSegments[1];
      await supabaseAdmin.storage.from(BUCKET_NAME).remove([filePath]);
    }

    await prisma.galleryImage.delete({
      where: { id }
    });

    revalidatePath('/');
    revalidatePath('/admin/gallery');
    
    return { success: true };
  } catch (error) {
    console.error('Delete Error:', error);
    return { success: false, error: 'Không thể xóa ảnh.' };
  }
}

export async function updateGalleryOrder(items: { id: string, order: number }[]) {
  try {
    const updatePromises = items.map(item => 
      prisma.galleryImage.update({
        where: { id: item.id },
        data: { order: item.order }
      })
    );
    await prisma.$transaction(updatePromises);
    
    revalidatePath('/');
    revalidatePath('/admin/gallery');
    return { success: true };
  } catch (error) {
    return { success: false, error: 'Lỗi cập nhật vị trí' };
  }
}
