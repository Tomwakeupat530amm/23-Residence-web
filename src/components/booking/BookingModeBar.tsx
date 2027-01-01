'use client';

import React, { useRef } from 'react';
import { CalendarDays, Clock, Moon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type BookingMode = 'hourly' | 'overnight' | 'daily';

export interface BookingModeBarProps {
  mode: BookingMode;
  onChange: (mode: BookingMode) => void;
  counts?: Partial<Record<BookingMode, number>>;
  className?: string;
  locale?: 'vi' | 'en';
}

interface ModeTabConfig {
  id: BookingMode;
  labelVi: string;
  labelEn: string;
  subLabelVi: string;
  subLabelEn: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const MODE_TABS: readonly ModeTabConfig[] = [
  {
    id: 'hourly',
    labelVi: 'Theo giờ',
    labelEn: 'Hourly',
    subLabelVi: '2h+1 / 4h / Ngày',
    subLabelEn: '2h+1 / 4h / Day',
    icon: Clock,
  },
  {
    id: 'overnight',
    labelVi: 'Qua đêm',
    labelEn: 'Overnight',
    subLabelVi: '22h–10h',
    subLabelEn: '22:00–10:00',
    icon: Moon,
  },
  {
    id: 'daily',
    labelVi: 'Nhiều ngày',
    labelEn: 'Multi-day',
    subLabelVi: '14h–11h',
    subLabelEn: '14:00–11:00',
    icon: CalendarDays,
  },
] as const;

export function BookingModeBar({
  mode,
  onChange,
  counts,
  className,
  locale = 'vi',
}: BookingModeBarProps): React.JSX.Element {
  const isEn = locale === 'en';
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIndex = (index + 1) % MODE_TABS.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + MODE_TABS.length) % MODE_TABS.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = MODE_TABS.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const nextTab = MODE_TABS[nextIndex];
      onChange(nextTab.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      className={cn(
        'w-full min-w-0 overflow-x-auto sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className
      )}
    >
      <div
        role="tablist"
        aria-label={isEn ? 'Booking mode' : 'Hình thức đặt phòng'}
        className="inline-flex min-w-full sm:flex sm:w-full items-stretch gap-1 sm:gap-1.5 rounded-2xl border border-[#e8dfd0] bg-[#FDFBF7] p-1 shadow-[0_1px_2px_rgba(23,19,16,0.04)]"
      >
        {MODE_TABS.map((tab, index) => {
          const Icon = tab.icon;
          const isActive = mode === tab.id;
          const label = isEn ? tab.labelEn : tab.labelVi;
          const subLabel = isEn ? tab.subLabelEn : tab.subLabelVi;
          const count = counts?.[tab.id];
          const hasCount = typeof count === 'number' && Number.isFinite(count);
          const isEmptyCount = hasCount && count <= 0;

          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              title={`${label} (${subLabel})`}
              onClick={() => onChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={cn(
                'group relative flex flex-1 min-w-max sm:min-w-0 min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 sm:px-4 text-left transition-all duration-200 cursor-pointer select-none whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cba858]/70',
                isActive
                  ? 'bg-[#171310] text-[#FDFBF7] shadow-sm ring-1 ring-[#cba858]/40'
                  : 'bg-transparent text-[#171310]/85 hover:bg-[#f4eee3] hover:text-[#171310]'
              )}
            >
              <Icon
                aria-hidden={true}
                className={cn(
                  'h-4 w-4 shrink-0 transition-colors duration-200',
                  isActive
                    ? 'text-[#cba858]'
                    : 'text-[#6e5417]/80 group-hover:text-[#6e5417]'
                )}
              />

              <span className="flex flex-col items-start leading-tight min-w-0">
                <span className="flex items-center gap-1.5 max-w-full text-[13px] sm:text-sm font-semibold tracking-[-0.01em]">
                  <span className="truncate">{label}</span>
                  {hasCount && (
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none transition-colors',
                        isActive
                          ? isEmptyCount
                            ? 'bg-[#FDFBF7]/10 text-[#FDFBF7]/45'
                            : 'bg-[#cba858]/20 text-[#e7ca82]'
                          : isEmptyCount
                            ? 'bg-[#e8dfd0]/60 text-[#171310]/40'
                            : 'bg-[#e8dfd0]/90 text-[#6e5417]'
                      )}
                    >
                      ({count})
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    'max-w-full truncate text-[10px] sm:text-[11px] font-medium tracking-[0.01em] transition-colors',
                    isActive
                      ? 'text-[#FDFBF7]/70'
                      : 'text-[#6e5417]/75 group-hover:text-[#6e5417]'
                  )}
                >
                  {subLabel}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
