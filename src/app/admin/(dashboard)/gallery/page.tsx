import { prisma } from '@/lib/prisma';
import GalleryClient from './GalleryClient';

export const dynamic = 'force-dynamic';

export default async function GalleryPage() {
  const images = await prisma.galleryImage.findMany({
    orderBy: { order: 'asc' },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-heading text-text-dark font-bold">Thư viện ảnh chung (Global Gallery)</h1>
        <p className="text-gray-500 mt-1">Quản lý các hình ảnh hiển thị trên trang chủ phần &ldquo;Thư Viện Ảnh 23 Residence&rdquo;.</p>
      </div>

      <GalleryClient initialImages={images} />
    </div>
  );
}
