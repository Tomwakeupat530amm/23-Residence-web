import React from 'react';
import { Coffee, Map, Clock, Sparkles } from 'lucide-react';

const amenities = [
  {
    icon: <Coffee size={32} />,
    title: "Nhà Hàng & Buffet Sáng",
    description: "Thưởng thức bữa sáng buffet đa dạng với các món ăn Âu - Á được chế biến tinh tế trong không gian nhà hàng sang trọng."
  },
  {
    icon: <Clock size={32} />,
    title: "Lễ Tân 24/7",
    description: "Đội ngũ lễ tân chuyên nghiệp, chu đáo luôn sẵn sàng hỗ trợ quý khách mọi lúc, đảm bảo trải nghiệm lưu trú hoàn hảo nhất."
  },
  {
    icon: <Sparkles size={32} />,
    title: "Dọn Phòng Hàng Ngày",
    description: "Dịch vụ buồng phòng tiêu chuẩn cao cấp, duy trì sự sạch sẽ và ngăn nắp tuyệt đối cho không gian nghỉ ngơi của bạn."
  },
  {
    icon: <Map size={32} />,
    title: "Hỗ Trợ Tour & Xe",
    description: "Cung cấp dịch vụ tư vấn, đặt tour du lịch và xe đưa đón sân bay nhanh chóng, tiện lợi với mức giá ưu đãi."
  }
];

export function AmenitiesSection() {
  return (
    <section id="amenities" className="py-24 bg-bg-dark text-white relative overflow-hidden">
      {/* Background Decorative Pattern */}
      <div className="absolute inset-0 opacity-5" style={{ backgroundImage: 'radial-gradient(#c5a85c 1px, transparent 1px)', backgroundSize: '30px 30px' }}></div>
      
      <div className="container mx-auto px-6 md:px-12 relative z-10">
        <div className="text-center mb-16">
          <h4 className="text-primary-gold uppercase tracking-[0.2em] text-sm font-semibold mb-4">Trải Nghiệm</h4>
          <h2 className="font-heading text-4xl md:text-5xl font-bold mb-6">Dịch Vụ & Tiện Ích</h2>
          <div className="w-16 h-1 bg-primary-gold mx-auto"></div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {amenities.map((amenity, index) => (
            <div 
              key={index} 
              className="group p-8 border border-white/10 hover:border-primary-gold bg-white/5 backdrop-blur-sm transition-all duration-500 text-center hover:-translate-y-2"
            >
              <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-primary-gold/10 flex items-center justify-center text-primary-gold group-hover:bg-primary-gold group-hover:text-white transition-colors duration-500">
                {amenity.icon}
              </div>
              <h3 className="font-heading text-xl font-semibold mb-4">{amenity.title}</h3>
              <p className="text-[#cccccc] text-sm font-light leading-relaxed">
                {amenity.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
