import { Navbar } from '@/components/layout/Navbar';
import { HeroSection } from '@/components/sections/HeroSection';
import { BookingBar } from '@/components/sections/BookingBar';
import { AboutSection } from '@/components/sections/AboutSection';
import { ContactSection } from '@/components/sections/ContactSection';
import { prisma } from '@/lib/prisma';
import { getSiteSettings } from '@/lib/settings';
import dynamic from 'next/dynamic';
import { getLocale } from 'next-intl/server';

const RoomsSection = dynamic(() => import('@/components/sections/RoomsSection').then(mod => mod.RoomsSection));
const GallerySection = dynamic(() => import('@/components/sections/GallerySection').then(mod => mod.GallerySection));
const Footer = dynamic(() => import('@/components/layout/Footer').then(mod => mod.Footer));

function extractDistrict(address: string, fallback: string): string {
  const parts = address
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const candidate =
    parts.length >= 3 ? parts[parts.length - 2] : parts[parts.length - 1];
  return (
    candidate?.replace(/^(Quận|Q\.|District|Dist\.)\s+/i, '').trim() || fallback
  );
}

export default async function Home() {
  const locale = await getLocale();
  const isEn = locale === 'en';

  // Fetch properties, gallery images, and live site settings once
  const [properties, globalGalleryImages, settings] = await Promise.all([
    prisma.property.findMany({
      where: { status: 'ACTIVE' },
      include: {
        rooms: {
          where: { status: { not: 'MAINTENANCE' } }
        }
      }
    }),
    prisma.galleryImage.findMany({
      orderBy: { order: 'asc' }
    }),
    getSiteSettings(),
  ]);

  // Map to the Branch format expected by RoomsSection
  const branches = properties.map(p => {
    // Gather all images from all rooms
    const allImages = p.rooms.flatMap(r => r.images).filter(Boolean);
    // Use gallery images if available, else fallback
    const galleryImages = p.galleryImages && p.galleryImages.length > 0 
      ? p.galleryImages 
      : (allImages.length > 0 ? allImages : ['/images/rooms/standard.jpg']);
    
    // Calculate min price
    const minPrice = p.priceRange || (p.rooms.length > 0 
      ? Math.min(...p.rooms.map(r => r.price)).toLocaleString(isEn ? 'en-US' : 'vi-VN') 
      : (isEn ? 'Updating' : 'Đang cập nhật'));
      
    // Get unique room types
    const roomTypesSet = new Set(p.rooms.map(r => {
      if (r.roomType === 'STANDARD') return isEn ? 'Standard' : 'Tiêu chuẩn';
      if (r.roomType === 'DELUXE') return 'Deluxe';
      if (r.roomType === 'SUITE') return 'Suite';
      if (r.roomType === 'STUDIO') return 'Studio';
      return r.roomType;
    }));
    const roomTypes = roomTypesSet.size > 0 ? Array.from(roomTypesSet).join(' • ') : (isEn ? 'Updating' : 'Đang cập nhật');
    
    // Get max capacity
    const maxCapacity = p.capacityRange || (p.rooms.length > 0
      ? `1 - ${Math.max(...p.rooms.map(r => r.capacity))} ${isEn ? 'Guests' : 'Khách'}`
      : (isEn ? 'Updating' : 'Đang cập nhật'));

    // Parse amenities
    const amenitiesList = p.amenities ? (p.amenities as {name: string, icon: string}[]) : (
      isEn ? [
        { name: "High Speed Wifi", icon: "wifi" },
        { name: "2-way AC", icon: "wind" },
        { name: "Smart TV", icon: "tv" },
        { name: "Self Check-in", icon: "key" },
      ] : [
        { name: "Wifi Tốc Độ Cao", icon: "wifi" },
        { name: "Điều Hòa 2 Chiều", icon: "wind" },
        { name: "Smart TV", icon: "tv" },
        { name: "Tự Check-in", icon: "key" },
      ]
    );

    // Parse nearby
    const nearby = p.nearby && p.nearby.length > 0 ? p.nearby : (
      isEn ? ["City center", "Near dining & shopping areas"] : ["Trung tâm thành phố", "Gần khu ăn uống, mua sắm"]
    );

    const defaultDescEn = 'A great place to stay in Hanoi.';
    const defaultDescVi = 'Không gian nghỉ dưỡng tuyệt vời giữa lòng thủ đô.';

    return {
      id: p.slug || p.id,
      name: isEn && p.nameEn ? p.nameEn : p.name,
      district: extractDistrict(p.address, isEn ? 'Hanoi' : 'Hà Nội'),
      address: p.address,
      addressShort: isEn && p.nameEn ? p.nameEn : p.name,
      tagline: isEn && p.descriptionEn ? p.descriptionEn.substring(0, 50) : (p.description?.substring(0, 50) || (isEn ? 'Comfortable and convenient' : 'Tiện nghi và thoải mái')),
      description: isEn && p.descriptionEn ? p.descriptionEn : (p.description || (isEn ? defaultDescEn : defaultDescVi)),
      image: p.coverImage || galleryImages[0],
      galleryImages: galleryImages,
      roomTypes: roomTypes,
      capacity: maxCapacity,
      area: p.area || '25 - 50 m²', 
      badge: p.badge ? p.badge : (isEn ? 'New' : 'Cơ sở mới'),
      price: minPrice,
      amenitiesList: amenitiesList,
      nearby: nearby
    };
  });

  return (
    <main className="min-h-[100dvh] bg-bg-light text-text-dark selection:bg-primary-gold selection:text-white overflow-x-clip">
      <Navbar />
      
      <HeroSection />
      <BookingBar
        properties={properties.map((p) => ({
          slug: p.slug,
          name: p.name,
          nameEn: p.nameEn,
        }))}
      />
      <AboutSection />
      <RoomsSection branches={branches} hotline={settings.hotline} />
      <GallerySection images={globalGalleryImages} />
      <ContactSection mapEmbedUrl={settings.mapEmbedUrl} />
      
      <Footer settings={settings} />
    </main>
  );
}
