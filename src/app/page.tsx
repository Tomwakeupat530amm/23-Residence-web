import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { HeroSection } from '@/components/sections/HeroSection';
import { BookingBar } from '@/components/sections/BookingBar';
import { AboutSection } from '@/components/sections/AboutSection';
import { RoomsSection } from '@/components/sections/RoomsSection';
import { GallerySection } from '@/components/sections/GallerySection';
import { ContactSection } from '@/components/sections/ContactSection';
import { prisma } from '@/lib/prisma';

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

  // Map to the Branch format expected by RoomsSection
  const branches = properties.map(p => {
    // Gather all images from all rooms
    const allImages = p.rooms.flatMap(r => r.images).filter(Boolean);
    // Fallback if no images
    const galleryImages = allImages.length > 0 ? allImages : ['/images/rooms/standard.jpg'];
    
    // Calculate min price
    const minPrice = p.rooms.length > 0 
      ? Math.min(...p.rooms.map(r => r.price)).toLocaleString('vi-VN') 
      : 'Đang cập nhật';
      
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
    const maxCapacity = p.rooms.length > 0
      ? `1 - ${Math.max(...p.rooms.map(r => r.capacity))} Khách`
      : 'Đang cập nhật';

    return {
      id: p.slug || p.id,
      name: p.name,
      district: p.address.split(',').pop()?.trim() || 'Hà Nội', // Rough extraction
      address: p.address,
      addressShort: p.name,
      tagline: p.description?.substring(0, 50) || 'Tiện nghi và thoải mái',
      description: p.description || 'Không gian nghỉ dưỡng tuyệt vời giữa lòng thủ đô.',
      image: galleryImages[0],
      galleryImages: galleryImages,
      roomTypes: roomTypes,
      capacity: maxCapacity,
      area: '25 - 50 m²', // Placeholder since room area isn't in DB yet
      badge: 'Cơ sở mới',
      price: minPrice,
      amenitiesList: [
        { name: "Wifi Tốc Độ Cao", icon: "wifi" },
        { name: "Điều Hòa 2 Chiều", icon: "wind" },
        { name: "Smart TV", icon: "tv" },
        { name: "Tự Check-in", icon: "key" },
      ],
      nearby: ["Trung tâm thành phố", "Gần khu ăn uống, mua sắm"]
    };
  });

  return (
    <main className="min-h-screen bg-bg-light text-text-dark selection:bg-primary-gold selection:text-white">
      <Navbar />
      
      <HeroSection />
      <BookingBar />
      <AboutSection />
      <RoomsSection branches={branches} />
      <GallerySection />
      <ContactSection />
      
      <Footer />
    </main>
  );
}
