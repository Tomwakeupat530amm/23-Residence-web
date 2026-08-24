"use client";

import React from 'react';
import { useTranslations } from 'next-intl';

export function BookingProgress({ currentStep }: { currentStep: 1 | 2 | 3 }) {
  const t = useTranslations('BookingProgress');
  
  const steps = [
    { num: 1, label: t('step1') },
    { num: 2, label: t('step2') },
    { num: 3, label: t('step3') },
  ];

  return (
    <div className="w-full py-8">
      <div className="container mx-auto px-4 max-w-4xl flex items-center justify-center">
        {steps.map((step, idx) => {
          const isActive = currentStep === step.num;
          const isCompleted = currentStep > step.num;
          
          return (
            <React.Fragment key={step.num}>
              <div className="flex items-center gap-3">
                <div 
                  className={`w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center font-bold text-lg md:text-xl transition-colors ${
                    isActive ? 'bg-[#cba858] text-white shadow-lg' 
                    : isCompleted ? 'bg-[#cba858]/80 text-white' 
                    : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {step.num}
                </div>
                <span 
                  className={`text-sm md:text-base font-semibold ${
                    isActive ? 'text-text-dark' 
                    : isCompleted ? 'text-text-dark/80' 
                    : 'text-gray-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              
              {idx < steps.length - 1 && (
                <div className="w-8 sm:w-16 md:w-24 h-[2px] mx-2 sm:mx-4 bg-gray-200 relative overflow-hidden rounded-full">
                  {(isCompleted || currentStep > idx + 1) && (
                    <div className="absolute top-0 left-0 h-full bg-[#cba858] w-full animate-in slide-in-from-left duration-500"></div>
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
