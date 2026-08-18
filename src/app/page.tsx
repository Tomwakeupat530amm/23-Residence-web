import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { HeroSection } from '@/components/sections/HeroSection';
import { BookingBar } from '@/components/sections/BookingBar';
import { AboutSection } from '@/components/sections/AboutSection';
import { RoomsSection } from '@/components/sections/RoomsSection';
import { AmenitiesSection } from '@/components/sections/AmenitiesSection';
import { GallerySection } from '@/components/sections/GallerySection';
import { ContactSection } from '@/components/sections/ContactSection';

export default function Home() {
  return (
    <main className="min-h-screen bg-bg-light text-text-dark selection:bg-primary-gold selection:text-white">
      <Navbar />
      
      <HeroSection />
      <BookingBar />
      <AboutSection />
      <RoomsSection />
      <AmenitiesSection />
      <GallerySection />
      <ContactSection />
      
      <Footer />
    </main>
  );
}
