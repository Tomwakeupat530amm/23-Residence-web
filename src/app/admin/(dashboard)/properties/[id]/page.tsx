import { prisma } from '@/lib/prisma';
import React from 'react';
import EditPropertyForm from './EditPropertyForm';
import { notFound } from 'next/navigation';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function EditPropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const property = await prisma.property.findUnique({
    where: { id }
  });

  if (!property) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-4">
          <Link href="/admin/properties" className="text-gray-500 hover:text-gray-900">
            ← Quay lại
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Sửa cơ sở: {property.name}</h1>
        </div>
      </div>
      
      <EditPropertyForm property={property} />
    </div>
  );
}
