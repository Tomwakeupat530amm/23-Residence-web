'use server';

import { supabaseAdmin } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { STORAGE_BUCKET, extractStorageObjectPath } from '@/lib/storage';

const LEGACY_GALLERY_BUCKET = 'gallery';

async function ensureBucketExists() {
  const { data: buckets } = await supabaseAdmin.storage.listBuckets();
  const bucketExists = buckets?.some((b) => b.name === STORAGE_BUCKET);
  if (!bucketExists) {
    const { error } = await supabaseAdmin.storage.createBucket(STORAGE_BUCKET, {
      public: true,
    });
    if (
      error &&
      !error.message?.toLowerCase().includes('already exists') &&
      !error.message?.toLowerCase().includes('duplicate')
    ) {
      console.error('Lỗi tạo bucket Supabase:', error);
    }
  }
}

export async function uploadGalleryImages(formData: FormData) {
  await requireAdmin();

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
        const filePath = `gallery/${fileName}`;

        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        const { error: uploadError } = await supabaseAdmin.storage
          .from(STORAGE_BUCKET)
          .upload(filePath, buffer, {
            contentType: file.type || 'image/jpeg',
            upsert: false,
          });

        if (uploadError) {
          console.error('Lỗi upload Supabase:', uploadError);
          return null;
        }

        const {
          data: { publicUrl },
        } = supabaseAdmin.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);

        return {
          url: publicUrl,
          title: file.name,
        };
      });

      const results = await Promise.all(batchPromises);
      const successful = results.filter((res) => res !== null) as {
        url: string;
        title: string;
      }[];
      validResults.push(...successful);
    }

    if (validResults.length === 0) {
      return { success: false, error: 'Upload ảnh lên máy chủ thất bại.' };
    }

    // Find the current max order
    const maxOrderRes = await prisma.galleryImage.findFirst({
      orderBy: { order: 'desc' },
    });
    let currentOrder = maxOrderRes?.order ?? 0;

    // Create DB records
    const dbPromises = validResults.map((res) => {
      currentOrder += 1;
      return prisma.galleryImage.create({
        data: {
          url: res.url,
          title: res.title,
          order: currentOrder,
        },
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
  await requireAdmin();

  try {
    const primaryPath = extractStorageObjectPath(url, STORAGE_BUCKET);
    if (primaryPath) {
      await supabaseAdmin.storage.from(STORAGE_BUCKET).remove([primaryPath]);
    } else if (LEGACY_GALLERY_BUCKET !== STORAGE_BUCKET) {
      const legacyPath = extractStorageObjectPath(url, LEGACY_GALLERY_BUCKET);
      if (legacyPath) {
        await supabaseAdmin.storage
          .from(LEGACY_GALLERY_BUCKET)
          .remove([legacyPath]);
      }
    }

    await prisma.galleryImage.delete({
      where: { id },
    });

    revalidatePath('/');
    revalidatePath('/admin/gallery');

    return { success: true };
  } catch (error) {
    console.error('Delete Error:', error);
    return { success: false, error: 'Không thể xóa ảnh.' };
  }
}

export async function updateGalleryOrder(
  items: { id: string; order: number }[]
) {
  await requireAdmin();

  try {
    const updatePromises = items.map((item) =>
      prisma.galleryImage.update({
        where: { id: item.id },
        data: { order: item.order },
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

export async function updateGalleryImageTitle(
  id: string,
  title: string
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  if (!id || !id.trim()) {
    return { success: false, error: 'Thiếu mã hình ảnh.' };
  }

  try {
    const trimmedTitle = title.trim();
    await prisma.galleryImage.update({
      where: { id },
      data: { title: trimmedTitle || null },
    });

    revalidatePath('/');
    revalidatePath('/admin/gallery');
    return { success: true };
  } catch (error) {
    console.error('Update gallery image title error:', error);
    return { success: false, error: 'Không thể cập nhật tiêu đề ảnh.' };
  }
}
