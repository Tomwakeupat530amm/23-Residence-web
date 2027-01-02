'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { getVietnamTodayStr } from '@/lib/booking';
import { cn } from '@/lib/utils';

export interface CalendarDaySummary {
  availableRoomCount: number;
  totalRooms: number;
  minDailyPrice: number | null;
  isWeekend: boolean;
  isPast: boolean;
  freeRoomIds?: string[];
}

export interface DateRangePriceCalendarProps {
  open: boolean;
  onClose: () => void;
  checkInDate: string; // "YYYY-MM-DD" (VN)
  checkOutDate: string; // "YYYY-MM-DD" (VN), > checkInDate
  onSelectRange: (checkInDate: string, checkOutDate: string) => void;
  dates: Record<string, CalendarDaySummary>;
  weekendDays?: number[]; // default [5, 6, 0]
  losDiscount3NightsPct?: number;
  losDiscount7NightsPct?: number;
  loading?: boolean;
  onMonthChange?: (startMonth: string) => void; // "YYYY-MM"
  inline?: boolean; // if true, render directly instead of modal/bottom-sheet
  locale?: 'vi' | 'en';
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const DEFAULT_WEEKEND_DAYS = [5, 6, 0];

// Monday-first column headers
const VI_WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
const EN_WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

// JS getUTCDay() order (0 = Sun .. 6 = Sat)
const VI_DOW_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;
const EN_DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const EN_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function parseDateParts(dateStr: string): { y: number; m: number; d: number } | null {
  if (!DATE_RE.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  if (
    utc.getUTCFullYear() !== y ||
    utc.getUTCMonth() !== m - 1 ||
    utc.getUTCDate() !== d
  ) {
    return null;
  }
  return { y, m, d };
}

function formatDateFromParts(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function addDaysUTC(dateStr: string, days: number): string {
  const parts = parseDateParts(dateStr);
  if (!parts) return dateStr;
  const utc = new Date(Date.UTC(parts.y, parts.m - 1, parts.d + days));
  return formatDateFromParts(
    utc.getUTCFullYear(),
    utc.getUTCMonth() + 1,
    utc.getUTCDate()
  );
}

function diffNightsUTC(startStr: string, endStr: string): number {
  const s = parseDateParts(startStr);
  const e = parseDateParts(endStr);
  if (!s || !e) return 0;
  const ms =
    Date.UTC(e.y, e.m - 1, e.d) - Date.UTC(s.y, s.m - 1, s.d);
  return Math.round(ms / 86_400_000);
}

function getDayOfWeekUTC(dateStr: string): number {
  const parts = parseDateParts(dateStr);
  if (!parts) return 0;
  return new Date(Date.UTC(parts.y, parts.m - 1, parts.d)).getUTCDay();
}

function toMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

function addMonthsKey(monthKey: string, delta: number): string {
  if (!MONTH_RE.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${String(utc.getUTCFullYear()).padStart(4, '0')}-${String(utc.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthTitle(monthKey: string, isEn: boolean): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (isEn) {
    return `${EN_MONTH_NAMES[(m - 1) % 12]} ${y}`;
  }
  return `Tháng ${m}, ${y}`;
}

function formatShortVNDate(dateStr: string, isEn: boolean): string {
  const parts = parseDateParts(dateStr);
  if (!parts) return dateStr;
  const dow = new Date(Date.UTC(parts.y, parts.m - 1, parts.d)).getUTCDay();
  const dowLabel = isEn ? EN_DOW_SHORT[dow] : VI_DOW_SHORT[dow];
  const dd = String(parts.d).padStart(2, '0');
  const mm = String(parts.m).padStart(2, '0');
  return `${dowLabel} ${dd}/${mm}`;
}

function formatCompactPrice(price: number): string {
  if (price >= 1_000_000) {
    const millions = price / 1_000_000;
    if (price % 1_000_000 === 0) return `${millions.toFixed(0)}tr`;
    if (price % 100_000 === 0) return `${millions.toFixed(1)}tr`;
    return `${millions.toFixed(2).replace(/0$/, '')}tr`;
  }
  return `${Math.round(price / 1000)}k`;
}

function getUpcomingWeekendRange(todayVN: string): { checkIn: string; checkOut: string } {
  const dow = getDayOfWeekUTC(todayVN);
  // Upcoming Friday (0..6 days ahead; if today is Friday -> 0, Sat -> 6, Sun -> 5)
  const daysToFri = (5 - dow + 7) % 7;
  const friday = addDaysUTC(todayVN, daysToFri);
  const sunday = addDaysUTC(friday, 2);
  return { checkIn: friday, checkOut: sunday };
}

interface MonthCell {
  dateStr: string | null;
  dayNum: number | null;
}

function buildMonthCells(monthKey: string): MonthCell[] {
  const [y, m] = monthKey.split('-').map(Number);
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  // Monday-first leading blanks: Mon(1)->0, Tue(2)->1, ..., Sat(6)->5, Sun(0)->6
  const leadingBlanks = (firstDow + 6) % 7;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

  const cells: MonthCell[] = [];
  for (let i = 0; i < leadingBlanks; i++) {
    cells.push({ dateStr: null, dayNum: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      dateStr: formatDateFromParts(y, m, d),
      dayNum: d,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dateStr: null, dayNum: null });
  }
  return cells;
}

function resolveInitialDraft(
  checkInDate: string,
  checkOutDate: string,
  todayVN: string
): { checkIn: string; checkOut: string } {
  const safeCheckIn =
    parseDateParts(checkInDate) && checkInDate >= todayVN ? checkInDate : todayVN;
  const safeCheckOut =
    parseDateParts(checkOutDate) && checkOutDate > safeCheckIn
      ? checkOutDate
      : addDaysUTC(safeCheckIn, 1);
  return { checkIn: safeCheckIn, checkOut: safeCheckOut };
}

export function DateRangePriceCalendar({
  open,
  onClose,
  checkInDate,
  checkOutDate,
  onSelectRange,
  dates,
  weekendDays = DEFAULT_WEEKEND_DAYS,
  losDiscount3NightsPct = 0,
  losDiscount7NightsPct = 0,
  loading = false,
  onMonthChange,
  inline = false,
  locale = 'vi',
}: DateRangePriceCalendarProps): React.JSX.Element | null {
  const isEn = locale === 'en';
  const todayVN = getVietnamTodayStr();
  const currentMonthKey = toMonthKey(todayVN);

  const initialDraft = resolveInitialDraft(checkInDate, checkOutDate, todayVN);
  const [draftCheckIn, setDraftCheckIn] = useState<string | null>(initialDraft.checkIn);
  const [draftCheckOut, setDraftCheckOut] = useState<string | null>(initialDraft.checkOut);
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const [baseMonth, setBaseMonth] = useState<string>(() => {
    const targetMonth = toMonthKey(initialDraft.checkIn);
    return targetMonth < currentMonthKey ? currentMonthKey : targetMonth;
  });

  // Sync draft state when opening or when external range props change
  const syncKey = `${open ? '1' : '0'}|${checkInDate}|${checkOutDate}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  if (syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    if (open) {
      const next = resolveInitialDraft(checkInDate, checkOutDate, todayVN);
      setDraftCheckIn(next.checkIn);
      setDraftCheckOut(next.checkOut);
      setHoverDate(null);
      const nextMonth = toMonthKey(next.checkIn);
      setBaseMonth(nextMonth < currentMonthKey ? currentMonthKey : nextMonth);
    }
  }

  // Close on Escape and lock body scroll for modal/bottom-sheet mode
  useEffect(() => {
    if (!open || inline) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, inline, onClose]);

  const displayedMonths = useMemo(
    () => [baseMonth, addMonthsKey(baseMonth, 1)] as const,
    [baseMonth]
  );

  // Determine the first sold-out night strictly after draftCheckIn while picking check-out.
  // Every night strictly before it is free, so that exact date is valid as a check-out morning!
  const firstBlockedAfterCheckIn = useMemo<string | null>(() => {
    if (!draftCheckIn || draftCheckOut) return null;
    for (let i = 1; i <= 120; i++) {
      const candidate = addDaysUTC(draftCheckIn, i);
      const summary = dates[candidate];
      if (summary && (summary.isPast || summary.availableRoomCount === 0)) {
        return candidate;
      }
    }
    return null;
  }, [draftCheckIn, draftCheckOut, dates]);

  const isDayPast = (dateStr: string): boolean => {
    const summary = dates[dateStr];
    return dateStr < todayVN || Boolean(summary?.isPast);
  };

  const isDaySoldOut = (dateStr: string): boolean => {
    const summary = dates[dateStr];
    return summary !== undefined && summary.availableRoomCount === 0;
  };

  const hasBlockedNightInRange = (startStr: string, endStr: string): boolean => {
    const nights = diffNightsUTC(startStr, endStr);
    if (nights <= 0) return true;
    for (let i = 0; i < nights; i++) {
      const nightStr = addDaysUTC(startStr, i);
      if (isDayPast(nightStr) || isDaySoldOut(nightStr)) {
        return true;
      }
    }
    return false;
  };

  const isValidCheckoutOnlyDay = (dateStr: string): boolean => {
    if (!draftCheckIn || draftCheckOut) return false;
    if (dateStr <= draftCheckIn) return false;
    if (!isDaySoldOut(dateStr) || isDayPast(dateStr)) return false;
    return firstBlockedAfterCheckIn === dateStr;
  };

  const handleDayClick = (dateStr: string) => {
    if (isDayPast(dateStr)) return;

    const pickingCheckOut = draftCheckIn !== null && draftCheckOut === null;
    const soldOut = isDaySoldOut(dateStr);

    if (!pickingCheckOut) {
      // Starting a new selection: check-in night must not be sold out
      if (soldOut) return;
      setDraftCheckIn(dateStr);
      setDraftCheckOut(null);
      setHoverDate(null);
      return;
    }

    // Currently picking check-out date
    if (dateStr <= draftCheckIn) {
      if (soldOut) return;
      setDraftCheckIn(dateStr);
      setDraftCheckOut(null);
      setHoverDate(null);
      return;
    }

    // Check whether all nights in [draftCheckIn, dateStr) are open
    if (!hasBlockedNightInRange(draftCheckIn, dateStr)) {
      setDraftCheckOut(dateStr);
      setHoverDate(null);
      return;
    }

    // Blocked night between draftCheckIn and dateStr:
    // If clicked day itself is free, restart selection from clicked day
    if (!soldOut) {
      setDraftCheckIn(dateStr);
      setDraftCheckOut(null);
      setHoverDate(null);
    }
  };

  const navigateMonths = (delta: number) => {
    const nextMonth = addMonthsKey(baseMonth, delta);
    if (nextMonth < currentMonthKey) return;
    setBaseMonth(nextMonth);
    onMonthChange?.(nextMonth);
  };

  const applyQuickRange = (nextCheckIn: string, nextCheckOut: string) => {
    if (hasBlockedNightInRange(nextCheckIn, nextCheckOut)) return;
    setDraftCheckIn(nextCheckIn);
    setDraftCheckOut(nextCheckOut);
    setHoverDate(null);
    const targetMonth = toMonthKey(nextCheckIn);
    const clampedMonth = targetMonth < currentMonthKey ? currentMonthKey : targetMonth;
    if (clampedMonth !== baseMonth && clampedMonth !== displayedMonths[1]) {
      setBaseMonth(clampedMonth);
      onMonthChange?.(clampedMonth);
    }
  };

  if (!open) return null;

  const quickAnchor =
    draftCheckIn && draftCheckIn >= todayVN ? draftCheckIn : todayVN;
  const weekendRange = getUpcomingWeekendRange(todayVN);

  const quickChips = [
    {
      id: '1n',
      label: isEn ? '1 night' : '1 đêm',
      checkIn: quickAnchor,
      checkOut: addDaysUTC(quickAnchor, 1),
    },
    {
      id: '2n',
      label: isEn ? '2 nights' : '2 đêm',
      checkIn: quickAnchor,
      checkOut: addDaysUTC(quickAnchor, 2),
    },
    {
      id: 'weekend',
      label: isEn ? 'This weekend' : 'Cuối tuần này',
      checkIn: weekendRange.checkIn,
      checkOut: weekendRange.checkOut,
    },
    {
      id: '3n',
      label: isEn ? '3 nights' : '3 đêm',
      checkIn: quickAnchor,
      checkOut: addDaysUTC(quickAnchor, 3),
    },
    {
      id: '7n',
      label: isEn ? '1 week' : '1 tuần',
      checkIn: quickAnchor,
      checkOut: addDaysUTC(quickAnchor, 7),
    },
  ] as const;

  const previewEndDate =
    draftCheckIn &&
    !draftCheckOut &&
    hoverDate &&
    hoverDate > draftCheckIn &&
    !hasBlockedNightInRange(draftCheckIn, hoverDate)
      ? hoverDate
      : null;

  const effectiveEnd = draftCheckOut ?? previewEndDate;
  const selectedNights =
    draftCheckIn && draftCheckOut ? diffNightsUTC(draftCheckIn, draftCheckOut) : 0;

  const activeLosDiscountPct =
    selectedNights >= 7 && losDiscount7NightsPct > 0
      ? losDiscount7NightsPct
      : selectedNights >= 3 && losDiscount3NightsPct > 0
        ? losDiscount3NightsPct
        : 0;

  const canGoPrev = baseMonth > currentMonthKey;
  const canApply = Boolean(draftCheckIn && draftCheckOut && selectedNights >= 1);

  const handleApply = () => {
    if (!draftCheckIn || !draftCheckOut || selectedNights < 1) return;
    onSelectRange(draftCheckIn, draftCheckOut);
    onClose();
  };

  const weekdayHeaders = isEn ? EN_WEEKDAY_HEADERS : VI_WEEKDAY_HEADERS;

  const content = (
    <div
      className={cn(
        'flex flex-col bg-[#FDFBF7] text-[#171310] overflow-x-clip',
        inline
          ? 'w-full rounded-2xl border border-[#e8dfd0] shadow-sm overflow-hidden'
          : 'w-full max-h-[92dvh] md:max-h-[88dvh] md:max-w-[740px] rounded-t-3xl md:rounded-2xl border-t md:border border-[#e8dfd0] shadow-2xl overflow-hidden'
      )}
      role={inline ? undefined : 'dialog'}
      aria-modal={inline ? undefined : true}
      aria-label={isEn ? 'Select stay dates' : 'Chọn ngày lưu trú'}
    >
      {/* Mobile Bottom-Sheet Drag Pill */}
      {!inline && (
        <div className="flex justify-center pt-2.5 pb-1 md:hidden shrink-0">
          <span className="h-1 w-10 rounded-full bg-[#d6cab7]" aria-hidden="true" />
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-6 md:py-4 border-b border-[#e8dfd0] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#171310] text-[#cba858]">
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-[#171310] truncate">
              {isEn ? 'Select check-in & check-out' : 'Chọn ngày nhận – trả phòng'}
            </h2>
            <p className="text-[11px] sm:text-xs text-[#6e5417] truncate">
              {draftCheckIn && !draftCheckOut
                ? isEn
                  ? 'Now pick your check-out date'
                  : 'Chọn ngày trả phòng để hoàn tất'
                : isEn
                  ? 'Lowest nightly rates shown per date'
                  : 'Hiển thị giá đêm thấp nhất theo từng ngày'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {loading && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f4eee3] px-2.5 py-1 text-[11px] font-medium text-[#6e5417]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span className="hidden sm:inline">
                {isEn ? 'Updating...' : 'Đang tải giá...'}
              </span>
            </span>
          )}
          {!inline && (
            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close calendar' : 'Đóng lịch'}
              className="flex h-11 w-11 items-center justify-center rounded-full text-[#171310]/70 hover:bg-[#f4eee3] hover:text-[#171310] active:scale-95 touch-manipulation transition-all cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Quick-Select Chips */}
      <div className="relative py-2.5 border-b border-[#e8dfd0]/80 bg-[#FAF6EE] shrink-0">
        <div className="flex items-center gap-2 overflow-x-auto pl-4 pr-8 md:px-6 snap-x snap-proximity overscroll-x-contain [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {quickChips.map((chip) => {
            const isChipActive =
              draftCheckIn === chip.checkIn && draftCheckOut === chip.checkOut;
            const isChipBlocked = hasBlockedNightInRange(
              chip.checkIn,
              chip.checkOut
            );
            return (
              <button
                key={chip.id}
                type="button"
                disabled={isChipBlocked}
                onClick={() => applyQuickRange(chip.checkIn, chip.checkOut)}
                className={cn(
                  'inline-flex min-h-[40px] sm:min-h-[38px] shrink-0 snap-start items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap touch-manipulation',
                  isChipBlocked
                    ? 'border-[#e8dfd0] bg-[#FAF6EE] text-[#171310]/35 cursor-not-allowed'
                    : isChipActive
                      ? 'border-[#171310] bg-[#171310] text-[#FDFBF7] shadow-xs active:scale-[0.97] cursor-pointer'
                      : 'border-[#e8dfd0] bg-white text-[#171310]/85 hover:border-[#cba858] hover:text-[#6e5417] active:scale-[0.97] cursor-pointer'
                )}
              >
                {chip.id === 'weekend' && (
                  <Sparkles
                    className={cn(
                      'h-3 w-3 shrink-0',
                      isChipBlocked ? 'text-[#cba858]/40' : 'text-[#cba858]'
                    )}
                    aria-hidden="true"
                  />
                )}
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#FAF6EE] via-[#FAF6EE]/80 to-transparent md:hidden"
        />
      </div>

      {/* Month Navigation Bar */}
      <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-1 sm:px-4 md:px-6 shrink-0">
        <button
          type="button"
          onClick={() => navigateMonths(-1)}
          disabled={!canGoPrev}
          aria-label={isEn ? 'Previous month' : 'Tháng trước'}
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#e8dfd0] bg-white touch-manipulation transition-all',
            canGoPrev
              ? 'text-[#171310] hover:border-[#cba858] hover:bg-[#FAF6EE] active:scale-95 cursor-pointer'
              : 'text-[#171310]/25 bg-[#FAF6EE]/60 cursor-not-allowed'
          )}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 sm:gap-x-4 min-w-0 text-[10px] sm:text-[11px] text-[#6e5417]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#cba858]" aria-hidden="true" />
            <span>{isEn ? 'Weekend' : 'Cuối tuần'}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#171310]" aria-hidden="true" />
            <span>{isEn ? 'Selected' : 'Đang chọn'}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[#171310]/60">
            <span className="line-through">12</span>
            <span>{isEn ? 'Sold out' : 'Hết phòng'}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => navigateMonths(1)}
          aria-label={isEn ? 'Next month' : 'Tháng sau'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#e8dfd0] bg-white text-[#171310] hover:border-[#cba858] hover:bg-[#FAF6EE] active:scale-95 touch-manipulation transition-all cursor-pointer"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Scrollable 2-Month Grid */}
      <div
        className={cn(
          'px-2.5 sm:px-4 pb-4 pt-2 md:px-6 md:pb-5',
          !inline &&
            'flex-1 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]'
        )}
        onMouseLeave={() => setHoverDate(null)}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
          {displayedMonths.map((monthKey) => {
            const cells = buildMonthCells(monthKey);
            return (
              <div key={monthKey} className="min-w-0">
                <h3 className="text-center text-sm font-semibold tracking-[0.02em] text-[#171310] mb-2.5">
                  {formatMonthTitle(monthKey, isEn)}
                </h3>

                {/* Weekday Column Headers */}
                <div className="grid grid-cols-7 mb-1">
                  {weekdayHeaders.map((dayLabel, colIdx) => {
                    // Fri=4, Sat=5, Sun=6 in Mon-first order
                    const dowForCol = (colIdx + 1) % 7;
                    const isWeekendCol = weekendDays.includes(dowForCol);
                    return (
                      <div
                        key={dayLabel}
                        className={cn(
                          'py-1 text-center text-[11px] font-semibold uppercase tracking-wider',
                          isWeekendCol ? 'text-[#8c6a1f]' : 'text-[#171310]/55'
                        )}
                      >
                        {dayLabel}
                      </div>
                    );
                  })}
                </div>

                {/* Day Cells */}
                <div className="grid grid-cols-7 gap-y-1">
                  {cells.map((cell, idx) => {
                    if (!cell.dateStr || cell.dayNum === null) {
                      return <div key={`${monthKey}-empty-${idx}`} className="min-h-[48px]" />;
                    }

                    const dateStr = cell.dateStr;
                    const summary = dates[dateStr];
                    const isPast = isDayPast(dateStr);
                    const isSoldOut = !isPast && isDaySoldOut(dateStr);
                    const isCheckoutOnly = isValidCheckoutOnlyDay(dateStr);
                    const isCommittedCheckoutOnSoldOut =
                      Boolean(draftCheckIn && draftCheckOut === dateStr) &&
                      isSoldOut &&
                      !hasBlockedNightInRange(draftCheckIn as string, dateStr);
                    const isCheckoutBoundary =
                      isCheckoutOnly || isCommittedCheckoutOnSoldOut;
                    const isDisabled =
                      isPast || (isSoldOut && !isCheckoutBoundary);

                    const isWeekend =
                      summary !== undefined
                        ? summary.isWeekend
                        : weekendDays.includes(getDayOfWeekUTC(dateStr));
                    const isToday = dateStr === todayVN;

                    const isStart = draftCheckIn === dateStr;
                    const isEnd = effectiveEnd === dateStr;
                    const isCommittedEnd = draftCheckOut === dateStr;
                    const isPreviewEnd = !draftCheckOut && previewEndDate === dateStr;
                    const isInRange =
                      Boolean(draftCheckIn && effectiveEnd) &&
                      dateStr > (draftCheckIn as string) &&
                      dateStr < (effectiveEnd as string);

                    const showPrice =
                      !isPast &&
                      summary?.minDailyPrice !== null &&
                      summary?.minDailyPrice !== undefined &&
                      (!isSoldOut || isCheckoutBoundary);

                    // Band connectors for continuous range fill
                    const hasRangeBand = Boolean(draftCheckIn && effectiveEnd && effectiveEnd > draftCheckIn);
                    const showRightBand = hasRangeBand && isStart;
                    const showLeftBand = hasRangeBand && isEnd;

                    return (
                      <div
                        key={dateStr}
                        className={cn(
                          'relative min-w-0 flex items-center justify-center p-[1px] sm:p-0.5',
                          isInRange && 'bg-[#cba858]/20',
                          showRightBand &&
                            'before:content-[""] before:absolute before:inset-y-0 before:right-0 before:w-1/2 before:bg-[#cba858]/20',
                          showLeftBand &&
                            'before:content-[""] before:absolute before:inset-y-0 before:left-0 before:w-1/2 before:bg-[#cba858]/20'
                        )}
                      >
                        <button
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleDayClick(dateStr)}
                          onPointerEnter={(e) => {
                            if (
                              e.pointerType === 'mouse' &&
                              !isDisabled &&
                              draftCheckIn &&
                              !draftCheckOut
                            ) {
                              setHoverDate(dateStr);
                            }
                          }}
                          aria-label={`${formatShortVNDate(dateStr, isEn)}${
                            isCheckoutBoundary
                              ? isEn
                                ? ', check-out only'
                                : ', chỉ trả phòng'
                              : showPrice && summary?.minDailyPrice != null
                                ? `, ${formatCompactPrice(summary.minDailyPrice)}`
                                : ''
                          }${isSoldOut && !isCheckoutBoundary ? (isEn ? ', sold out' : ', hết phòng') : ''}`}
                          aria-pressed={isStart || isCommittedEnd}
                          className={cn(
                            'relative z-10 flex flex-col items-center justify-center w-full min-w-0 overflow-hidden min-h-[48px] rounded-xl border border-transparent px-0 sm:px-0.5 py-1 transition-all duration-150 select-none touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cba858]',
                            !isDisabled && 'active:scale-[0.95]',
                            isStart || isCommittedEnd
                              ? cn(
                                  'bg-[#171310] text-[#FDFBF7] shadow-sm',
                                  isCommittedCheckoutOnSoldOut
                                    ? 'cursor-default'
                                    : 'cursor-pointer'
                                )
                              : isPreviewEnd
                                ? 'bg-[#171310]/80 text-[#FDFBF7] cursor-pointer'
                                : isInRange
                                  ? 'bg-transparent text-[#171310] hover:bg-[#cba858]/25 cursor-pointer'
                                  : isDisabled
                                    ? 'bg-transparent text-[#171310]/28 cursor-not-allowed'
                                    : isCheckoutOnly
                                      ? 'bg-[#FAF6EE] border-dashed border-[#cba858] text-[#6e5417] hover:bg-[#cba858]/20 cursor-pointer'
                                      : isWeekend
                                        ? 'bg-[#cba858]/[0.09] text-[#171310] hover:bg-[#cba858]/22 cursor-pointer'
                                        : 'bg-transparent text-[#171310] hover:bg-[#f4eee3] cursor-pointer',
                            isToday &&
                              !isStart &&
                              !isCommittedEnd &&
                              'ring-1 ring-inset ring-[#cba858]/80'
                          )}
                        >
                          {/* Subtle weekend indicator dot */}
                          {isWeekend && !isDisabled && !isStart && !isEnd && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1 right-1.5 h-1 w-1 rounded-full bg-[#cba858]"
                            />
                          )}

                          {/* Day number */}
                          <span
                            className={cn(
                              'text-[13px] font-semibold leading-none tabular-nums',
                              isDisabled && !isPast && 'line-through decoration-[#171310]/40',
                              isPast && 'line-through decoration-[#171310]/25'
                            )}
                          >
                            {cell.dayNum}
                          </span>

                          {/* Compact price hint or checkout-only hint */}
                          <span
                            className={cn(
                              'mt-1 text-[9.5px] sm:text-[10px] tracking-tighter sm:tracking-normal leading-none tabular-nums font-medium truncate max-w-full px-0.5',
                              isStart || isEnd
                                ? 'text-[#e7ca82]'
                                : isCheckoutBoundary
                                  ? 'text-[#6e5417]'
                                  : isDisabled
                                    ? 'text-transparent'
                                    : isWeekend
                                      ? 'text-[#6e5417]'
                                      : 'text-[#171310]/60'
                            )}
                          >
                            {isCheckoutBoundary
                              ? isEn
                                ? 'Out'
                                : 'Trả'
                              : showPrice && summary?.minDailyPrice != null
                                ? formatCompactPrice(summary.minDailyPrice)
                                : loading && !isPast
                                  ? '···'
                                  : '\u00A0'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky Footer Summary */}
      <div
        className={cn(
          'shrink-0 border-t border-[#e8dfd0] bg-[#FDFBF7]/95 backdrop-blur-sm px-4 pt-3 md:px-6 md:py-4',
          inline
            ? 'pb-3.5'
            : 'pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-4'
        )}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0 flex flex-col gap-1">
            {draftCheckIn && draftCheckOut && selectedNights >= 1 ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[13px] sm:text-[15px] font-semibold text-[#171310] tracking-[-0.01em] whitespace-nowrap">
                  {formatShortVNDate(draftCheckIn, isEn)} →{' '}
                  {formatShortVNDate(draftCheckOut, isEn)} ·{' '}
                  <span className="text-[#6e5417]">
                    {selectedNights}{' '}
                    {isEn ? (selectedNights === 1 ? 'night' : 'nights') : 'đêm'}
                  </span>
                </span>
                {activeLosDiscountPct > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 whitespace-nowrap">
                    <Tag className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      {isEn
                        ? `Long-stay -${activeLosDiscountPct}%`
                        : `Ưu đãi ở dài -${activeLosDiscountPct}%`}
                    </span>
                  </span>
                )}
              </div>
            ) : draftCheckIn ? (
              <span className="text-[13px] sm:text-sm font-medium text-[#6e5417]">
                {isEn
                  ? `Check-in ${formatShortVNDate(draftCheckIn, true)} · Select check-out date`
                  : `Nhận phòng ${formatShortVNDate(draftCheckIn, false)} · Chọn ngày trả phòng`}
              </span>
            ) : (
              <span className="text-[13px] sm:text-sm text-[#171310]/60">
                {isEn ? 'Select check-in date' : 'Chọn ngày nhận phòng'}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!canApply}
            onClick={handleApply}
            className={cn(
              'w-full sm:w-auto shrink-0 min-h-[44px] min-w-[140px] rounded-xl px-6 py-2.5 text-sm font-semibold tracking-wide transition-all flex items-center justify-center touch-manipulation',
              canApply
                ? 'bg-[#171310] text-[#FDFBF7] hover:bg-[#2a221c] active:scale-[0.98] shadow-sm cursor-pointer'
                : 'bg-[#e8dfd0] text-[#171310]/40 cursor-not-allowed'
            )}
          >
            {isEn ? 'Apply' : 'Áp dụng'}
          </button>
        </div>
      </div>
    </div>
  );

  if (inline) {
    return content;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#171310]/60 backdrop-blur-[2px] md:p-4 overscroll-contain"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      {content}
    </div>
  );
}
