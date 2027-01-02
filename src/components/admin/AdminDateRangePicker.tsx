'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import {
  addDaysToDateStr,
  getVietnamMonthBounds,
  getVietnamTodayStr,
} from '@/lib/booking';

export interface AdminDateRangePickerProps {
  fromDate: string; // "YYYY-MM-DD" or ""
  toDate: string; // "YYYY-MM-DD" or ""
  onApply: (fromDate: string, toDate: string) => void;
  label?: string; // default "Ngày nhận phòng"
  className?: string;
}

const DATE_STR_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

function isIsoDateStr(value: string): boolean {
  return DATE_STR_REGEX.test(value);
}

function formatViDate(dateStr: string): string {
  if (!isIsoDateStr(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function formatShortViDate(dateStr: string): string {
  if (!isIsoDateStr(dateStr)) return dateStr;
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

function extractYearMonth(
  dateStr: string,
  fallback: { year: number; month: number }
): { year: number; month: number } {
  if (!isIsoDateStr(dateStr)) return fallback;
  const [y, m] = dateStr.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    return fallback;
  }
  return { year: y, month: m };
}

function buildTriggerSummary(
  fromDate: string,
  toDate: string,
  todayStr: string
): string {
  const from = isIsoDateStr(fromDate) ? fromDate : '';
  const to = isIsoDateStr(toDate) ? toDate : '';

  if (!from && !to) return 'Tất cả thời gian';
  if (from === todayStr && to === todayStr) {
    return `Hôm nay · ${formatShortViDate(todayStr)}`;
  }
  if (from && to) {
    if (from === to) return formatViDate(from);
    return `${formatViDate(from)} → ${formatViDate(to)}`;
  }
  if (from) return `Từ ${formatViDate(from)}`;
  return `Đến ${formatViDate(to)}`;
}

function normalizeRange(from: string, to: string): [string, string] {
  const cleanFrom = isIsoDateStr(from) ? from : '';
  const cleanTo = isIsoDateStr(to) ? to : '';
  if (cleanFrom && cleanTo && cleanFrom > cleanTo) {
    return [cleanTo, cleanFrom];
  }
  return [cleanFrom, cleanTo];
}

export default function AdminDateRangePicker({
  fromDate,
  toDate,
  onApply,
  label = 'Ngày nhận phòng',
  className = '',
}: AdminDateRangePickerProps) {
  const todayStr = useMemo(() => getVietnamTodayStr(), []);
  const todayYm = useMemo(() => {
    const [y, m] = todayStr.split('-').map(Number);
    return { year: y, month: m };
  }, [todayStr]);

  const initialAnchor = useMemo(
    () => extractYearMonth(fromDate || toDate || todayStr, todayYm),
    [fromDate, toDate, todayStr, todayYm]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(fromDate);
  const [draftTo, setDraftTo] = useState(toDate);
  const [viewYear, setViewYear] = useState(initialAnchor.year);
  const [viewMonth, setViewMonth] = useState(initialAnchor.month);

  const containerRef = useRef<HTMLDivElement>(null);
  const fromInputId = useId();
  const toInputId = useId();

  const hasActiveRange = Boolean(
    (fromDate && isIsoDateStr(fromDate)) || (toDate && isIsoDateStr(toDate))
  );

  const triggerText = useMemo(
    () => buildTriggerSummary(fromDate, toDate, todayStr),
    [fromDate, toDate, todayStr]
  );

  const presets = useMemo(() => {
    const thisMonth = getVietnamMonthBounds(todayYm.year, todayYm.month);
    const prevYear = todayYm.month === 1 ? todayYm.year - 1 : todayYm.year;
    const prevMonth = todayYm.month === 1 ? 12 : todayYm.month - 1;
    const lastMonth = getVietnamMonthBounds(prevYear, prevMonth);

    return [
      {
        id: 'today',
        label: 'Hôm nay',
        from: todayStr,
        to: todayStr,
        clearImmediate: false,
      },
      {
        id: 'last7',
        label: '7 ngày qua',
        from: addDaysToDateStr(todayStr, -6),
        to: todayStr,
        clearImmediate: false,
      },
      {
        id: 'thisMonth',
        label: 'Tháng này',
        from: thisMonth.startStr,
        to: thisMonth.endStr,
        clearImmediate: false,
      },
      {
        id: 'lastMonth',
        label: 'Tháng trước',
        from: lastMonth.startStr,
        to: lastMonth.endStr,
        clearImmediate: false,
      },
      {
        id: 'all',
        label: 'Tất cả',
        from: '',
        to: '',
        clearImmediate: true,
      },
    ] as const;
  }, [todayStr, todayYm]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isOpen]);

  const calendarCells = useMemo(() => {
    const { daysInMonth } = getVietnamMonthBounds(viewYear, viewMonth);
    const firstWeekdayUtc = new Date(
      Date.UTC(viewYear, viewMonth - 1, 1)
    ).getUTCDay();
    // Monday-first grid offset: Mon=0 ... Sun=6
    const leadingBlanks = (firstWeekdayUtc + 6) % 7;
    const yearStr = String(viewYear).padStart(4, '0');
    const monthStr = String(viewMonth).padStart(2, '0');

    const cells: Array<{ key: string; day: number | null; dateStr: string }> =
      [];

    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({ key: `blank-${i}`, day: null, dateStr: '' });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateStr = `${yearStr}-${monthStr}-${String(day).padStart(2, '0')}`;
      cells.push({ key: dateStr, day, dateStr });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const isReversedDraft = Boolean(
    isIsoDateStr(draftFrom) && isIsoDateStr(draftTo) && draftTo < draftFrom
  );

  const [highlightStart, highlightEnd] = useMemo(
    () => normalizeRange(draftFrom, draftTo),
    [draftFrom, draftTo]
  );

  const handleToggleOpen = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    const cleanFrom = isIsoDateStr(fromDate) ? fromDate : '';
    const cleanTo = isIsoDateStr(toDate) ? toDate : '';
    setDraftFrom(cleanFrom);
    setDraftTo(cleanTo);
    const anchor = extractYearMonth(cleanFrom || cleanTo || todayStr, todayYm);
    setViewYear(anchor.year);
    setViewMonth(anchor.month);
    setIsOpen(true);
  };

  const handleClearImmediate = () => {
    setDraftFrom('');
    setDraftTo('');
    setIsOpen(false);
    onApply('', '');
  };

  const handlePresetClick = (preset: (typeof presets)[number]) => {
    if (preset.clearImmediate) {
      handleClearImmediate();
      return;
    }
    setDraftFrom(preset.from);
    setDraftTo(preset.to);
    const anchor = extractYearMonth(preset.from || todayStr, todayYm);
    setViewYear(anchor.year);
    setViewMonth(anchor.month);
  };

  const handleCalendarDayClick = (dateStr: string) => {
    const cleanFrom = isIsoDateStr(draftFrom) ? draftFrom : '';
    const cleanTo = isIsoDateStr(draftTo) ? draftTo : '';

    if (!cleanFrom || (cleanFrom && cleanTo)) {
      setDraftFrom(dateStr);
      setDraftTo('');
      return;
    }

    if (dateStr < cleanFrom) {
      setDraftFrom(dateStr);
      setDraftTo(cleanFrom);
    } else {
      setDraftTo(dateStr);
    }
  };

  const handleFromInputChange = (value: string) => {
    setDraftFrom(value);
    if (isIsoDateStr(value)) {
      const ym = extractYearMonth(value, { year: viewYear, month: viewMonth });
      setViewYear(ym.year);
      setViewMonth(ym.month);
    }
  };

  const handleToInputChange = (value: string) => {
    setDraftTo(value);
    if (isIsoDateStr(value)) {
      const ym = extractYearMonth(value, { year: viewYear, month: viewMonth });
      setViewYear(ym.year);
      setViewMonth(ym.month);
    }
  };

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleApply = () => {
    const [finalFrom, finalTo] = normalizeRange(draftFrom, draftTo);
    setIsOpen(false);
    onApply(finalFrom, finalTo);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <span className="block text-xs text-[#6f6255] uppercase font-semibold tracking-wide mb-1">
          {label}
        </span>
      )}

      {/* Trigger control (unified border, separate sibling clear button for valid HTML & 44px touch target) */}
      <div
        className={`inline-flex w-full sm:w-auto items-stretch rounded-xl border bg-[#FDFBF7] transition-colors shadow-xs ${
          hasActiveRange
            ? 'border-[#cba858] ring-1 ring-[#cba858]/25'
            : 'border-[#e8dfd0] hover:border-[#cba858]/70'
        }`}
      >
        <button
          type="button"
          onClick={handleToggleOpen}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className={`inline-flex flex-1 items-center justify-between gap-2.5 min-h-[44px] px-3.5 py-2 text-left text-base md:text-sm font-medium text-[#171310] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#cba858]/40 ${
            hasActiveRange ? 'rounded-l-xl' : 'rounded-xl'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Calendar
              className={`h-4 w-4 shrink-0 ${
                hasActiveRange ? 'text-[#b18934]' : 'text-[#7c6f61]'
              }`}
            />
            <span className="truncate tabular-nums">{triggerText}</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#7c6f61] transition-transform ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {hasActiveRange && (
          <button
            type="button"
            onClick={handleClearImmediate}
            title="Xóa lọc ngày"
            aria-label="Xóa lọc ngày"
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] border-l border-[#e8dfd0] text-[#7c6f61] hover:bg-[#f4ecde] hover:text-[#171310] transition-colors rounded-r-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#cba858]/40"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Popover (desktop) / Bottom Sheet (mobile) */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-[#171310]/45 backdrop-blur-[2px] md:hidden"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />

          <div
            role="dialog"
            aria-label={label}
            className="fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-3xl border-t border-[#e8dfd0] bg-[#FDFBF7] shadow-2xl pb-[max(1rem,env(safe-area-inset-bottom))] md:absolute md:inset-x-auto md:bottom-auto md:left-0 md:top-full md:mt-2 md:z-50 md:max-h-none md:w-[392px] md:overflow-visible md:rounded-2xl md:border md:border-[#e8dfd0] md:pb-0 md:shadow-xl"
          >
            {/* Mobile grab handle */}
            <div className="flex justify-center pt-2.5 pb-1 md:hidden">
              <span className="h-1 w-10 rounded-full bg-[#d8ccb8]" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#e8dfd0]">
              <div>
                <p className="text-sm font-semibold text-[#171310]">{label}</p>
                <p className="text-xs text-[#7c6f61] tabular-nums">
                  {buildTriggerSummary(highlightStart, highlightEnd, todayStr)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Đóng bộ chọn ngày"
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-[#7c6f61] hover:bg-[#f4ecde] hover:text-[#171310] transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                {presets.map((preset) => {
                  const isSelected =
                    !preset.clearImmediate &&
                    highlightStart === preset.from &&
                    highlightEnd === preset.to;
                  const isAllActive =
                    preset.clearImmediate && !highlightStart && !highlightEnd;

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handlePresetClick(preset)}
                      className={`min-h-[44px] md:min-h-[36px] px-3 rounded-xl text-xs font-medium transition-colors border ${
                        isSelected || isAllActive
                          ? 'bg-[#171310] text-[#FDFBF7] border-[#171310]'
                          : 'bg-white text-[#3d342c] border-[#e8dfd0] hover:border-[#cba858] hover:bg-[#faf4e6]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Monthly Grid Calendar */}
              <div className="rounded-2xl border border-[#e8dfd0] bg-white p-3">
                <div className="flex items-center justify-between mb-2">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    aria-label="Tháng trước"
                    className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-[#3d342c] hover:bg-[#f5efe4] transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <div className="text-sm font-semibold text-[#171310] tabular-nums">
                    Tháng {String(viewMonth).padStart(2, '0')} / {viewYear}
                  </div>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    aria-label="Tháng sau"
                    className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-[#3d342c] hover:bg-[#f5efe4] transition-colors"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Weekday row */}
                <div className="grid grid-cols-7 mb-1">
                  {WEEKDAY_LABELS.map((dayName) => (
                    <div
                      key={dayName}
                      className="text-center text-[11px] font-semibold uppercase tracking-wide text-[#8c7e70] py-1"
                    >
                      {dayName}
                    </div>
                  ))}
                </div>

                {/* Day grid */}
                <div className="grid grid-cols-7 gap-y-1">
                  {calendarCells.map((cell) => {
                    if (cell.day === null) {
                      return (
                        <div key={cell.key} className="min-h-[44px]" aria-hidden="true" />
                      );
                    }

                    const isStart = Boolean(
                      highlightStart && cell.dateStr === highlightStart
                    );
                    const isEnd = Boolean(
                      highlightEnd && cell.dateStr === highlightEnd
                    );
                    const isEndpoint = isStart || isEnd;
                    const isSingleDay = Boolean(
                      highlightStart &&
                        highlightEnd &&
                        highlightStart === highlightEnd
                    );
                    const hasFullRange = Boolean(
                      highlightStart && highlightEnd && !isSingleDay
                    );
                    const isInRange = Boolean(
                      hasFullRange &&
                        cell.dateStr > highlightStart &&
                        cell.dateStr < highlightEnd
                    );
                    const isToday = cell.dateStr === todayStr;

                    let bandClass = '';
                    if (isInRange) {
                      bandClass = 'bg-[#cba858]/20';
                    } else if (isStart && hasFullRange) {
                      bandClass =
                        'bg-gradient-to-r from-transparent from-50% to-[#cba858]/20 to-50%';
                    } else if (isEnd && hasFullRange) {
                      bandClass =
                        'bg-gradient-to-l from-transparent from-50% to-[#cba858]/20 to-50%';
                    }

                    return (
                      <div
                        key={cell.key}
                        className={`flex items-center justify-center ${bandClass}`}
                      >
                        <button
                          type="button"
                          onClick={() => handleCalendarDayClick(cell.dateStr)}
                          aria-pressed={isEndpoint || isInRange}
                          aria-label={formatViDate(cell.dateStr)}
                          className={`relative flex items-center justify-center w-full min-h-[44px] text-sm tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#cba858] ${
                            isEndpoint
                              ? 'rounded-xl bg-[#171310] text-[#FDFBF7] font-semibold shadow-xs'
                              : isInRange
                                ? 'text-[#171310] font-medium hover:bg-[#cba858]/30 rounded-lg'
                                : isToday
                                  ? 'rounded-xl ring-1 ring-inset ring-[#cba858] text-[#8d6b24] font-semibold hover:bg-[#faf4e6]'
                                  : 'rounded-xl text-[#2d251e] hover:bg-[#f5efe4]'
                          }`}
                        >
                          <span>{cell.day}</span>
                          {isToday && (
                            <span className="absolute bottom-1.5 h-1 w-1 rounded-full bg-[#cba858]" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {draftFrom && !draftTo && isIsoDateStr(draftFrom) && (
                  <p className="mt-2 text-[11px] text-[#7c6f61] text-center">
                    Chọn ngày kết thúc hoặc nhấn <strong>Áp dụng</strong> để lọc
                    từ {formatViDate(draftFrom)}
                  </p>
                )}
              </div>

              {/* Paired Date Inputs */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={fromInputId}
                    className="block text-xs font-medium text-[#6f6255] mb-1"
                  >
                    Từ ngày
                  </label>
                  <input
                    id={fromInputId}
                    type="date"
                    value={draftFrom}
                    onChange={(e) => handleFromInputChange(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#e8dfd0] bg-white px-3 py-2 text-base md:text-sm text-[#171310] tabular-nums focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>
                <div>
                  <label
                    htmlFor={toInputId}
                    className="block text-xs font-medium text-[#6f6255] mb-1"
                  >
                    Đến ngày
                  </label>
                  <input
                    id={toInputId}
                    type="date"
                    value={draftTo}
                    onChange={(e) => handleToInputChange(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#e8dfd0] bg-white px-3 py-2 text-base md:text-sm text-[#171310] tabular-nums focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>
              </div>

              {isReversedDraft && (
                <p className="rounded-xl border border-[#cba858]/40 bg-[#cba858]/10 px-3 py-2 text-xs text-[#6f531a]">
                  Ngày kết thúc đang sớm hơn ngày bắt đầu — hệ thống sẽ tự động
                  hoán đổi khi áp dụng.
                </p>
              )}

              {/* Footer Actions */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#e8dfd0]">
                <button
                  type="button"
                  onClick={handleClearImmediate}
                  className="min-h-[44px] px-4 rounded-xl border border-[#e8dfd0] bg-white text-sm font-medium text-[#3d342c] hover:bg-[#f5efe4] transition-colors"
                >
                  Xóa lọc
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  className="min-h-[44px] flex-1 sm:flex-none px-6 rounded-xl bg-[#171310] text-sm font-semibold text-[#FDFBF7] hover:bg-[#2a231d] transition-colors shadow-xs"
                >
                  Áp dụng
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
