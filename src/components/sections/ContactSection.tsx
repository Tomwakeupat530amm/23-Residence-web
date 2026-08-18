import React from 'react';
import { Send } from 'lucide-react';

export function ContactSection() {
  return (
    <section id="contact" className="py-24 bg-bg-light">
      <div className="container mx-auto px-6 md:px-12">
        <div className="text-center mb-16">
          <h4 className="text-primary-gold uppercase tracking-[0.2em] text-sm font-semibold mb-4">Kết Nối</h4>
          <h2 className="font-heading text-4xl md:text-5xl text-text-dark font-bold mb-6">Liên Hệ Với Chúng Tôi</h2>
          <div className="w-16 h-1 bg-primary-gold mx-auto mb-6"></div>
          <p className="text-muted-foreground max-w-2xl mx-auto font-light">
            Chúng tôi luôn sẵn sàng lắng nghe và hỗ trợ mọi nhu cầu của quý khách để mang đến trải nghiệm tuyệt vời nhất.
          </p>
        </div>

        <div className="flex flex-col lg:flex-row gap-12 bg-white p-8 md:p-12 shadow-xl">
          
          {/* Form Side */}
          <div className="w-full lg:w-1/2">
            <h3 className="font-heading text-2xl font-bold mb-8 text-text-dark">Gửi Tin Nhắn</h3>
            <form className="flex flex-col gap-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-text-dark mb-2">Họ và tên</label>
                  <input type="text" id="name" className="w-full px-4 py-3 bg-bg-light border border-gray-200 focus:outline-none focus:border-primary-gold transition-colors" placeholder="Nguyễn Văn A" />
                </div>
                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-text-dark mb-2">Số điện thoại</label>
                  <input type="tel" id="phone" className="w-full px-4 py-3 bg-bg-light border border-gray-200 focus:outline-none focus:border-primary-gold transition-colors" placeholder="0987 654 321" />
                </div>
              </div>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-text-dark mb-2">Email</label>
                <input type="email" id="email" className="w-full px-4 py-3 bg-bg-light border border-gray-200 focus:outline-none focus:border-primary-gold transition-colors" placeholder="email@example.com" />
              </div>
              <div>
                <label htmlFor="message" className="block text-sm font-medium text-text-dark mb-2">Lời nhắn</label>
                <textarea id="message" rows={4} className="w-full px-4 py-3 bg-bg-light border border-gray-200 focus:outline-none focus:border-primary-gold transition-colors" placeholder="Quý khách cần hỗ trợ gì?"></textarea>
              </div>
              <button type="submit" className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-gradient-to-r from-[#9a7a2e] via-[#c9a84c] to-[#9a7a2e] text-white font-semibold tracking-widest uppercase hover:opacity-90 transition-opacity mt-2">
                <span>Gửi Đi</span>
                <Send size={18} />
              </button>
            </form>
          </div>

          {/* Map Side */}
          <div className="w-full lg:w-1/2 h-[400px] lg:h-auto min-h-[400px] relative">
            <iframe 
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3724.629472605727!2d105.79811467597148!3d21.007486888510862!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3135aca6c764e527%3A0xc6c76403ea1325b!2zMjMgTmcuIDEgUC4gTMOqIFbEg24gVGhpw6ptLCBUaGFuaCBYdcOibiwgSMOgIE7hu5lpLCBWaWV0bmFt!5e0!3m2!1sen!2s!4v1700000000000!5m2!1sen!2s" 
              className="absolute inset-0 w-full h-full border-0" 
              allowFullScreen={true} 
              loading="lazy" 
              referrerPolicy="no-referrer-when-downgrade"
              title="23 Residence Map"
            ></iframe>
          </div>

        </div>
      </div>
    </section>
  );
}
