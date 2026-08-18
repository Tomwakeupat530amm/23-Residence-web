import React from 'react';
import { Maximize, Users, Wifi, Coffee } from 'lucide-react';

const rooms = [
  {
    name: "Superior Room Double",
    image: "/images/room-1.jpg",
    size: "25m²",
    occupancy: "2 Người lớn",
    bed: "1 Giường Đôi"
  },
  {
    name: "Deluxe Room Double",
    image: "/images/room-2.jpg",
    size: "30m²",
    occupancy: "2 Người lớn",
    bed: "1 Giường Đôi Lớn"
  },
  {
    name: "Family Room",
    image: "/images/room-3.jpg",
    size: "45m²",
    occupancy: "4 Người lớn",
    bed: "2 Giường Đôi"
  },
  {
    name: "Suite Room King Bed",
    image: "/images/room-4.jpg",
    size: "50m²",
    occupancy: "2 Người lớn",
    bed: "1 Giường King"
  }
];

export function RoomsSection() {
  return (
    <section id="rooms" className="py-24 bg-white">
      <div className="container mx-auto px-6 md:px-12">
        <div className="text-center mb-16">
          <h4 className="text-primary-gold uppercase tracking-[0.2em] text-sm font-semibold mb-4">Lưu Trú</h4>
          <h2 className="font-heading text-4xl md:text-5xl text-text-dark font-bold mb-6">Phòng Nghỉ & Suite</h2>
          <div className="w-16 h-1 bg-primary-gold mx-auto mb-6"></div>
          <p className="text-muted-foreground max-w-2xl mx-auto font-light">
            Tận hưởng không gian nghỉ dưỡng sang trọng với đầy đủ tiện nghi, thiết kế tinh tế và tầm nhìn tuyệt đẹp.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {rooms.map((room, index) => (
            <div key={index} className="group relative bg-bg-light overflow-hidden shadow-sm hover:shadow-xl transition-all duration-500">
              {/* Image Container */}
              <div className="relative h-64 md:h-80 overflow-hidden">
                <img 
                  src={room.image} 
                  alt={room.name} 
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                />
                {/* Overlay */}
                <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition-colors duration-500"></div>
              </div>

              {/* Content */}
              <div className="p-8 relative bg-white -mt-10 mx-6 shadow-lg z-10 transition-transform duration-500 group-hover:-translate-y-4">
                <h3 className="font-heading text-2xl text-text-dark font-bold mb-4">{room.name}</h3>
                
                <div className="grid grid-cols-2 gap-4 mb-6 text-sm text-muted-foreground font-light">
                  <div className="flex items-center gap-2">
                    <Maximize size={16} className="text-primary-gold" />
                    <span>{room.size}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users size={16} className="text-primary-gold" />
                    <span>{room.occupancy}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Wifi size={16} className="text-primary-gold" />
                    <span>Wifi Miễn Phí</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Coffee size={16} className="text-primary-gold" />
                    <span>Free Minibar</span>
                  </div>
                </div>

                <div className="border-t border-gray-100 pt-6 flex justify-between items-center">
                  <p className="text-xs text-muted-foreground">{room.bed}</p>
                  <a href="#" className="text-sm font-semibold text-primary-gold uppercase tracking-wider hover:text-text-dark transition-colors">
                    Chi Tiết →
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
