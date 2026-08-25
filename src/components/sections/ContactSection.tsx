"use client";

import React, { useState, useTransition } from 'react';
import { Send, CheckCircle2, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { submitContactForm } from '@/app/actions/contact';

export function ContactSection() {
  const t = useTranslations('Contact');
  const [isPending, startTransition] = useTransition();
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      const result = await submitContactForm(formData);
      if (result.success) {
        setSuccess(true);
      } else {
        setError(result.error || "Đã xảy ra lỗi");
      }
    });
  };

  return (
    <section id="contact" className="py-24 bg-bg-light">
      <div className="container mx-auto px-6 md:px-12">
        <div className="text-center mb-16">
          <h4 className="text-primary-gold uppercase tracking-[0.2em] text-sm font-semibold mb-4">{t('subtitle')}</h4>
          <h2 className="font-heading text-4xl md:text-5xl text-text-dark font-bold mb-6">{t('title')}</h2>
          <div className="w-16 h-1 bg-primary-gold mx-auto mb-6"></div>
          <p className="text-muted-foreground max-w-2xl mx-auto font-light">
            {t('desc')}
          </p>
        </div>

        <div className="flex flex-col lg:flex-row gap-12 bg-white p-8 md:p-12 shadow-xl">
          
          {/* Form Side */}
          <div className="w-full lg:w-1/2">
            <h3 className="font-heading text-2xl font-bold mb-8 text-text-dark">{t('formTitle')}</h3>
            
            {success ? (
              <div className="flex flex-col items-center justify-center p-8 bg-green-50 border border-green-200 rounded-lg text-center gap-4 h-full min-h-[350px]">
                <CheckCircle2 size={56} className="text-green-500" />
                <h4 className="font-bold text-2xl text-green-700">Gửi thành công!</h4>
                <p className="text-green-600 text-lg">Cảm ơn bạn! Lời nhắn đã được gửi thành công, 23 Residence sẽ liên hệ lại sớm nhất.</p>
                <button 
                  onClick={() => setSuccess(false)} 
                  className="mt-6 px-6 py-3 border border-green-500 text-green-600 font-semibold hover:bg-green-100 transition-colors uppercase tracking-wider text-sm"
                >
                  Gửi tin nhắn khác
                </button>
              </div>
            ) : (
              <form action={handleSubmit} className="flex flex-col gap-6">
                {error && (
                  <div className="p-4 bg-red-50 text-red-600 border border-red-200 text-sm rounded-md">
                    {error}
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label htmlFor="name" className="block text-sm font-medium text-text-dark mb-2">{t('name')} *</label>
                    <input type="text" id="name" name="name" required disabled={isPending} className="w-full px-4 py-3 bg-bg-light border border-gray-200 focus:outline-none focus:border-primary-gold transition-colors disabled:opacity-50" placeholder={t('placeholders.name')} />
                  </div>
                  <div>
                    <label htmlFor="phone" className="block text-sm font-medium text-text-dark mb-2">{t('phone')}</label>
                    <input type="tel" id="phone" name="phone" disabled={isPending} className="w-full px-4 py-3 bg-bg-light border border-gray-200 focus:outline-none focus:border-primary-gold transition-colors disabled:opacity-50" placeholder={t('placeholders.phone')} />
                  </div>
                </div>
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-text-dark mb-2">{t('email')} *</label>
                  <input type="email" id="email" name="email" required disabled={isPending} className="w-full px-4 py-3 bg-bg-light border border-gray-200 focus:outline-none focus:border-primary-gold transition-colors disabled:opacity-50" placeholder={t('placeholders.email')} />
                </div>
                <div>
                  <label htmlFor="message" className="block text-sm font-medium text-text-dark mb-2">{t('message')} *</label>
                  <textarea id="message" name="message" required rows={4} disabled={isPending} className="w-full px-4 py-3 bg-bg-light border border-gray-200 focus:outline-none focus:border-primary-gold transition-colors disabled:opacity-50" placeholder={t('placeholders.message')}></textarea>
                </div>
                <button type="submit" disabled={isPending} className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-gradient-to-r from-[#9a7a2e] via-[#c9a84c] to-[#9a7a2e] text-white font-semibold tracking-widest uppercase hover:opacity-90 transition-opacity mt-2 disabled:opacity-70">
                  {isPending ? (
                    <>
                      <span>Đang gửi...</span>
                      <Loader2 size={18} className="animate-spin" />
                    </>
                  ) : (
                    <>
                      <span>{t('send')}</span>
                      <Send size={18} />
                    </>
                  )}
                </button>
              </form>
            )}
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
