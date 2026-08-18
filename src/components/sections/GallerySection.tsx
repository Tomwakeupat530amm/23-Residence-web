import React from 'react';

const galleryImages = [
  "/images/gallery-1.jpg",
  "/images/gallery-2.jpg",
  "/images/gallery-3.jpg",
  "/images/gallery-4.jpg",
  "/images/gallery-5.jpg",
  "/images/gallery-6.jpg"
];

export function GallerySection() {
  return (
    <section id="gallery" className="py-24 bg-white">
      <div className="container mx-auto px-6 md:px-12">
        <div className="text-center mb-16">
          <h4 className="text-primary-gold uppercase tracking-[0.2em] text-sm font-semibold mb-4">Không Gian</h4>
          <h2 className="font-heading text-4xl md:text-5xl text-text-dark font-bold mb-6">Thư Viện Ảnh</h2>
          <div className="w-16 h-1 bg-primary-gold mx-auto mb-6"></div>
          <p className="text-muted-foreground max-w-2xl mx-auto font-light">
            Khám phá vẻ đẹp kiến trúc tân cổ điển và những góc không gian tinh tế tại 23 Residence.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {galleryImages.map((img, index) => (
            <div key={index} className="group relative overflow-hidden aspect-[4/3] bg-bg-light cursor-pointer">
              <img 
                src={img} 
                alt={`Gallery ${index + 1}`} 
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
              />
              <div className="absolute inset-0 bg-primary-gold/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500 flex items-center justify-center">
                <div className="w-12 h-12 bg-white/30 backdrop-blur-md rounded-full flex items-center justify-center">
                  <span className="text-white text-2xl font-light">+</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
