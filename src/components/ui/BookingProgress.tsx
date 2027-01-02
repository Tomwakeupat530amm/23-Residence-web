"use client";

import React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check } from 'lucide-react';

export function BookingProgress({ currentStep }: { currentStep: 1 | 2 | 3 }) {
  const t = useTranslations('BookingProgress');
  const locale = useLocale();
  const isEn = locale === 'en';

  const steps = [
    { num: 1, label: t('step1'), shortLabel: isEn ? 'Room' : 'Chọn phòng' },
    { num: 2, label: t('step2'), shortLabel: isEn ? 'Details' : 'Thông tin' },
    { num: 3, label: t('step3'), shortLabel: isEn ? 'Payment' : 'Thanh toán' },
  ];

  return (
    <nav
      aria-label={isEn ? 'Booking progress' : 'Tiến trình đặt phòng'}
      className="w-full py-3 sm:py-5 md:py-6 overflow-x-clip"
    >
      <ol className="container mx-auto px-3 sm:px-4 max-w-4xl flex items-center justify-center">
        {steps.map((step, idx) => {
          const isActive = currentStep === step.num;
          const isCompleted = currentStep > step.num;

          return (
            <React.Fragment key={step.num}>
              <li
                aria-current={isActive ? 'step' : undefined}
                className="flex flex-row items-center gap-1 sm:gap-2.5 md:gap-3 shrink-0"
              >
                <div
                  className={`w-5 h-5 sm:w-10 sm:h-10 md:w-11 md:h-11 shrink-0 rounded-full flex items-center justify-center font-bold text-[10px] sm:text-base md:text-lg transition-colors ${
                    isActive
                      ? 'bg-[#cba858] text-white shadow-sm sm:shadow-lg'
                      : isCompleted
                        ? 'bg-[#cba858]/85 text-white'
                        : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {isCompleted ? (
                    <Check
                      className="w-3 h-3 sm:w-4 sm:h-4 md:w-5 md:h-5"
                      strokeWidth={2.75}
                      aria-hidden="true"
                    />
                  ) : (
                    step.num
                  )}
                </div>
                <span
                  className={`text-[11px] tracking-tight sm:tracking-normal sm:text-sm md:text-base font-semibold whitespace-nowrap leading-none ${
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
              </li>

              {idx < steps.length - 1 && (
                <li
                  aria-hidden="true"
                  className="flex-1 min-w-[12px] sm:max-w-[96px] md:max-w-[120px] h-[2px] mx-1 sm:mx-3 bg-gray-200 relative overflow-hidden rounded-full"
                >
                  {(isCompleted || currentStep > idx + 1) && (
                    <div className="absolute top-0 left-0 h-full bg-[#cba858] w-full animate-in slide-in-from-left duration-500" />
                  )}
                </li>
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
