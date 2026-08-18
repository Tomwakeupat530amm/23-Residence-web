import React from 'react';
import Link from 'next/link';
import { MapPin, Phone, Mail, Clock } from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-bg-dark text-[#cccccc] pt-20 pb-8 border-t border-white/10 font-sans">
      <div className="container mx-auto px-6 md:px-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-16">
          
          {/* Column 1: Logo & Intro */}
          <div className="flex flex-col gap-6">
            <img 
              src="/logo.png" 
              alt="23 Residence Logo" 
              className="h-24 w-auto object-contain self-start"
            />
            <p className="text-sm leading-relaxed">
              23 Residence mang đến không gian nghỉ dưỡng tân cổ điển sang trọng và tinh tế giữa lòng thành phố. Trải nghiệm dịch vụ đẳng cấp và tiện nghi vượt trội.
            </p>
            <div className="flex gap-4 mt-2">
              <a href="#" className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center hover:bg-primary-gold hover:border-primary-gold hover:text-white transition-colors duration-300">
                <img src="https://23 Residencehotel.com/wp-content/themes/d-elittehotel/assets/images/facebook-app-symbol.png" alt="Facebook" className="w-4 h-4 invert opacity-70" />
              </a>
              <a href="#" className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center hover:bg-primary-gold hover:border-primary-gold hover:text-white transition-colors duration-300">
                <img src="https://23 Residencehotel.com/wp-content/themes/d-elittehotel/assets/images/tik-tok.png" alt="TikTok" className="w-4 h-4 invert opacity-70" />
              </a>
              <a href="#" className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center hover:bg-primary-gold hover:border-primary-gold hover:text-white transition-colors duration-300">
                <img src="https://23 Residencehotel.com/wp-content/themes/d-elittehotel/assets/images/google.png" alt="Google" className="w-4 h-4 invert opacity-70" />
              </a>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="flex flex-col gap-6">
            <h3 className="text-white font-heading text-xl tracking-wider font-semibold mb-2 relative after:content-[''] after:absolute after:-bottom-2 after:left-0 after:w-12 after:h-[2px] after:bg-primary-gold">
              LIÊN KẾT NHANH
            </h3>
            <ul className="flex flex-col gap-3">
              <li><Link href="#about" className="hover:text-primary-gold transition-colors text-sm">Về chúng tôi</Link></li>
              <li><Link href="#rooms" className="hover:text-primary-gold transition-colors text-sm">Phòng nghỉ</Link></li>
              <li><Link href="#amenities" className="hover:text-primary-gold transition-colors text-sm">Dịch vụ & Tiện ích</Link></li>
              <li><Link href="#gallery" className="hover:text-primary-gold transition-colors text-sm">Thư viện ảnh</Link></li>
              <li><Link href="#contact" className="hover:text-primary-gold transition-colors text-sm">Liên hệ</Link></li>
            </ul>
          </div>

          {/* Column 3: Contact Info */}
          <div className="flex flex-col gap-6">
            <h3 className="text-white font-heading text-xl tracking-wider font-semibold mb-2 relative after:content-[''] after:absolute after:-bottom-2 after:left-0 after:w-12 after:h-[2px] after:bg-primary-gold">
              THÔNG TIN LIÊN HỆ
            </h3>
            <ul className="flex flex-col gap-4">
              <li className="flex items-start gap-3 text-sm">
                <MapPin className="text-primary-gold shrink-0 mt-1" size={18} />
                <span>Số 92, Đào Tấn, Cầu Giấy, Hà Nội</span>
              </li>
              <li className="flex items-center gap-3 text-sm">
                <Phone className="text-primary-gold shrink-0" size={18} />
                <a href="tel:0987654321" className="hover:text-primary-gold transition-colors">0363883051</a>
              </li>
              <li className="flex items-center gap-3 text-sm">
                <Mail className="text-primary-gold shrink-0" size={18} />
                <a href="mailto:info@23 Residencehotel.com" className="hover:text-primary-gold transition-colors">23residence.business@gmail.com</a>
              </li>
              <li className="flex items-center gap-3 text-sm">
                <Clock className="text-primary-gold shrink-0" size={18} />
                <span>Hotline 24/7</span>
              </li>
            </ul>
          </div>

          {/* Column 4: Tripadvisor */}
          <div className="flex flex-col gap-6">
            <h3 className="text-white font-heading text-xl tracking-wider font-semibold mb-2 relative after:content-[''] after:absolute after:-bottom-2 after:left-0 after:w-12 after:h-[2px] after:bg-primary-gold">
              ĐÁNH GIÁ TỪ KHÁCH HÀNG
            </h3>
            <img 
              src="https://static.tacdn.com/img2/brand_refresh/Tripadvisor_lockup_horizontal_registered.png" 
              alt="Tripadvisor" 
              className="w-48 bg-white p-2 rounded-sm"
            />
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="border-t border-white/10 pt-8 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-white/50">
          <p>© {new Date().getFullYear()} 23 Residence. All rights reserved.</p>
          <div className="flex gap-4">
            <Link href="#" className="hover:text-primary-gold transition-colors">Điều khoản sử dụng</Link>
            <Link href="#" className="hover:text-primary-gold transition-colors">Chính sách bảo mật</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
