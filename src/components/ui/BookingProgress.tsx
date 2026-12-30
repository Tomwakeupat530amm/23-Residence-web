"use client";

import React from 'react';
import { useLocale, useTranslations } from 'next-intl';

export function BookingProgress({ currentStep }: { currentStep: 1 | 2 | 3 }) {
  const t = useTranslations('BookingProgress');
  const locale = useLocale();
  const isEn = locale === 'en';

  const steps = [
    { num: 1, label: t('step1'), shortLabel: isEn ? 'Select Room' : 'Chọn phòng' },
    { num: 2, label: t('step2'), shortLabel: isEn ? 'Guest Info' : 'Thông tin' },
    { num: 3, label: t('step3'), shortLabel: isEn ? 'Payment' : 'Thanh toán' },
  ];

  return (
    <div className="w-full py-4 md:py-6">
      <div className="container mx-auto px-4 max-w-4xl flex items-center justify-center">
        {steps.map((step, idx) => {
          const isActive = currentStep === step.num;
          const isCompleted = currentStep > step.num;

          return (
            <React.Fragment key={step.num}>
              <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 md:gap-3 shrink-0">
                <div
                  className={`w-8 h-8 sm:w-10 sm:h-10 md:w-11 md:h-11 shrink-0 rounded-full flex items-center justify-center font-bold text-xs sm:text-base md:text-lg transition-colors ${
                    isActive
                      ? 'bg-[#cba858] text-white shadow-lg'
                      : isCompleted
                        ? 'bg-[#cba858]/80 text-white'
                        : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {step.num}
                </div>
                <span
                  className={`text-[11px] sm:text-sm md:text-base font-semibold whitespace-nowrap leading-tight text-center sm:text-left ${
                    isActive
                      ? 'text-text-dark'
                      : isCompleted
                        ? 'text-text-dark/80'
                        : 'text-gray-400'
                  }`}
                >
                  <span className="sm:hidden">{step.shortLabel}</span>
                  <span className="hidden sm:inline">{step.label}</span>
                </span>
              </div>

              {idx < steps.length - 1 && (
                <div className="flex-1 sm:max-w-[96px] md:max-w-[120px] h-[2px] mx-1.5 sm:mx-3 mb-5 sm:mb-0 bg-gray-200 relative overflow-hidden rounded-full">
                  {(isCompleted || currentStep > idx + 1) && (
                    <div className="absolute top-0 left-0 h-full bg-[#cba858] w-full animate-in slide-in-from-left duration-500" />
                  )}
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
