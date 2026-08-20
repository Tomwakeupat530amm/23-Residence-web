import { Navbar } from '@/components/layout/Navbar';
import { HeroSection } from '@/components/sections/HeroSection';
import { BookingBar } from '@/components/sections/BookingBar';
import { AboutSection } from '@/components/sections/AboutSection';
import { ContactSection } from '@/components/sections/ContactSection';
import { prisma } from '@/lib/prisma';
import dynamic from 'next/dynamic';

const RoomsSection = dynamic(() => import('@/components/sections/RoomsSection').then(mod => mod.RoomsSection));
const GallerySection = dynamic(() => import('@/components/sections/GallerySection').then(mod => mod.GallerySection));
const Footer = dynamic(() => import('@/components/layout/Footer').then(mod => mod.Footer));

export default async function Home() {
  // Fetch properties and their rooms
  const properties = await prisma.property.findMany({
    where: { status: 'ACTIVE' },
    include: {
      rooms: {
        where: { status: { not: 'MAINTENANCE' } }
      }
    }
  });

  const globalGalleryImages = await prisma.galleryImage.findMany({
    orderBy: { order: 'asc' }
  });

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
      ? Math.min(...p.rooms.map(r => r.price)).toLocaleString('vi-VN') 
      : 'Đang cập nhật');
      
    // Get unique room types
    const roomTypesSet = new Set(p.rooms.map(r => {
      if (r.roomType === 'STANDARD') return 'Tiêu chuẩn';
      if (r.roomType === 'DELUXE') return 'Deluxe';
      if (r.roomType === 'SUITE') return 'Suite';
      if (r.roomType === 'STUDIO') return 'Studio';
      return r.roomType;
    }));
    const roomTypes = roomTypesSet.size > 0 ? Array.from(roomTypesSet).join(' • ') : 'Đang cập nhật';
    
    // Get max capacity
    const maxCapacity = p.capacityRange || (p.rooms.length > 0
      ? `1 - ${Math.max(...p.rooms.map(r => r.capacity))} Khách`
      : 'Đang cập nhật');

    // Parse amenities
    const amenitiesList = p.amenities ? (p.amenities as {name: string, icon: string}[]) : [
      { name: "Wifi Tốc Độ Cao", icon: "wifi" },
      { name: "Điều Hòa 2 Chiều", icon: "wind" },
      { name: "Smart TV", icon: "tv" },
      { name: "Tự Check-in", icon: "key" },
    ];

    // Parse nearby
    const nearby = p.nearby && p.nearby.length > 0 ? p.nearby : ["Trung tâm thành phố", "Gần khu ăn uống, mua sắm"];

    return {
      id: p.slug || p.id,
      name: p.name,
      district: p.address.split(',').pop()?.trim() || 'Hà Nội', // Rough extraction
      address: p.address,
      addressShort: p.name,
      tagline: p.description?.substring(0, 50) || 'Tiện nghi và thoải mái',
      description: p.description || 'Không gian nghỉ dưỡng tuyệt vời giữa lòng thủ đô.',
      image: p.coverImage || galleryImages[0],
      galleryImages: galleryImages,
      roomTypes: roomTypes,
      capacity: maxCapacity,
      area: p.area || '25 - 50 m²', 
      badge: p.badge || 'Cơ sở mới',
      price: minPrice,
      amenitiesList: amenitiesList,
      nearby: nearby
    };
  });

  return (
    <main className="min-h-screen bg-bg-light text-text-dark selection:bg-primary-gold selection:text-white">
      <Navbar />
      
      <HeroSection />
      <BookingBar />
      <AboutSection />
      <RoomsSection branches={branches} />
      <GallerySection images={globalGalleryImages} />
      <ContactSection />
      
      <Footer />
    </main>
  );
}
