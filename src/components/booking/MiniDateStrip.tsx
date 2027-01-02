'use client';

import React, { type JSX } from 'react';
import { Calendar } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MiniDateStripDay {
  dateStr: string; // "YYYY-MM-DD"
  isFree: boolean; // room free for DAILY night starting this date
  isWeekend: boolean;
  isPast: boolean;
  price?: number | null;
}

export interface MiniDateStripProps {
  days: MiniDateStripDay[]; // typically 10–14 days starting from anchor date
  selectedCheckIn: string; // "YYYY-MM-DD"
  selectedCheckOut: string; // "YYYY-MM-DD" (exclusive end date)
  onSelectDate?: (dateStr: string) => void;
  className?: string;
}

const WEEKDAY_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

function parseDateMeta(dateStr: string): {
  weekdayLabel: string;
  dayMonthLabel: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    return { weekdayLabel: '', dayMonthLabel: dateStr };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const weekdayLabel = WEEKDAY_VI[utcDate.getUTCDay()] ?? '';
  const dayMonthLabel = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
  return { weekdayLabel, dayMonthLabel };
}

function formatCompactPrice(price: number): string {
  if (price >= 1_000_000) {
    const millions = price / 1_000_000;
    const formatted =
      price % 1_000_000 === 0
        ? String(millions)
        : price % 100_000 === 0
          ? millions.toFixed(1)
          : millions.toFixed(2);
    return `${formatted.replace('.', ',')}tr`;
  }
  if (price >= 1_000) {
    return `${Math.round(price / 1_000)}k`;
  }
  return `${Math.round(price)}₫`;
}

function isNightSelected(
  dateStr: string,
  selectedCheckIn: string,
  selectedCheckOut: string
): boolean {
  if (!selectedCheckIn) return false;
  if (selectedCheckOut && selectedCheckOut > selectedCheckIn) {
    return dateStr >= selectedCheckIn && dateStr < selectedCheckOut;
  }
  return dateStr === selectedCheckIn;
}

export function MiniDateStrip({
  days,
  selectedCheckIn,
  selectedCheckOut,
  onSelectDate,
  className,
}: MiniDateStripProps): JSX.Element {
  return (
    <div className={cn('w-full min-w-0 space-y-2', className)}>
      {/* Inline summary & compact legend */}
      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#3a3026]">
          <Calendar
            className="h-3.5 w-3.5 shrink-0 text-[#cba858]"
            aria-hidden="true"
          />
          Lịch phòng theo ngày
        </span>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-medium text-[#6b5a46]">
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-[#FDFBF7] border border-[#c8ba9f]"
            />
            Trống
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-[#FBF2D8] border border-[#cba858]"
            />
            Cuối tuần
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-[#171310] ring-1 ring-[#cba858]"
            />
            Đang chọn
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-[#DDD4C6] border border-[#b8aa96]"
            />
            Đã kín
          </span>
        </div>
      </div>

      {/* Horizontal scrollable single-row strip */}
      {days.length === 0 ? (
        <div className="rounded-xl border border-[#e8dfd0] bg-[#FDFBF7] px-3 py-3 text-center text-xs text-[#7b6b58]">
          Chưa có dữ liệu lịch theo ngày
        </div>
      ) : (
        <div
          role="group"
          aria-label="Lịch phòng trống theo ngày"
          className="flex items-stretch gap-1.5 overflow-x-auto pt-0.5 pb-1.5 pr-2 scroll-px-1 snap-x snap-proximity overscroll-x-contain [-webkit-overflow-scrolling:touch] touch-manipulation [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {days.map((day) => {
            const { weekdayLabel, dayMonthLabel } = parseDateMeta(day.dateStr);
            const selected =
              !day.isPast &&
              isNightSelected(day.dateStr, selectedCheckIn, selectedCheckOut);
            const isBusy = !day.isPast && !day.isFree;
            const isClickable =
              !day.isPast && day.isFree && Boolean(onSelectDate);

            const statusText = day.isPast
              ? 'Đã qua'
              : isBusy
                ? 'Đã kín'
                : selected
                  ? 'Đang chọn'
                  : 'Còn trống';

            const priceLabel =
              day.price != null && day.price > 0
                ? formatCompactPrice(day.price)
                : null;

            return (
              <button
                key={day.dateStr}
                type="button"
                disabled={!isClickable}
                aria-pressed={selected}
                aria-label={`${weekdayLabel} ${dayMonthLabel}, ${statusText}${priceLabel && !isBusy && !day.isPast ? `, ${priceLabel}` : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isClickable) {
                    onSelectDate?.(day.dateStr);
                  }
                }}
                className={cn(
                  'relative flex min-h-[58px] sm:min-h-[62px] min-w-[54px] sm:min-w-[60px] shrink-0 snap-start flex-col items-center justify-between rounded-xl border px-1.5 py-1.5 text-center select-none touch-manipulation transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#cba858]',
                  day.isPast &&
                    'bg-[#F4EFE6]/70 border-[#e8dfd0]/70 text-[#8a7a67]/55 opacity-50 cursor-not-allowed',
                  selected &&
                    day.isFree &&
                    'bg-[#171310] border-[#cba858] text-[#FDFBF7] ring-1 ring-inset ring-[#cba858]/80 shadow-xs',
                  selected &&
                    isBusy &&
                    'bg-[#FBECEB] border-red-400 text-[#8a2c24] ring-1 ring-inset ring-red-400/50 bg-[repeating-linear-gradient(-45deg,rgba(185,28,28,0.08),rgba(185,28,28,0.08)_4px,transparent_4px,transparent_8px)] cursor-not-allowed',
                  !selected &&
                    isBusy &&
                    'bg-[#E8E1D6] border-[#c4b7a4] text-[#52463a] bg-[repeating-linear-gradient(-45deg,rgba(23,19,16,0.06),rgba(23,19,16,0.06)_4px,transparent_4px,transparent_8px)] cursor-not-allowed',
                  !selected &&
                    !day.isPast &&
                    day.isFree &&
                    (day.isWeekend
                      ? 'bg-[#FBF2D8] border-[#cba858] text-[#171310]'
                      : 'bg-[#FDFBF7] border-[#e2d7c5] text-[#171310]'),
                  isClickable &&
                    (selected
                      ? 'cursor-pointer hover:bg-[#241d18] active:scale-[0.96]'
                      : 'cursor-pointer hover:border-[#cba858] hover:bg-[#cba858]/15 active:scale-[0.96]')
                )}
              >
                {/* Weekend dot cue */}
                {day.isWeekend && !day.isPast && !isBusy && !selected && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[#cba858]"
                  />
                )}

                {/* Day of week */}
                <span
                  className={cn(
                    'text-[10px] font-semibold leading-none tracking-wide',
                    day.isPast && 'text-[#8a7a67]/60',
                    selected && day.isFree && 'text-[#e6c88a]',
                    selected && isBusy && 'text-[#9b2c2c]',
                    !selected && isBusy && 'text-[#5e5143]',
                    !selected &&
                      !day.isPast &&
                      day.isFree &&
                      (day.isWeekend ? 'text-[#7a5810]' : 'text-[#6e5d4a]')
                  )}
                >
                  {weekdayLabel}
                </span>

                {/* DD/MM */}
                <span
                  className={cn(
                    'text-xs font-bold leading-tight tabular-nums',
                    day.isPast && 'text-[#8a7a67]/65',
                    selected && day.isFree && 'text-[#FDFBF7]',
                    selected && isBusy && 'text-[#8a2c24] line-through',
                    !selected && isBusy && 'text-[#52463a] line-through',
                    !selected && !day.isPast && day.isFree && 'text-[#171310]'
                  )}
                >
                  {dayMonthLabel}
                </span>

                {/* Tiny price or Kín indicator */}
                {day.isPast ? (
                  <span className="text-[10px] font-medium leading-none text-[#8a7a67]/60">
                    —
                  </span>
                ) : isBusy ? (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[9px] font-semibold leading-none',
                      selected
                        ? 'bg-red-600/15 text-red-800'
                        : 'bg-[#171310]/12 text-[#3f352b]'
                    )}
                  >
                    Kín
                  </span>
                ) : (
                  <span
                    className={cn(
                      'max-w-full truncate text-[10px] font-semibold leading-none tabular-nums',
                      selected ? 'text-[#e6c88a]' : 'text-[#6e5013]'
                    )}
                  >
                    {priceLabel ?? 'Trống'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
