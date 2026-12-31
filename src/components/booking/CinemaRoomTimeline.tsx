'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Info,
  Loader2,
  Maximize,
  MessageCircle,
  Sparkles,
  Tag,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  addDaysToDateStr,
  buildZaloUrl,
  formatVietnamDateTime,
  getVietnamDateParts,
  getVietnamTodayStr,
  parseVietnamDateTime,
} from '@/lib/booking';
import {
  calculateOptimalComboQuote,
  DEFAULT_WEEKEND_DAYS,
  getHourlyUnitPrice,
  resolveComboBasePrice,
  type ComboDefinition,
  type QuoteResult,
  type RoomComboOverride,
  type SpecialDateRuleInput,
} from '@/lib/combo-engine';
import type { SiteSettingsDTO } from '@/lib/settings';

export interface TimelineProperty {
  id: string;
  slug: string;
  name: string;
  nameEn?: string | null;
  address?: string | null;
  cleaningBufferMinutes?: number | null;
}

export interface TimelineBookingInterval {
  id: string;
  checkIn: string; // ISO
  checkOut: string; // ISO
  status: string;
}

export interface TimelineBlockInterval {
  id: string;
  startAt: string; // ISO
  endAt: string; // ISO
  reason?: string | null;
}

export interface TimelineApiSlot {
  startAt: string;
  endAt: string;
  status: string;
  reason?: string | null;
}

export interface TimelineRoom {
  id: string;
  propertyId: string;
  name: string;
  nameEn?: string | null;
  description?: string | null;
  descriptionEn?: string | null;
  roomType: string;
  capacity: number;
  area?: string | null;
  bedType?: string | null;
  bedTypeEn?: string | null;
  images: string[];
  status: string;
  price: number;
  price2h?: number | null;
  price4h?: number | null;
  priceDaytime?: number | null;
  priceOvernight?: number | null;
  weekendMultiplier?: number | null;
  hourlyRate?: number | null;
  weekendHourlyRate?: number | null;
  cleaningBufferMinutes?: number | null;
  sortOrder?: number;
  property: {
    id: string;
    slug: string;
    name: string;
    nameEn?: string | null;
    cleaningBufferMinutes?: number | null;
  };
  bookings: TimelineBookingInterval[];
  blocks: TimelineBlockInterval[];
  precomputedSlots?: TimelineApiSlot[];
}

export interface CinemaRoomTimelineProps {
  properties: TimelineProperty[];
  initialRooms: TimelineRoom[];
  combos: ComboDefinition[];
  overrides: RoomComboOverride[];
  specialDateRules: SpecialDateRuleInput[];
  settings: SiteSettingsDTO;
  initialDate: string; // YYYY-MM-DD (VN)
  initialLocation: string; // 'all' or property slug
  initialGuests: number;
  initialStartAt?: string; // ISO
  initialEndAt?: string; // ISO
  initialPresetCode?: string;
  initialRoomId?: string;
  serverNowIso?: string;
  locale: string;
}

type SlotStatus = 'FREE' | 'BOOKED' | 'HOLD' | 'BUFFER' | 'BLOCK' | 'PAST';

interface TimeSlotColumn {
  index: number;
  start: Date;
  end: Date;
  startMs: number;
  endMs: number;
  dateStr: string;
  timeStr: string;
  endTimeStr: string;
  dayOfWeek: number;
  isWeekend: boolean;
}

interface SlotEvaluation {
  status: SlotStatus;
  tooltip: string;
}

interface CollisionInfo {
  status: 'BOOKED' | 'HOLD' | 'BUFFER' | 'BLOCK' | 'PAST';
  detail: string;
}

interface BusyIntervalItem {
  startMs: number;
  endMs: number;
  status: 'BOOKED' | 'HOLD' | 'BUFFER' | 'BLOCK';
  reason?: string | null;
}

interface RoomCardData {
  room: TimelineRoom;
  bufferMinutes: number;
  collision: CollisionInfo | null;
  unavailableBadge: string | null;
  quote: QuoteResult | null;
  upsell4h: {
    diff: number;
    combo: ComboDefinition;
    endAt4h: Date;
  } | null;
  miniSlots: {
    slot: TimeSlotColumn;
    evalResult: SlotEvaluation;
  }[];
}

const DEFAULT_FALLBACK_COMBOS: ComboDefinition[] = [
  {
    id: 'default-2h',
    code: '2_HOURS',
    name: '2 giờ tặng 1 giờ',
    nameEn: '2 Hours (+1 Free)',
    kind: 'FIXED_DURATION',
    durationMinutes: 180,
    crossDay: false,
    weekdayMultiplier: 0.44,
    weekendMultiplier: 0.5,
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'default-4h',
    code: '4_HOURS',
    name: 'Combo 4 giờ',
    nameEn: '4 Hours Combo',
    kind: 'FIXED_DURATION',
    durationMinutes: 240,
    crossDay: false,
    weekdayMultiplier: 0.52,
    weekendMultiplier: 0.58,
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'default-daytime',
    code: 'DAYTIME',
    name: 'Trong ngày (11h-20h)',
    nameEn: 'Daytime (11:00-20:00)',
    kind: 'FIXED_WINDOW',
    startTime: '11:00',
    endTime: '20:00',
    crossDay: false,
    weekdayMultiplier: 0.78,
    weekendMultiplier: 0.9,
    isActive: true,
    sortOrder: 3,
  },
  {
    id: 'default-overnight',
    code: 'OVERNIGHT',
    name: 'Qua đêm (22h-10h)',
    nameEn: 'Overnight (22:00-10:00)',
    kind: 'FIXED_WINDOW',
    startTime: '22:00',
    endTime: '10:00',
    crossDay: true,
    weekdayMultiplier: 0.75,
    weekendMultiplier: 0.88,
    isActive: true,
    sortOrder: 4,
  },
  {
    id: 'default-daily',
    code: 'DAILY',
    name: 'Ngày đêm (14h-11h)',
    nameEn: 'Daily (14:00-11:00)',
    kind: 'FIXED_WINDOW',
    startTime: '14:00',
    endTime: '11:00',
    crossDay: true,
    weekdayMultiplier: 1.0,
    weekendMultiplier: 1.1,
    isActive: true,
    sortOrder: 5,
  },
];

const WEEKDAY_SHORT_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WEEKDAY_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

function formatFullDateWithWeekday(dateStr: string, isEn: boolean): string {
  try {
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const dt = parseVietnamDateTime(dateStr, '12:00');
    const dow = getVietnamDateParts(dt).dayOfWeek;
    const label = isEn ? WEEKDAY_SHORT_EN[dow] : WEEKDAY_SHORT_VI[dow];
    return `${label}, ${parts[2]}/${parts[1]}/${parts[0]}`;
  } catch {
    return dateStr;
  }
}

function formatCrossDayEndLabel(
  endAt: Date,
  selectedDate: string,
  isEn: boolean
): string {
  const ep = getVietnamDateParts(endAt);
  const hm = `${pad2(ep.hour)}:${pad2(ep.minute)}`;
  const nextDayStr = addDaysToDateStr(selectedDate, 1);
  if (ep.dateStr === nextDayStr) {
    return isEn ? `→ ${hm} tomorrow` : `→ ${hm} mai`;
  }
  return `→ ${hm} (${formatShortDate(ep.dateStr)})`;
}

function formatUnifiedDateLabel(
  dateStr: string,
  todayVN: string,
  tomorrowVN: string,
  isEn: boolean
): string {
  const shortDate = formatShortDate(dateStr);
  if (dateStr === todayVN) {
    return isEn ? `Today · ${shortDate}` : `Hôm nay · ${shortDate}`;
  }
  if (dateStr === tomorrowVN) {
    return isEn ? `Tomorrow · ${shortDate}` : `Ngày mai · ${shortDate}`;
  }
  try {
    const dt = parseVietnamDateTime(dateStr, '12:00');
    const dow = getVietnamDateParts(dt).dayOfWeek;
    const label = isEn ? WEEKDAY_SHORT_EN[dow] : WEEKDAY_SHORT_VI[dow];
    return `${label} · ${shortDate}`;
  } catch {
    return shortDate;
  }
}

function formatCompactDuration(minutes: number): string {
  if (minutes <= 0) return '0h';
  const totalHours = minutes / 60;
  const rounded = Number.isInteger(totalHours)
    ? String(totalHours)
    : totalHours.toFixed(1);
  return `${rounded}h`;
}

function diffCalendarDays(fromDateStr: string, toDateStr: string): number {
  try {
    const a = parseVietnamDateTime(fromDateStr, '12:00').getTime();
    const b = parseVietnamDateTime(toDateStr, '12:00').getTime();
    return Math.round((b - a) / (24 * 60 * 60_000));
  } catch {
    return 0;
  }
}

function formatCompactK(amount: number, isEn: boolean): string {
  const rounded = Math.round(amount);
  if (rounded >= 1000 && rounded % 1000 === 0) {
    return `${rounded / 1000}k`;
  }
  return formatMoney(rounded, isEn);
}

function formatStayWindowSummary(
  startAt: Date,
  endAt: Date,
  isEn: boolean,
  isDailyContext = false
): string {
  const fromP = getVietnamDateParts(startAt);
  const toP = getVietnamDateParts(endAt);
  const fromHm = `${pad2(fromP.hour)}:${pad2(fromP.minute)}`;
  const toHm = `${pad2(toP.hour)}:${pad2(toP.minute)}`;
  const durationMin = Math.max(
    0,
    Math.round((endAt.getTime() - startAt.getTime()) / 60_000)
  );
  const durShort = formatCompactDuration(durationMin);

  if (toP.dateStr === fromP.dateStr) {
    return `${fromHm} → ${toHm} (${durShort})`;
  }

  const dayDiff = diffCalendarDays(fromP.dateStr, toP.dateStr);
  const looksLikeDaily =
    isDailyContext ||
    dayDiff >= 2 ||
    (dayDiff === 1 &&
      fromHm === '14:00' &&
      toP.hour >= 11 &&
      toP.hour <= 17);

  if (dayDiff >= 1 && looksLikeDaily) {
    const nights = Math.max(1, dayDiff);
    const nightLabel = isEn
      ? `${nights} ${nights > 1 ? 'nights' : 'night'}`
      : `${nights} đêm`;
    const extraAfter11Min =
      fromHm === '14:00' ? toP.hour * 60 + toP.minute - 11 * 60 : 0;
    const extraSuffix =
      extraAfter11Min > 0 && extraAfter11Min <= 6 * 60
        ? ` +${formatCompactDuration(extraAfter11Min)}`
        : '';
    return `${formatShortDate(fromP.dateStr)} ${fromHm} → ${formatShortDate(toP.dateStr)} ${toHm} (${nightLabel}${extraSuffix})`;
  }

  const nextFromDay = addDaysToDateStr(fromP.dateStr, 1);
  const endCue =
    toP.dateStr === nextFromDay
      ? isEn
        ? '+1d'
        : 'mai'
      : formatShortDate(toP.dateStr);
  return `${fromHm} → ${toHm} ${endCue} (${durShort})`;
}

function formatCustomTimeButtonLabel(
  startAt: Date,
  endAt: Date,
  isEn: boolean,
  isDailyContext = false
): string {
  const prefix = isEn ? 'Change time:' : 'Đổi giờ:';
  return `${prefix} ${formatStayWindowSummary(startAt, endAt, isEn, isDailyContext)}`;
}

function buildStripAxisLabels(
  startHourOffset: number,
  totalSlots: number,
  isEn: boolean
): string[] {
  const endHourOffset = startHourOffset + totalSlots;
  const formatTick = (h: number, isLast: boolean): string => {
    if (h === 24) return '24h';
    if (h > 24) {
      const wrapped = `${pad2(h - 24)}h`;
      return isLast ? (isEn ? `${wrapped} +1` : `${wrapped} mai`) : wrapped;
    }
    return `${pad2(h)}h`;
  };

  let hours: number[];
  if (startHourOffset === 0 && totalSlots === 24) {
    hours = [0, 6, 12, 18, 24];
  } else if (startHourOffset === 8 && totalSlots === 16) {
    hours = [8, 12, 16, 20, 24];
  } else {
    const raw = [
      startHourOffset,
      startHourOffset + Math.round(totalSlots / 3),
      startHourOffset + Math.round((totalSlots * 2) / 3),
      endHourOffset,
    ];
    hours = Array.from(new Set(raw));
  }

  return hours.map((h, idx) => formatTick(h, idx === hours.length - 1));
}

function formatFreeRangesSummary(
  miniSlots: { slot: TimeSlotColumn; evalResult: SlotEvaluation }[],
  selectedDate: string,
  isEn: boolean
): string {
  const ranges: { startSlot: TimeSlotColumn; endSlot: TimeSlotColumn }[] = [];
  for (const item of miniSlots) {
    if (item.evalResult.status === 'FREE') {
      const prev = ranges[ranges.length - 1];
      if (prev && prev.endSlot.endMs === item.slot.startMs) {
        prev.endSlot = item.slot;
      } else {
        ranges.push({ startSlot: item.slot, endSlot: item.slot });
      }
    }
  }

  if (ranges.length === 0) {
    return isEn ? 'Fully booked' : 'Đã kín lịch';
  }

  const formatRange = (
    r: { startSlot: TimeSlotColumn; endSlot: TimeSlotColumn },
    spaced: boolean
  ) => {
    const startLabel = r.startSlot.timeStr;
    const endIsMidnightEndOfStartDay =
      r.endSlot.endTimeStr === '00:00' &&
      r.endSlot.dateStr === r.startSlot.dateStr;
    let endLabel = endIsMidnightEndOfStartDay ? '24:00' : r.endSlot.endTimeStr;

    const endParts = getVietnamDateParts(r.endSlot.end);
    const endsAfterSelectedDay =
      !endIsMidnightEndOfStartDay && endParts.dateStr > selectedDate;
    if (endsAfterSelectedDay) {
      endLabel = isEn ? `${endLabel} +1` : `${endLabel} mai`;
    }

    return spaced ? `${startLabel} – ${endLabel}` : `${startLabel}–${endLabel}`;
  };

  const prefix = isEn ? 'Free:' : 'Trống:';
  if (ranges.length === 1) {
    return `${prefix} ${formatRange(ranges[0], true)}`;
  }

  const shown = ranges
    .slice(0, 2)
    .map((r) => formatRange(r, false))
    .join(', ');
  const extra = ranges.length > 2 ? ` (+${ranges.length - 2})` : '';
  return `${prefix} ${shown}${extra}`;
}

function formatDateWithWeekday(dateStr: string, isEn: boolean): string {
  try {
    const dt = parseVietnamDateTime(dateStr, '12:00');
    const dow = getVietnamDateParts(dt).dayOfWeek;
    const label = isEn ? WEEKDAY_SHORT_EN[dow] : WEEKDAY_SHORT_VI[dow];
    return `${label}, ${formatShortDate(dateStr)}`;
  } catch {
    return dateStr;
  }
}

function formatVnHm(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '--:--';
  const p = getVietnamDateParts(d);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

function formatVnDateHm(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '--';
  const p = getVietnamDateParts(d);
  return `${formatShortDate(p.dateStr)} ${pad2(p.hour)}:${pad2(p.minute)}`;
}

function formatDurationHuman(minutes: number, isEn: boolean): string {
  if (minutes <= 0) return isEn ? '0h' : '0 giờ';
  const totalHours = minutes / 60;
  if (totalHours >= 24) {
    const days = Math.floor(totalHours / 24);
    const remHours = Math.round((totalHours - days * 24) * 10) / 10;
    if (remHours <= 0) {
      return isEn ? `${days} ${days > 1 ? 'days' : 'day'}` : `${days} ngày`;
    }
    return isEn ? `${days}d ${remHours}h` : `${days} ngày ${remHours} giờ`;
  }
  const rounded = Number.isInteger(totalHours)
    ? String(totalHours)
    : totalHours.toFixed(1);
  return isEn ? `${rounded}h` : `${rounded} giờ`;
}

function formatMoney(amount: number, isEn: boolean): string {
  const rounded = Math.round(amount);
  return isEn
    ? `${rounded.toLocaleString('en-US')} VND`
    : `${rounded.toLocaleString('vi-VN')}₫`;
}

function getShortComboChipLabel(combo: ComboDefinition, isEn: boolean): string {
  const code = combo.code.toUpperCase();
  if (code === '2_HOURS') return isEn ? '2h + 1h free' : '2h tặng 1h';
  if (code === '4_HOURS') return isEn ? '4h' : '4h';
  if (code === 'DAYTIME') return isEn ? 'Daytime' : 'Trong ngày';
  if (code === 'OVERNIGHT') return isEn ? 'Overnight' : 'Qua đêm';
  if (code === 'DAILY') return isEn ? 'Full day' : 'Ngày đêm';
  const raw = isEn && combo.nameEn ? combo.nameEn : combo.name;
  return raw.replace(/\s*\([^)]*\)\s*/g, '').trim() || raw;
}

function getFriendlyPackageLabel(quote: QuoteResult | null, isEn: boolean): string {
  if (!quote || quote.segments.length === 0) {
    return isEn ? 'Standard rate' : 'Giá phòng';
  }
  if (quote.segments.length === 1) {
    const seg = quote.segments[0];
    if (seg.type === 'HOURLY') {
      return isEn ? 'Hourly rate' : 'Thuê theo giờ';
    }
    const raw = isEn ? seg.labelEn : seg.label;
    if (isEn) return raw;
    const lower = raw.toLowerCase();
    if (lower.startsWith('gói ') || lower.startsWith('combo ')) {
      return raw.replace(/^combo\s+/i, 'Gói ');
    }
    return `Gói ${raw}`;
  }

  const dailySegs = quote.segments.filter(
    (s) => s.type === 'COMBO' && s.comboCode?.toUpperCase() === 'DAILY'
  );
  const hourlySegs = quote.segments.filter((s) => s.type === 'HOURLY');
  const otherComboSegs = quote.segments.filter(
    (s) => s.type === 'COMBO' && s.comboCode?.toUpperCase() !== 'DAILY'
  );

  const extraHoursMin = hourlySegs.reduce((sum, s) => {
    const mins = Math.round(
      (Date.parse(s.endAt) - Date.parse(s.startAt)) / 60_000
    );
    return sum + Math.max(0, mins);
  }, 0);

  if (dailySegs.length > 0 && otherComboSegs.length === 0) {
    const nights = dailySegs.length;
    const base = isEn
      ? `Full day (${nights} ${nights > 1 ? 'nights' : 'night'})`
      : `Gói Ngày đêm (${nights} đêm)`;
    return extraHoursMin > 0
      ? `${base} + ${formatCompactDuration(extraHoursMin)}`
      : base;
  }

  if (otherComboSegs.length === 1 && dailySegs.length === 0 && extraHoursMin > 0) {
    const seg = otherComboSegs[0];
    const raw = isEn ? seg.labelEn : seg.label;
    const base = isEn
      ? raw
      : raw.toLowerCase().startsWith('gói ') || raw.toLowerCase().startsWith('combo ')
        ? raw.replace(/^combo\s+/i, 'Gói ')
        : `Gói ${raw}`;
    return `${base} + ${formatCompactDuration(extraHoursMin)}`;
  }

  return isEn
    ? `${quote.segments.length} packages combined`
    : `${quote.segments.length} gói kết hợp`;
}

function getApplicableRateBadge(
  quote: QuoteResult | null,
  isEn: boolean
): { label: string; isHoliday: boolean } | null {
  if (!quote || quote.segments.length === 0) return null;
  const specialSeg = quote.segments.find((s) => Boolean(s.specialRuleName));
  if (specialSeg?.specialRuleName) {
    return { label: specialSeg.specialRuleName, isHoliday: true };
  }
  const hasWeekend = quote.segments.some((s) => s.isWeekend);
  if (hasWeekend) {
    return { label: isEn ? 'Fri–Sun' : 'T6–CN', isHoliday: false };
  }
  return null;
}

function getEffectiveBufferMinutes(
  room: TimelineRoom,
  settings: SiteSettingsDTO
): number {
  if (
    typeof room.cleaningBufferMinutes === 'number' &&
    room.cleaningBufferMinutes >= 0
  ) {
    return room.cleaningBufferMinutes;
  }
  if (
    typeof room.property.cleaningBufferMinutes === 'number' &&
    room.property.cleaningBufferMinutes >= 0
  ) {
    return room.property.cleaningBufferMinutes;
  }
  return typeof settings.cleaningBufferMinutes === 'number'
    ? settings.cleaningBufferMinutes
    : 60;
}

function buildTimeOptions(stepMinutes: number): string[] {
  const options: string[] = [];
  for (let m = 0; m < 24 * 60; m += stepMinutes) {
    const h = Math.floor(m / 60);
    const min = m % 60;
    options.push(`${pad2(h)}:${pad2(min)}`);
  }
  return options;
}

function snapNextFutureSlot(
  dateStr: string,
  nowMs: number,
  stepMinutes: number,
  openHour: number
): Date {
  const dayStart = parseVietnamDateTime(dateStr, `${pad2(openHour)}:00`);
  const stepMs = stepMinutes * 60_000;
  if (dayStart.getTime() >= nowMs) {
    const defaultHour = Math.max(openHour, 14);
    return parseVietnamDateTime(dateStr, `${pad2(defaultHour)}:00`);
  }
  const diff = nowMs - dayStart.getTime();
  const steps = Math.ceil(diff / stepMs);
  return new Date(dayStart.getTime() + steps * stepMs);
}

function collectBusyIntervals(
  room: TimelineRoom,
  bufferMinutes: number
): BusyIntervalItem[] {
  const list: BusyIntervalItem[] = [];

  if (room.precomputedSlots && room.precomputedSlots.length > 0) {
    for (const ps of room.precomputedSlots) {
      const s = Date.parse(ps.startAt);
      const e = Date.parse(ps.endAt);
      if (Number.isNaN(s) || Number.isNaN(e) || e <= s) continue;
      const st = ps.status.toUpperCase();
      if (st === 'BLOCK' || st === 'BLOCKED' || st === 'MAINTENANCE') {
        list.push({ startMs: s, endMs: e, status: 'BLOCK', reason: ps.reason });
      } else if (st === 'BOOKED' || st === 'OCCUPIED' || st === 'BOOKING') {
        list.push({ startMs: s, endMs: e, status: 'BOOKED' });
      } else if (st === 'HOLD' || st === 'PENDING') {
        list.push({ startMs: s, endMs: e, status: 'HOLD' });
      } else if (st === 'BUFFER' || st === 'CLEANING') {
        list.push({ startMs: s, endMs: e, status: 'BUFFER' });
      }
    }
  }

  for (const blk of room.blocks) {
    const s = Date.parse(blk.startAt);
    const e = Date.parse(blk.endAt);
    if (!Number.isNaN(s) && !Number.isNaN(e) && e > s) {
      list.push({ startMs: s, endMs: e, status: 'BLOCK', reason: blk.reason });
    }
  }

  const bufferMs = Math.max(0, bufferMinutes) * 60_000;
  for (const bk of room.bookings) {
    const s = Date.parse(bk.checkIn);
    const e = Date.parse(bk.checkOut);
    if (!Number.isNaN(s) && !Number.isNaN(e) && e > s) {
      const isHold = bk.status.toUpperCase() === 'PENDING';
      list.push({
        startMs: s,
        endMs: e,
        status: isHold ? 'HOLD' : 'BOOKED',
      });
      if (bufferMs > 0) {
        list.push({
          startMs: e,
          endMs: e + bufferMs,
          status: 'BUFFER',
        });
      }
    }
  }

  list.sort((a, b) => a.startMs - b.startMs);
  return list;
}

function evaluateSlotStatus(
  room: TimelineRoom,
  slot: TimeSlotColumn,
  nowMs: number,
  bufferMinutes: number,
  isEn: boolean
): SlotEvaluation {
  if (slot.startMs < nowMs) {
    return {
      status: 'PAST',
      tooltip: isEn ? 'Past time' : 'Đã qua',
    };
  }

  const intervals = collectBusyIntervals(room, bufferMinutes);
  let matched: BusyIntervalItem | null = null;
  const priority: Record<BusyIntervalItem['status'], number> = {
    BLOCK: 4,
    BOOKED: 3,
    HOLD: 2,
    BUFFER: 1,
  };

  for (const item of intervals) {
    if (slot.startMs < item.endMs && slot.endMs > item.startMs) {
      if (!matched || priority[item.status] > priority[matched.status]) {
        matched = item;
      }
    }
  }

  if (matched) {
    if (matched.status === 'BLOCK') {
      return {
        status: 'BLOCK',
        tooltip: matched.reason
          ? `${isEn ? 'Maintenance' : 'Bảo trì'}: ${matched.reason}`
          : isEn
            ? 'Maintenance'
            : 'Bảo trì',
      };
    }
    if (matched.status === 'BOOKED') {
      return {
        status: 'BOOKED',
        tooltip: isEn
          ? `Booked (${formatVnHm(new Date(matched.startMs))}–${formatVnHm(new Date(matched.endMs))})`
          : `Đã kín (${formatVnHm(new Date(matched.startMs))}–${formatVnHm(new Date(matched.endMs))})`,
      };
    }
    if (matched.status === 'HOLD') {
      return {
        status: 'HOLD',
        tooltip: isEn
          ? `On hold (${formatVnHm(new Date(matched.startMs))}–${formatVnHm(new Date(matched.endMs))})`
          : `Đang giữ chỗ (${formatVnHm(new Date(matched.startMs))}–${formatVnHm(new Date(matched.endMs))})`,
      };
    }
    return {
      status: 'BUFFER',
      tooltip: isEn
        ? `Cleaning (${formatVnHm(new Date(matched.startMs))}–${formatVnHm(new Date(matched.endMs))})`
        : `Dọn phòng (${formatVnHm(new Date(matched.startMs))}–${formatVnHm(new Date(matched.endMs))})`,
    };
  }

  return {
    status: 'FREE',
    tooltip: `${slot.timeStr}–${slot.endTimeStr}`,
  };
}

function checkRangeCollision(
  room: TimelineRoom,
  startAt: Date,
  endAt: Date,
  nowMs: number,
  bufferMinutes: number,
  isEn: boolean
): CollisionInfo | null {
  const startMs = startAt.getTime();
  const endMs = endAt.getTime();

  if (startMs < nowMs - 5 * 60_000) {
    return {
      status: 'PAST',
      detail: isEn ? 'Start time has already passed' : 'Giờ nhận phòng đã qua',
    };
  }

  const intervals = collectBusyIntervals(room, bufferMinutes);
  const priority: Record<BusyIntervalItem['status'], number> = {
    BLOCK: 4,
    BOOKED: 3,
    HOLD: 2,
    BUFFER: 1,
  };
  let best: BusyIntervalItem | null = null;
  for (const item of intervals) {
    if (startMs < item.endMs && endMs > item.startMs) {
      if (!best || priority[item.status] > priority[best.status]) {
        best = item;
      }
    }
  }

  if (!best) return null;

  if (best.status === 'BLOCK') {
    return {
      status: 'BLOCK',
      detail: best.reason
        ? `${isEn ? 'Maintenance' : 'Bảo trì'}: ${best.reason}`
        : isEn
          ? 'Maintenance'
          : 'Bảo trì',
    };
  }
  if (best.status === 'BOOKED') {
    return {
      status: 'BOOKED',
      detail: isEn
        ? `Booked ${formatVnHm(new Date(best.startMs))}–${formatVnHm(new Date(best.endMs))}`
        : `Đã kín ${formatVnHm(new Date(best.startMs))}–${formatVnHm(new Date(best.endMs))}`,
    };
  }
  if (best.status === 'HOLD') {
    return {
      status: 'HOLD',
      detail: isEn
        ? `On hold ${formatVnHm(new Date(best.startMs))}–${formatVnHm(new Date(best.endMs))}`
        : `Đang giữ chỗ ${formatVnHm(new Date(best.startMs))}–${formatVnHm(new Date(best.endMs))}`,
    };
  }
  return {
    status: 'BUFFER',
    detail: isEn
      ? `Cleaning until ${formatVnHm(new Date(best.endMs))}`
      : `Đang dọn đến ${formatVnHm(new Date(best.endMs))}`,
  };
}

function getUnavailablePillLabel(
  room: TimelineRoom,
  startAt: Date,
  endAt: Date,
  nowMs: number,
  bufferMinutes: number,
  isEn: boolean
): string | null {
  const startMs = startAt.getTime();
  const endMs = endAt.getTime();

  if (startMs < nowMs - 5 * 60_000) {
    return isEn ? 'Selected time passed' : 'Khung giờ đã qua';
  }

  const intervals = collectBusyIntervals(room, bufferMinutes);
  const overlapping = intervals.filter(
    (item) => startMs < item.endMs && endMs > item.startMs
  );
  if (overlapping.length === 0) return null;

  // Determine primary status (BLOCK > BOOKED > HOLD > BUFFER)
  const priority: Record<BusyIntervalItem['status'], number> = {
    BLOCK: 4,
    BOOKED: 3,
    HOLD: 2,
    BUFFER: 1,
  };
  let primary = overlapping[0];
  for (const item of overlapping) {
    if (priority[item.status] > priority[primary.status]) {
      primary = item;
    }
  }

  // Chain contiguous/overlapping busy intervals starting from primary to find the true next free time
  let freeAtMs = primary.endMs;
  let extended = true;
  while (extended) {
    extended = false;
    for (const item of intervals) {
      if (item.startMs <= freeAtMs && item.endMs > freeAtMs) {
        freeAtMs = item.endMs;
        extended = true;
      }
    }
  }

  const startDateStr = getVietnamDateParts(startAt).dateStr;
  const freeDateParts = getVietnamDateParts(new Date(freeAtMs));
  const freeTimeText =
    freeDateParts.dateStr === startDateStr
      ? `${pad2(freeDateParts.hour)}:${pad2(freeDateParts.minute)}`
      : `${pad2(freeDateParts.hour)}:${pad2(freeDateParts.minute)} (${formatShortDate(freeDateParts.dateStr)})`;

  if (primary.status === 'BLOCK') {
    const durationHrs = (freeAtMs - primary.startMs) / 3_600_000;
    if (durationHrs >= 20) {
      return isEn ? 'Maintenance' : 'Bảo trì';
    }
    return isEn
      ? `Maintenance until ${freeTimeText}`
      : `Bảo trì đến ${freeTimeText}`;
  }
  if (primary.status === 'BUFFER') {
    return isEn
      ? `Cleaning until ${freeTimeText}`
      : `Đang dọn đến ${freeTimeText}`;
  }
  if (primary.status === 'HOLD') {
    return isEn
      ? `On hold until ${freeTimeText}`
      : `Đang giữ chỗ đến ${freeTimeText}`;
  }
  return isEn ? `Booked until ${freeTimeText}` : `Đã kín đến ${freeTimeText}`;
}

function normalizeApiRooms(
  payload: unknown,
  fallbackRooms: TimelineRoom[]
): TimelineRoom[] | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  let rawList: unknown = null;
  if (Array.isArray(obj.rooms)) {
    rawList = obj.rooms;
  } else if (
    obj.data &&
    typeof obj.data === 'object' &&
    Array.isArray((obj.data as Record<string, unknown>).rooms)
  ) {
    rawList = (obj.data as Record<string, unknown>).rooms;
  } else if (Array.isArray(obj.data)) {
    rawList = obj.data;
  } else if (Array.isArray(payload)) {
    rawList = payload;
  }

  if (!Array.isArray(rawList)) return null;

  const fallbackById = new Map(fallbackRooms.map((r) => [r.id, r]));

  return rawList
    .map((entry): TimelineRoom | null => {
      if (!entry || typeof entry !== 'object') return null;
      const r = entry as Record<string, unknown>;
      const id = String(r.id ?? r.roomId ?? '');
      if (!id) return null;
      const fb = fallbackById.get(id);

      const propRaw =
        r.property && typeof r.property === 'object'
          ? (r.property as Record<string, unknown>)
          : null;

      const rawBookings = Array.isArray(r.bookings) ? r.bookings : [];
      const bookings: TimelineBookingInterval[] = rawBookings
        .map((b, idx): TimelineBookingInterval | null => {
          if (!b || typeof b !== 'object') return null;
          const bo = b as Record<string, unknown>;
          const ci = String(bo.checkIn ?? bo.startAt ?? '');
          const co = String(bo.checkOut ?? bo.endAt ?? '');
          if (!ci || !co) return null;
          return {
            id: String(bo.id ?? `bk-${idx}`),
            checkIn: ci,
            checkOut: co,
            status: String(bo.status ?? 'CONFIRMED'),
          };
        })
        .filter((x): x is TimelineBookingInterval => x !== null);

      const rawBlocks = Array.isArray(r.blocks)
        ? r.blocks
        : Array.isArray(r.roomBlocks)
          ? r.roomBlocks
          : [];
      const blocks: TimelineBlockInterval[] = rawBlocks
        .map((blk, idx): TimelineBlockInterval | null => {
          if (!blk || typeof blk !== 'object') return null;
          const bo = blk as Record<string, unknown>;
          const sa = String(bo.startAt ?? '');
          const ea = String(bo.endAt ?? '');
          if (!sa || !ea) return null;
          return {
            id: String(bo.id ?? `blk-${idx}`),
            startAt: sa,
            endAt: ea,
            reason: typeof bo.reason === 'string' ? bo.reason : null,
          };
        })
        .filter((x): x is TimelineBlockInterval => x !== null);

      const rawSlots = Array.isArray(r.slots)
        ? r.slots
        : Array.isArray(r.busyIntervals)
          ? r.busyIntervals
          : [];
      const precomputedSlots: TimelineApiSlot[] = rawSlots
        .map((s): TimelineApiSlot | null => {
          if (!s || typeof s !== 'object') return null;
          const so = s as Record<string, unknown>;
          const sa = String(so.startAt ?? so.start ?? '');
          const ea = String(so.endAt ?? so.end ?? '');
          const rawSt = String(so.status ?? so.kind ?? 'FREE').toUpperCase();
          if (!sa || !ea) return null;
          const mappedStatus =
            rawSt === 'BOOKING'
              ? 'BOOKED'
              : rawSt === 'PENDING'
                ? 'HOLD'
                : rawSt;
          return {
            startAt: sa,
            endAt: ea,
            status: mappedStatus,
            reason: typeof so.reason === 'string' ? so.reason : null,
          };
        })
        .filter((x): x is TimelineApiSlot => x !== null);

      const images = Array.isArray(r.images)
        ? r.images.filter((x): x is string => typeof x === 'string')
        : fb?.images ?? [];

      return {
        id,
        propertyId: String(r.propertyId ?? propRaw?.id ?? fb?.propertyId ?? ''),
        name: String(r.name ?? fb?.name ?? 'Room'),
        nameEn: typeof r.nameEn === 'string' ? r.nameEn : fb?.nameEn ?? null,
        description:
          typeof r.description === 'string'
            ? r.description
            : fb?.description ?? null,
        descriptionEn:
          typeof r.descriptionEn === 'string'
            ? r.descriptionEn
            : fb?.descriptionEn ?? null,
        roomType: String(r.roomType ?? fb?.roomType ?? 'STANDARD'),
        capacity:
          typeof r.capacity === 'number' ? r.capacity : fb?.capacity ?? 2,
        area: typeof r.area === 'string' ? r.area : fb?.area ?? null,
        bedType:
          typeof r.bedType === 'string' ? r.bedType : fb?.bedType ?? null,
        bedTypeEn:
          typeof r.bedTypeEn === 'string' ? r.bedTypeEn : fb?.bedTypeEn ?? null,
        images,
        status: String(r.status ?? fb?.status ?? 'AVAILABLE'),
        price: typeof r.price === 'number' ? r.price : fb?.price ?? 0,
        price2h:
          typeof r.price2h === 'number' ? r.price2h : fb?.price2h ?? null,
        price4h:
          typeof r.price4h === 'number' ? r.price4h : fb?.price4h ?? null,
        priceDaytime:
          typeof r.priceDaytime === 'number'
            ? r.priceDaytime
            : fb?.priceDaytime ?? null,
        priceOvernight:
          typeof r.priceOvernight === 'number'
            ? r.priceOvernight
            : fb?.priceOvernight ?? null,
        weekendMultiplier:
          typeof r.weekendMultiplier === 'number'
            ? r.weekendMultiplier
            : fb?.weekendMultiplier ?? 1.0,
        hourlyRate:
          typeof r.hourlyRate === 'number'
            ? r.hourlyRate
            : fb?.hourlyRate ?? null,
        weekendHourlyRate:
          typeof r.weekendHourlyRate === 'number'
            ? r.weekendHourlyRate
            : fb?.weekendHourlyRate ?? null,
        cleaningBufferMinutes:
          typeof r.cleaningBufferMinutes === 'number'
            ? r.cleaningBufferMinutes
            : fb?.cleaningBufferMinutes ?? null,
        sortOrder:
          typeof r.sortOrder === 'number' ? r.sortOrder : fb?.sortOrder ?? 0,
        property: {
          id: String(propRaw?.id ?? fb?.property.id ?? r.propertyId ?? ''),
          slug: String(
            propRaw?.slug ?? r.propertySlug ?? fb?.property.slug ?? ''
          ),
          name: String(
            propRaw?.name ?? r.propertyName ?? fb?.property.name ?? ''
          ),
          nameEn:
            typeof propRaw?.nameEn === 'string'
              ? propRaw.nameEn
              : typeof r.propertyNameEn === 'string'
                ? r.propertyNameEn
                : fb?.property.nameEn ?? null,
          cleaningBufferMinutes:
            typeof propRaw?.cleaningBufferMinutes === 'number'
              ? propRaw.cleaningBufferMinutes
              : fb?.property.cleaningBufferMinutes ?? null,
        },
        bookings,
        blocks,
        precomputedSlots:
          precomputedSlots.length > 0 ? precomputedSlots : undefined,
      };
    })
    .filter((x): x is TimelineRoom => x !== null);
}

function mergeNormalizedRoomChunks(
  chunks: TimelineRoom[][]
): TimelineRoom[] {
  if (chunks.length === 0) return [];
  if (chunks.length === 1) return chunks[0];

  const byId = new Map<string, TimelineRoom>();
  const slotKeysByRoom = new Map<string, Set<string>>();
  const orderedIds: string[] = [];

  for (const list of chunks) {
    for (const room of list) {
      const existing = byId.get(room.id);
      if (!existing) {
        const slots = room.precomputedSlots ? [...room.precomputedSlots] : [];
        const keys = new Set(
          slots.map((s) => `${s.startAt}|${s.endAt}|${s.status}`)
        );
        byId.set(room.id, {
          ...room,
          precomputedSlots: slots.length > 0 ? slots : undefined,
        });
        slotKeysByRoom.set(room.id, keys);
        orderedIds.push(room.id);
      } else if (room.precomputedSlots && room.precomputedSlots.length > 0) {
        const keys = slotKeysByRoom.get(room.id)!;
        const mergedSlots = existing.precomputedSlots
          ? [...existing.precomputedSlots]
          : [];
        for (const s of room.precomputedSlots) {
          const key = `${s.startAt}|${s.endAt}|${s.status}`;
          if (!keys.has(key)) {
            keys.add(key);
            mergedSlots.push(s);
          }
        }
        existing.precomputedSlots =
          mergedSlots.length > 0 ? mergedSlots : undefined;
      }
    }
  }

  return orderedIds
    .map((id) => byId.get(id))
    .filter((r): r is TimelineRoom => Boolean(r));
}

interface ExpandedSlotPickerProps {
  card: RoomCardData;
  detailedSlots: TimeSlotColumn[];
  startAt: Date;
  endAt: Date;
  fromDateStr: string;
  fromTimeStr: string;
  toDateStr: string;
  toTimeStr: string;
  selectedDate: string;
  todayVN: string;
  tomorrowVN: string;
  nowMs: number;
  timeOptions: string[];
  extraHourPrice: number;
  stayWindowSummary: string;
  isEn: boolean;
  isPickingThisRoom: boolean;
  roomHint: string | null;
  hoverSlotMs: number | null;
  onHoverSlot: (ms: number | null) => void;
  onDonePicking: () => void;
  onCustomFromChange: (dateStr: string, timeStr: string) => void;
  onCustomToChange: (dateStr: string, timeStr: string) => void;
  onQuickAdjustEndHours: (room: TimelineRoom, deltaHours: number) => void;
  onSlotClick: (
    room: TimelineRoom,
    slot: TimeSlotColumn,
    evalResult: SlotEvaluation
  ) => void;
}

function ExpandedSlotPicker({
  card,
  detailedSlots,
  startAt,
  endAt,
  fromDateStr,
  fromTimeStr,
  toDateStr,
  toTimeStr,
  selectedDate,
  todayVN,
  tomorrowVN,
  nowMs,
  timeOptions,
  extraHourPrice,
  stayWindowSummary,
  isEn,
  isPickingThisRoom,
  roomHint,
  hoverSlotMs,
  onHoverSlot,
  onDonePicking,
  onCustomFromChange,
  onCustomToChange,
  onQuickAdjustEndHours,
  onSlotClick,
}: ExpandedSlotPickerProps) {
  const { room, bufferMinutes, quote, collision } = card;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isRoomFreeForRange = collision === null;

  const nextSelectedDate = useMemo(
    () => addDaysToDateStr(selectedDate, 1),
    [selectedDate]
  );

  // Group future detailed slots cleanly by dateStr (skip past hours on today)
  const dayGroups = useMemo(() => {
    const groups: {
      dateStr: string;
      headerLabel: string;
      slots: TimeSlotColumn[];
    }[] = [];
    for (const slot of detailedSlots) {
      if (slot.startMs < nowMs && slot.startMs !== startAt.getTime()) {
        continue;
      }
      let grp = groups[groups.length - 1];
      if (!grp || grp.dateStr !== slot.dateStr) {
        let headerLabel: string;
        if (slot.dateStr === todayVN) {
          headerLabel = isEn
            ? `Today ${formatShortDate(slot.dateStr)}`
            : `Hôm nay ${formatShortDate(slot.dateStr)}`;
        } else if (slot.dateStr === tomorrowVN) {
          headerLabel = isEn
            ? `Tomorrow ${formatShortDate(slot.dateStr)}`
            : `Ngày mai ${formatShortDate(slot.dateStr)}`;
        } else {
          headerLabel = formatDateWithWeekday(slot.dateStr, isEn);
        }
        grp = { dateStr: slot.dateStr, headerLabel, slots: [] };
        groups.push(grp);
      }
      grp.slots.push(slot);
    }
    return groups;
  }, [detailedSlots, nowMs, startAt, todayVN, tomorrowVN, isEn]);

  const checkInDateOptions = useMemo(() => {
    const set = new Set<string>([selectedDate, nextSelectedDate]);
    if (fromDateStr) set.add(fromDateStr);
    return Array.from(set).sort();
  }, [selectedDate, nextSelectedDate, fromDateStr]);

  const checkOutDateOptions = useMemo(() => {
    const set = new Set<string>([selectedDate, nextSelectedDate]);
    if (toDateStr) {
      set.add(toDateStr);
      const prevTo = addDaysToDateStr(toDateStr, -1);
      if (prevTo >= fromDateStr) set.add(prevTo);
      set.add(addDaysToDateStr(toDateStr, 1));
    }
    return Array.from(set)
      .filter((d) => d >= fromDateStr)
      .sort();
  }, [selectedDate, nextSelectedDate, toDateStr, fromDateStr]);

  // Auto-scroll smoothly on mount/expand so the Check-in ("Vào") slot is clearly visible
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const frameId = requestAnimationFrame(() => {
      const target =
        container.querySelector<HTMLElement>('[data-checkin-slot="true"]') ??
        container.querySelector<HTMLElement>('[data-first-free-slot="true"]');
      if (!target) return;
      const containerRect = container.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const desiredLeft =
        container.scrollLeft + (targetRect.left - containerRect.left) - 24;
      container.scrollTo({
        left: Math.max(0, desiredLeft),
        behavior: 'smooth',
      });
    });
    return () => cancelAnimationFrame(frameId);
  }, [room.id, selectedDate]);

  const handleScrollStep = (direction: -1 | 1) => {
    const container = scrollRef.current;
    if (!container) return;
    container.scrollBy({
      left: direction * 240,
      behavior: 'smooth',
    });
  };

  const extraHourShort = formatCompactK(extraHourPrice, isEn);
  const canDecrease1h = endAt.getTime() - 60 * 60_000 > startAt.getTime();
  let firstFreeMarked = false;

  return (
    <div className="pt-2.5 border-t border-[#cba858]/20 space-y-3">
      {/* Top 2 clear editable summary boxes: Nhận phòng + Trả phòng with -1h / +1h */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {/* Check-in box */}
        <div className="bg-[#FDFBF7] border border-[#cba858]/35 rounded-lg px-2.5 py-2 flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8a6d29]">
            {isEn ? 'Check-in' : 'Nhận phòng'}
          </span>
          <div className="flex items-center gap-1.5 font-semibold text-[#171310]">
            <select
              aria-label={isEn ? 'Check-in date' : 'Ngày nhận phòng'}
              value={fromDateStr}
              onChange={(e) => onCustomFromChange(e.target.value, fromTimeStr)}
              className="text-base md:text-sm min-h-[44px] sm:min-h-0 bg-transparent focus:outline-none cursor-pointer text-[#171310]"
            >
              {checkInDateOptions.map((d) => (
                <option key={d} value={d}>
                  {formatDateWithWeekday(d, isEn)}
                </option>
              ))}
            </select>
            <span className="text-[#cba858]">•</span>
            <select
              aria-label={isEn ? 'Check-in time' : 'Giờ nhận phòng'}
              value={
                timeOptions.includes(fromTimeStr) ? fromTimeStr : timeOptions[0]
              }
              onChange={(e) => onCustomFromChange(fromDateStr, e.target.value)}
              className="text-base md:text-sm min-h-[44px] sm:min-h-0 bg-transparent focus:outline-none cursor-pointer text-[#171310]"
            >
              {timeOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Check-out box + compact -1h / +1h (+80k) quick-adjust */}
        <div className="bg-[#FDFBF7] border border-[#cba858]/35 rounded-lg px-2.5 py-2 flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8a6d29]">
              {isEn ? 'Check-out' : 'Trả phòng'}
            </span>
            <div className="inline-flex items-center gap-1.5 sm:gap-1">
              <button
                type="button"
                disabled={!canDecrease1h}
                onClick={() => onQuickAdjustEndHours(room, -1)}
                title={isEn ? '1 hour earlier' : 'Giảm 1 giờ'}
                className="min-h-[40px] min-w-[44px] sm:min-h-0 sm:min-w-0 px-2.5 sm:px-1.5 py-1.5 sm:py-0.5 rounded-md sm:rounded border border-[#cba858]/40 bg-white text-xs sm:text-[10px] font-bold text-[#5a4a37] hover:bg-[#cba858]/20 hover:border-[#cba858] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                -1h
              </button>
              <button
                type="button"
                onClick={() => onQuickAdjustEndHours(room, 1)}
                title={
                  isEn
                    ? `Add 1 extra hour (+${formatMoney(extraHourPrice, true)})`
                    : `Thêm 1 giờ (+${formatMoney(extraHourPrice, false)})`
                }
                className="min-h-[40px] sm:min-h-0 px-2.5 sm:px-2 py-1.5 sm:py-0.5 rounded-md sm:rounded border border-[#cba858]/70 bg-white text-xs sm:text-[10px] font-bold text-[#171310] hover:bg-[#cba858] hover:border-[#cba858] transition-colors cursor-pointer whitespace-nowrap"
              >
                +1h (+{extraHourShort})
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 font-semibold text-[#171310]">
            <select
              aria-label={isEn ? 'Check-out date' : 'Ngày trả phòng'}
              value={toDateStr}
              onChange={(e) => onCustomToChange(e.target.value, toTimeStr)}
              className="text-base md:text-sm min-h-[44px] sm:min-h-0 bg-transparent focus:outline-none cursor-pointer text-[#171310]"
            >
              {checkOutDateOptions.map((d) => (
                <option key={d} value={d}>
                  {formatDateWithWeekday(d, isEn)}
                </option>
              ))}
            </select>
            <span className="text-[#cba858]">•</span>
            <select
              aria-label={isEn ? 'Check-out time' : 'Giờ trả phòng'}
              value={
                timeOptions.includes(toTimeStr) ? toTimeStr : timeOptions[0]
              }
              onChange={(e) => onCustomToChange(toDateStr, e.target.value)}
              className="text-base md:text-sm min-h-[44px] sm:min-h-0 bg-transparent focus:outline-none cursor-pointer text-[#171310]"
            >
              {timeOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <span className="inline-flex items-center self-start px-2 py-0.5 rounded-full bg-[#f5efe2] border border-[#cba858]/30 text-[10px] font-semibold text-[#7c5c19]">
            {isEn
              ? `Extra hour: +${formatMoney(extraHourPrice, true)}/h`
              : `Giờ thêm: +${formatMoney(extraHourPrice, false)}/giờ`}
          </span>
        </div>
      </div>

      {/* Helper prompt + scroll hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-[#5a4a37]">
          {isPickingThisRoom ? (
            <span className="text-[#8a6d29] font-semibold">
              {isEn
                ? `Check-in ${formatVnDateHm(startAt)} — tap check-out hour`
                : `Giờ vào ${formatVnDateHm(startAt)} — bấm chọn giờ trả phòng`}
            </span>
          ) : isEn ? (
            'Tap check-in hour, then tap check-out hour'
          ) : (
            'Bấm giờ nhận phòng, rồi bấm giờ trả phòng'
          )}
        </span>
        {isPickingThisRoom && (
          <button
            type="button"
            onClick={onDonePicking}
            className="text-[11px] font-semibold text-[#8a6d29] underline cursor-pointer"
          >
            {isEn ? 'Done' : 'Xong'}
          </button>
        )}
      </div>

      {roomHint && (
        <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5">
          {roomHint}
        </p>
      )}

      {/* Single clean visual slot picker grouped under day headers with subtle ‹ › scroll buttons */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleScrollStep(-1)}
          aria-label={isEn ? 'Scroll earlier hours' : 'Xem giờ trước'}
          className="w-10 sm:w-6 h-11 min-h-[44px] rounded-md border border-[#cba858]/30 bg-[#FDFBF7] hover:bg-[#cba858]/15 hover:border-[#cba858] text-[#5a4a37] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
        >
          <ChevronLeft size={14} />
        </button>

        <div
          ref={scrollRef}
          className="flex-1 min-w-0 overflow-x-auto pb-1.5 [scrollbar-width:thin] [scrollbar-color:rgba(203,168,88,0.45)_transparent] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#cba858]/40 hover:[&::-webkit-scrollbar-thumb]:bg-[#cba858]/70"
          onMouseLeave={() => onHoverSlot(null)}
        >
          <div className="inline-flex items-start min-w-max">
            {dayGroups.map((group, groupIdx) => (
              <div
                key={group.dateStr}
                className={`flex flex-col gap-1.5 ${
                  groupIdx > 0
                    ? 'ml-2 pl-2.5 border-l border-[#cba858]/35'
                    : ''
                }`}
              >
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8a6d29] px-0.5 select-none">
                  {group.headerLabel}
                </span>
                <div className="inline-flex gap-1">
                  {group.slots.map((slot) => {
                    const evalRes = evaluateSlotStatus(
                      room,
                      slot,
                      nowMs,
                      bufferMinutes,
                      isEn
                    );

                    const isCheckInSlot =
                      slot.startMs === startAt.getTime() &&
                      (isRoomFreeForRange || isPickingThisRoom);
                    const isCheckOutSlot =
                      !isPickingThisRoom &&
                      isRoomFreeForRange &&
                      slot.startMs === endAt.getTime();
                    const isMiddleStaySlot =
                      !isPickingThisRoom &&
                      isRoomFreeForRange &&
                      evalRes.status === 'FREE' &&
                      slot.startMs > startAt.getTime() &&
                      slot.startMs < endAt.getTime();

                    const isHoverOut =
                      isPickingThisRoom &&
                      hoverSlotMs !== null &&
                      slot.startMs === hoverSlotMs &&
                      slot.startMs > startAt.getTime();
                    const isHoverMiddle =
                      isPickingThisRoom &&
                      hoverSlotMs !== null &&
                      evalRes.status === 'FREE' &&
                      slot.startMs > startAt.getTime() &&
                      slot.startMs < hoverSlotMs;

                    const canBeCheckoutBoundary =
                      isPickingThisRoom &&
                      slot.startMs > startAt.getTime() &&
                      evalRes.status !== 'PAST' &&
                      checkRangeCollision(
                        room,
                        startAt,
                        slot.start,
                        nowMs,
                        bufferMinutes,
                        isEn
                      ) === null;

                    const isClickable =
                      evalRes.status === 'FREE' || canBeCheckoutBoundary;

                    const isFirstFree =
                      !firstFreeMarked && evalRes.status === 'FREE';
                    if (isFirstFree) firstFreeMarked = true;

                    let btnClass =
                      'w-11 h-12 rounded-md border flex flex-col items-center justify-center text-[10px] font-semibold transition-all select-none shrink-0 ';

                    if (isCheckInSlot) {
                      btnClass +=
                        'bg-[#171310] border-[#171310] text-[#e6c88a] shadow-sm cursor-pointer ring-1 ring-[#cba858]/60';
                    } else if (isCheckOutSlot) {
                      btnClass +=
                        'bg-[#fdf6e3] border-2 border-[#b88d2f] text-[#171310] shadow-xs ' +
                        (isClickable ? 'cursor-pointer' : 'cursor-default');
                    } else if (isHoverOut && isClickable) {
                      btnClass +=
                        'bg-[#fdf6e3] border-2 border-[#cba858] text-[#171310] cursor-pointer';
                    } else if (isMiddleStaySlot) {
                      btnClass +=
                        'bg-[#cba858]/25 border-[#cba858]/55 text-[#2C261F] hover:bg-[#cba858]/35 cursor-pointer';
                    } else if (isHoverMiddle) {
                      btnClass +=
                        'bg-[#cba858]/20 border-[#cba858]/50 text-[#2C261F] cursor-pointer';
                    } else if (evalRes.status === 'PAST') {
                      btnClass +=
                        'bg-stone-100 border-stone-200 text-stone-300 cursor-not-allowed';
                    } else if (
                      evalRes.status === 'BOOKED' ||
                      evalRes.status === 'HOLD' ||
                      evalRes.status === 'BUFFER' ||
                      evalRes.status === 'BLOCK'
                    ) {
                      btnClass += canBeCheckoutBoundary
                        ? 'bg-[#25201b]/85 border-[#cba858]/70 text-[#e6c88a] cursor-pointer'
                        : 'bg-[#25201b]/80 border-[#25201b]/80 text-[#e6c88a]/70 cursor-not-allowed';
                    } else {
                      btnClass +=
                        'bg-[#FDFBF7] border-[#cba858]/35 text-[#2C261F] hover:bg-[#cba858]/15 hover:border-[#cba858] cursor-pointer';
                    }

                    let subLabel: React.ReactNode = '';
                    if (isCheckInSlot) {
                      subLabel = (
                        <span className="text-[9px] font-bold tracking-wide text-[#e6c88a]">
                          {isEn ? 'In' : 'Vào'}
                        </span>
                      );
                    } else if (isCheckOutSlot || (isHoverOut && isClickable)) {
                      subLabel = (
                        <span className="text-[9px] font-bold tracking-wide text-[#8a6d29]">
                          {isEn ? 'Out' : 'Ra'}
                        </span>
                      );
                    } else if (isMiddleStaySlot || isHoverMiddle) {
                      subLabel = (
                        <span
                          aria-hidden="true"
                          className="w-3 h-[2px] rounded-full bg-[#b88d2f]/60 block"
                        />
                      );
                    } else if (
                      evalRes.status === 'BOOKED' ||
                      evalRes.status === 'HOLD' ||
                      evalRes.status === 'BUFFER' ||
                      evalRes.status === 'BLOCK'
                    ) {
                      subLabel = isEn ? 'Full' : 'Kín';
                    }

                    return (
                      <button
                        key={slot.index}
                        type="button"
                        data-checkin-slot={isCheckInSlot ? 'true' : undefined}
                        data-first-free-slot={isFirstFree ? 'true' : undefined}
                        disabled={!isClickable}
                        title={
                          isCheckInSlot
                            ? isEn
                              ? `Check-in: ${slot.timeStr}`
                              : `Giờ nhận phòng: ${slot.timeStr}`
                            : isCheckOutSlot
                              ? isEn
                                ? `Check-out: ${slot.timeStr}`
                                : `Giờ trả phòng: ${slot.timeStr}`
                              : canBeCheckoutBoundary &&
                                  evalRes.status !== 'FREE'
                                ? isEn
                                  ? `Select ${slot.timeStr} as check-out`
                                  : `Chọn ${slot.timeStr} làm giờ trả phòng`
                                : evalRes.tooltip
                        }
                        onClick={() => onSlotClick(room, slot, evalRes)}
                        onMouseEnter={() => {
                          if (isPickingThisRoom && isClickable) {
                            onHoverSlot(slot.startMs);
                          }
                        }}
                        className={btnClass}
                      >
                        <span className="leading-none">{slot.timeStr}</span>
                        <span className="mt-1 leading-none text-[9px] font-medium opacity-85 h-3 flex items-center justify-center">
                          {subLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleScrollStep(1)}
          aria-label={isEn ? 'Scroll later hours' : 'Xem giờ sau'}
          className="w-10 sm:w-6 h-11 min-h-[44px] rounded-md border border-[#cba858]/30 bg-[#FDFBF7] hover:bg-[#cba858]/15 hover:border-[#cba858] text-[#5a4a37] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      {/* Crisp 1-line summary beneath */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] border ${
          isRoomFreeForRange
            ? 'bg-[#FDFBF7] border-[#cba858]/30 text-[#2C261F]'
            : 'bg-amber-50/80 border-amber-200 text-amber-900'
        }`}
      >
        <span className="font-medium">
          <strong className="text-[#8a6d29]">
            {isEn ? 'Selected:' : 'Đã chọn:'}
          </strong>{' '}
          {stayWindowSummary}
          {quote && (
            <>
              {' — '}
              <strong className="text-[#171310]">
                {formatMoney(quote.totalPrice, isEn)}
              </strong>
            </>
          )}
        </span>
        {collision && (
          <span className="text-[10px] font-semibold text-amber-800">
            {collision.detail}
          </span>
        )}
      </div>
    </div>
  );
}

export function CinemaRoomTimeline({
  properties,
  initialRooms,
  combos,
  overrides,
  specialDateRules,
  settings,
  initialDate,
  initialLocation,
  initialGuests,
  initialStartAt,
  initialEndAt,
  initialPresetCode,
  initialRoomId,
  serverNowIso,
  locale,
}: CinemaRoomTimelineProps) {
  const isEn = locale === 'en';
  const stepMinutes = settings.slotStepMinutes === 30 ? 30 : 60;
  const stepMs = stepMinutes * 60_000;
  const openHour = Math.max(0, Math.min(23, settings.openHour ?? 0));
  const weekendDays =
    settings.weekendDays && settings.weekendDays.length > 0
      ? settings.weekendDays
      : DEFAULT_WEEKEND_DAYS;

  const activeCombos = useMemo(() => {
    const src = combos.length > 0 ? combos : DEFAULT_FALLBACK_COMBOS;
    return [...src]
      .filter((c) => c.isActive !== false)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [combos]);

  const [nowMs, setNowMs] = useState<number>(() =>
    serverNowIso ? Date.parse(serverNowIso) : Date.now()
  );

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  const todayVN = useMemo(() => getVietnamTodayStr(new Date(nowMs)), [nowMs]);
  const tomorrowVN = useMemo(() => addDaysToDateStr(todayVN, 1), [todayVN]);

  const [selectedProperty, setSelectedProperty] = useState<string>(
    initialLocation || 'all'
  );
  const [selectedDate, setSelectedDate] = useState<string>(
    initialDate >= todayVN ? initialDate : todayVN
  );
  const [guests, setGuests] = useState<number>(Math.max(1, initialGuests || 2));

  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const fromDateInputRef = useRef<HTMLInputElement | null>(null);
  const toDateInputRef = useRef<HTMLInputElement | null>(null);

  // Initial [startAt, endAt] calculation (lazy initializer avoids impure Date.now during render)
  const [range, setRange] = useState<{ start: Date; end: Date }>(() => {
    if (initialStartAt && initialEndAt) {
      const s = new Date(initialStartAt);
      const e = new Date(initialEndAt);
      if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e > s) {
        return { start: s, end: e };
      }
    }
    const baseNow = serverNowIso ? Date.parse(serverNowIso) : Date.now();
    const defaultStart = snapNextFutureSlot(
      initialDate,
      baseNow,
      stepMinutes,
      openHour
    );
    const defaultEnd = new Date(defaultStart.getTime() + 3 * 60 * 60_000);
    return { start: defaultStart, end: defaultEnd };
  });
  const startAt = range.start;
  const endAt = range.end;

  const [activePresetCode, setActivePresetCode] = useState<string>(() => {
    if (initialPresetCode) return initialPresetCode;
    if (initialStartAt && initialEndAt) return 'CUSTOM';
    const has2h = activeCombos.some((c) => c.code === '2_HOURS');
    return has2h ? '2_HOURS' : 'CUSTOM';
  });
  const [dailyNights, setDailyNights] = useState<number>(() => {
    if (initialStartAt && initialEndAt) {
      const s = new Date(initialStartAt);
      const e = new Date(initialEndAt);
      if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e > s) {
        const diff = diffCalendarDays(
          getVietnamDateParts(s).dateStr,
          getVietnamDateParts(e).dateStr
        );
        if (
          initialPresetCode?.toUpperCase() === 'DAILY' &&
          diff >= 1
        ) {
          return Math.max(1, Math.min(14, diff));
        }
      }
    }
    return 1;
  });
  const [customTimeOpen, setCustomTimeOpen] = useState<boolean>(false);
  const [apiExtraHourPrice, setApiExtraHourPrice] = useState<number | null>(
    null
  );

  const extraHourPrice = useMemo(() => {
    if (apiExtraHourPrice && apiExtraHourPrice > 0) return apiExtraHourPrice;
    return settings.extraHourPrice && settings.extraHourPrice > 0
      ? settings.extraHourPrice
      : 80000;
  }, [apiExtraHourPrice, settings.extraHourPrice]);

  const extraHourShort = useMemo(
    () => formatCompactK(extraHourPrice, isEn),
    [extraHourPrice, isEn]
  );

  const isDailyActive = activePresetCode.toUpperCase() === 'DAILY';
  const effectiveDailyNights = isDailyActive ? dailyNights : 1;

  const [allRooms, setAllRooms] = useState<TimelineRoom[]>(initialRooms);
  const [hasAllPropertiesLoaded, setHasAllPropertiesLoaded] = useState<boolean>(
    (initialLocation || 'all') === 'all'
  );
  const [isLoadingRooms, setIsLoadingRooms] = useState<boolean>(false);
  const [fetchWarning, setFetchWarning] = useState<string | null>(null);

  const rooms = useMemo(() => {
    if (selectedProperty === 'all') return allRooms;
    return allRooms.filter((r) => r.property.slug === selectedProperty);
  }, [allRooms, selectedProperty]);

  // Interactive per-room inline cinema picker state
  const [expandedPickerRoomId, setExpandedPickerRoomId] = useState<
    string | null
  >(null);
  const [clickPhase, setClickPhase] = useState<'idle' | 'picked_start'>('idle');
  const [pickingRoomId, setPickingRoomId] = useState<string | null>(
    initialRoomId ?? null
  );
  const [hoverSlotMs, setHoverSlotMs] = useState<number | null>(null);
  const [inlineRoomHint, setInlineRoomHint] = useState<{
    roomId: string;
    message: string;
  } | null>(null);

  // Unavailable section toggle (null = auto based on available count)
  const [unavailableManualOpen, setUnavailableManualOpen] = useState<
    boolean | null
  >(null);

  // Price Sheet Modal room
  const [priceSheetRoom, setPriceSheetRoom] = useState<TimelineRoom | null>(
    null
  );

  const didInitialFetchSkipRef = useRef<boolean>(false);

  // Close price sheet modal on Escape
  useEffect(() => {
    if (!priceSheetRoom) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPriceSheetRoom(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [priceSheetRoom]);

  // Plan how many 48h chunks to load from /api/availability so multi-night stays check real collisions accurately
  const availabilityFetchPlan = useMemo(() => {
    const dayStartMs = parseVietnamDateTime(selectedDate, '00:00').getTime();
    const neededHours = Math.max(
      1,
      Math.ceil((endAt.getTime() - dayStartMs) / 3_600_000)
    );
    if (neededHours <= 36) {
      return {
        hours: 36,
        chunks: 1,
        extendsBeyondLoadedHorizon: false,
      };
    }
    const maxChunks = 4; // Up to 192h (8 days) loaded directly; longer stays verified live at checkout
    const chunks = Math.min(maxChunks, Math.max(1, Math.ceil(neededHours / 48)));
    return {
      hours: 48,
      chunks,
      extendsBeyondLoadedHorizon: neededHours > chunks * 48,
    };
  }, [selectedDate, endAt]);

  // Fetch /api/availability with property=all whenever selectedDate, guests, or multi-day window chunks change
  // (property filtering is handled client-side so EVERY property chip has exact live counts with zero extra API calls)
  useEffect(() => {
    const matchesInitialAll =
      selectedDate === initialDate &&
      (initialLocation || 'all') === 'all' &&
      guests === Math.max(1, initialGuests || 2) &&
      availabilityFetchPlan.hours === 36 &&
      availabilityFetchPlan.chunks === 1;

    if (!didInitialFetchSkipRef.current) {
      didInitialFetchSkipRef.current = true;
      if (matchesInitialAll) return;
    }

    const controller = new AbortController();

    const loadAvailability = async () => {
      setIsLoadingRooms(true);
      setFetchWarning(null);
      try {
        const chunkIndices = Array.from(
          { length: availabilityFetchPlan.chunks },
          (_, idx) => idx
        );
        const responses = await Promise.all(
          chunkIndices.map(async (chunkIdx) => {
            const chunkDate =
              chunkIdx === 0
                ? selectedDate
                : addDaysToDateStr(selectedDate, chunkIdx * 2);
            const query = new URLSearchParams({
              date: chunkDate,
              hours: String(availabilityFetchPlan.hours),
              property: 'all',
              guests: String(guests),
            });
            const res = await fetch(`/api/availability?${query.toString()}`, {
              signal: controller.signal,
              cache: 'no-store',
            });
            if (!res.ok) {
              throw new Error(`HTTP_${res.status}`);
            }
            const json: unknown = await res.json();
            return json;
          })
        );

        const firstPayload = responses[0];
        if (firstPayload && typeof firstPayload === 'object') {
          const maybeSettings = (firstPayload as Record<string, unknown>)
            .settings;
          if (maybeSettings && typeof maybeSettings === 'object') {
            const rawExtra = (maybeSettings as Record<string, unknown>)
              .extraHourPrice;
            if (typeof rawExtra === 'number' && rawExtra > 0) {
              setApiExtraHourPrice(rawExtra);
            }
          }
        }

        const normalizedChunks = responses
          .map((json) => normalizeApiRooms(json, initialRooms))
          .filter((list): list is TimelineRoom[] => list !== null);

        if (normalizedChunks.length > 0) {
          setAllRooms(mergeNormalizedRoomChunks(normalizedChunks));
          setHasAllPropertiesLoaded(true);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const filtered = initialRooms.filter((r) => r.capacity >= guests);
        setAllRooms(filtered);
        setFetchWarning(
          isEn
            ? 'Could not refresh live availability; showing recent schedule.'
            : 'Không thể cập nhật lịch mới nhất; đang hiển thị dữ liệu gần nhất.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingRooms(false);
        }
      }
    };

    void loadAvailability();

    return () => {
      controller.abort();
    };
  }, [
    selectedDate,
    guests,
    availabilityFetchPlan.hours,
    availabilityFetchPlan.chunks,
    initialDate,
    initialLocation,
    initialGuests,
    initialRooms,
    isEn,
  ]);

  const fromParts = useMemo(() => getVietnamDateParts(startAt), [startAt]);
  const toParts = useMemo(() => getVietnamDateParts(endAt), [endAt]);
  const fromDateStr = fromParts.dateStr;
  const fromTimeStr = `${pad2(fromParts.hour)}:${pad2(fromParts.minute)}`;
  const toDateStr = toParts.dateStr;
  const toTimeStr = `${pad2(toParts.hour)}:${pad2(toParts.minute)}`;

  // Compact future-only hourly columns for mini availability strip on every room card
  // - Never renders past hours
  // - Today: starts from current/next VN hour up to 24h (extends into early next morning up to 10 slots if <6 remain)
  // - Future day: shows prime 08h→24h (16 slots), or 00h→24h only if booking starts before 08h
  const miniStripConfig = useMemo(() => {
    const dayOriginMs = parseVietnamDateTime(selectedDate, '00:00').getTime();
    const hourMs = 60 * 60_000;

    let startHourOffset: number;
    let totalSlots: number;

    if (selectedDate === todayVN) {
      const elapsedHours = Math.max(
        0,
        Math.ceil((nowMs - dayOriginMs) / hourMs)
      );
      startHourOffset = Math.min(24, elapsedHours);
      const remainingToday = Math.max(0, 24 - startHourOffset);
      totalSlots = remainingToday < 6 ? 10 : remainingToday;
    } else {
      const bookingStartsEarly =
        fromParts.dateStr === selectedDate && fromParts.hour < 8;
      startHourOffset = bookingStartsEarly ? 0 : 8;
      totalSlots = bookingStartsEarly ? 24 : 16;
    }

    const cols: TimeSlotColumn[] = [];
    for (let i = 0; i < totalSlots; i++) {
      const s = new Date(dayOriginMs + (startHourOffset + i) * hourMs);
      const e = new Date(s.getTime() + hourMs);
      const sp = getVietnamDateParts(s);
      const ep = getVietnamDateParts(e);
      cols.push({
        index: i,
        start: s,
        end: e,
        startMs: s.getTime(),
        endMs: e.getTime(),
        dateStr: sp.dateStr,
        timeStr: `${pad2(sp.hour)}:${pad2(sp.minute)}`,
        endTimeStr: `${pad2(ep.hour)}:${pad2(ep.minute)}`,
        dayOfWeek: sp.dayOfWeek,
        isWeekend: weekendDays.includes(sp.dayOfWeek),
      });
    }

    return { startHourOffset, totalSlots, cols };
  }, [
    selectedDate,
    todayVN,
    nowMs,
    fromParts.dateStr,
    fromParts.hour,
    weekendDays,
  ]);

  const miniDayColumns = miniStripConfig.cols;

  // Hide any package whose check-in time on selectedDate has already passed
  const visibleCombos = useMemo(() => {
    return activeCombos.filter((combo) => {
      if (combo.kind === 'FIXED_WINDOW' && combo.startTime && combo.endTime) {
        const comboStart = parseVietnamDateTime(selectedDate, combo.startTime);
        if (comboStart.getTime() < nowMs - 5 * 60_000) {
          return false;
        }
        return true;
      }
      if (selectedDate === todayVN) {
        const nextSlot = snapNextFutureSlot(
          selectedDate,
          nowMs,
          stepMinutes,
          openHour
        );
        if (getVietnamDateParts(nextSlot).dateStr > selectedDate) {
          return false;
        }
      }
      return true;
    });
  }, [activeCombos, selectedDate, todayVN, nowMs, stepMinutes, openHour]);

  // 36h detailed timeline columns for inline expanded cinema-slot picker
  const detailedSlots = useMemo<TimeSlotColumn[]>(() => {
    const totalCols = Math.round((36 * 60) / stepMinutes);
    const origin = parseVietnamDateTime(selectedDate, `${pad2(openHour)}:00`);
    const cols: TimeSlotColumn[] = [];
    for (let i = 0; i < totalCols; i++) {
      const s = new Date(origin.getTime() + i * stepMs);
      const e = new Date(s.getTime() + stepMs);
      const sp = getVietnamDateParts(s);
      const ep = getVietnamDateParts(e);
      cols.push({
        index: i,
        start: s,
        end: e,
        startMs: s.getTime(),
        endMs: e.getTime(),
        dateStr: sp.dateStr,
        timeStr: `${pad2(sp.hour)}:${pad2(sp.minute)}`,
        endTimeStr: `${pad2(ep.hour)}:${pad2(ep.minute)}`,
        dayOfWeek: sp.dayOfWeek,
        isWeekend: weekendDays.includes(sp.dayOfWeek),
      });
    }
    return cols;
  }, [selectedDate, openHour, stepMinutes, stepMs, weekendDays]);

  // Real available room counts per property for the active [startAt, endAt] window
  const propertyFreeCounts = useMemo(() => {
    const bySlug: Record<string, number> = {};
    let total = 0;
    for (const room of allRooms) {
      const buf = getEffectiveBufferMinutes(room, settings);
      const isFree =
        checkRangeCollision(room, startAt, endAt, nowMs, buf, isEn) === null;
      if (isFree) {
        total += 1;
        bySlug[room.property.slug] = (bySlug[room.property.slug] ?? 0) + 1;
      }
    }
    return { total, bySlug };
  }, [allRooms, startAt, endAt, nowMs, settings, isEn]);

  // Real available room counts & target windows per package chip for currently selected property
  const packageAvailabilityByCode = useMemo(() => {
    const result = new Map<
      string,
      { start: Date; end: Date; freeCount: number }
    >();

    const countFreeForWindow = (wStart: Date, wEnd: Date): number => {
      let count = 0;
      for (const room of rooms) {
        const buf = getEffectiveBufferMinutes(room, settings);
        if (checkRangeCollision(room, wStart, wEnd, nowMs, buf, isEn) === null) {
          count += 1;
        }
      }
      return count;
    };

    for (const combo of activeCombos) {
      if (combo.kind === 'FIXED_WINDOW' && combo.startTime && combo.endTime) {
        const s = parseVietnamDateTime(selectedDate, combo.startTime);
        const nightsCount =
          combo.code.toUpperCase() === 'DAILY' ? effectiveDailyNights : 1;
        const endDate = combo.crossDay
          ? addDaysToDateStr(selectedDate, nightsCount)
          : selectedDate;
        const e = parseVietnamDateTime(endDate, combo.endTime);
        result.set(combo.code, {
          start: s,
          end: e,
          freeCount: countFreeForWindow(s, e),
        });
        continue;
      }

      const durationMs = (combo.durationMinutes || 180) * 60_000;
      let candidateStart = startAt;
      const candidateParts = getVietnamDateParts(candidateStart);
      if (
        candidateParts.dateStr !== selectedDate ||
        candidateStart.getTime() < nowMs
      ) {
        candidateStart = snapNextFutureSlot(
          selectedDate,
          nowMs,
          stepMinutes,
          openHour
        );
      }

      let candidateEnd = new Date(candidateStart.getTime() + durationMs);
      let freeCount = countFreeForWindow(candidateStart, candidateEnd);

      if (freeCount === 0 && rooms.length > 0) {
        for (const col of detailedSlots) {
          if (col.dateStr !== selectedDate || col.startMs < nowMs) continue;
          const testEnd = new Date(col.startMs + durationMs);
          const cnt = countFreeForWindow(col.start, testEnd);
          if (cnt > 0) {
            candidateStart = col.start;
            candidateEnd = testEnd;
            freeCount = cnt;
            break;
          }
        }
      }

      result.set(combo.code, {
        start: candidateStart,
        end: candidateEnd,
        freeCount,
      });
    }

    return result;
  }, [
    rooms,
    activeCombos,
    selectedDate,
    startAt,
    nowMs,
    stepMinutes,
    openHour,
    settings,
    isEn,
    detailedSlots,
    effectiveDailyNights,
  ]);

  // Compute DP quote + collision + mini strip + subtle 2h->4h upsell for EVERY room
  const roomCards = useMemo<RoomCardData[]>(() => {
    const validWindow = endAt.getTime() > startAt.getTime();
    const combo4h = activeCombos.find(
      (c) => c.code.toUpperCase() === '4_HOURS'
    );
    const is2hPresetActive = activePresetCode.toUpperCase() === '2_HOURS';

    return rooms.map((room) => {
      const bufferMinutes = getEffectiveBufferMinutes(room, settings);
      const collision = checkRangeCollision(
        room,
        startAt,
        endAt,
        nowMs,
        bufferMinutes,
        isEn
      );
      const unavailableBadge = collision
        ? getUnavailablePillLabel(
            room,
            startAt,
            endAt,
            nowMs,
            bufferMinutes,
            isEn
          )
        : null;

      let quote: QuoteResult | null = null;
      if (validWindow) {
        try {
          quote = calculateOptimalComboQuote({
            room,
            startAt,
            endAt,
            combos: activeCombos,
            overrides,
            specialDateRules,
            settings: {
              slotStepMinutes: stepMinutes,
              weekendDays,
              hourlyOvertimeRate: settings.hourlyOvertimeRate,
              extraHourPrice,
            },
          });
        } catch {
          quote = null;
        }
      }

      let upsell4h: RoomCardData['upsell4h'] = null;
      if (is2hPresetActive && combo4h && collision === null && quote) {
        const endAt4h = new Date(
          startAt.getTime() + (combo4h.durationMinutes || 240) * 60_000
        );
        const free4h =
          checkRangeCollision(
            room,
            startAt,
            endAt4h,
            nowMs,
            bufferMinutes,
            isEn
          ) === null;
        if (free4h) {
          try {
            const quote4h = calculateOptimalComboQuote({
              room,
              startAt,
              endAt: endAt4h,
              combos: activeCombos,
              overrides,
              specialDateRules,
              settings: {
                slotStepMinutes: stepMinutes,
                weekendDays,
                hourlyOvertimeRate: settings.hourlyOvertimeRate,
                extraHourPrice,
              },
            });
            const diff = quote4h.totalPrice - quote.totalPrice;
            if (diff > 0 && diff <= 150_000) {
              upsell4h = { diff, combo: combo4h, endAt4h };
            }
          } catch {
            upsell4h = null;
          }
        }
      }

      const miniSlots = miniDayColumns.map((slot) => ({
        slot,
        evalResult: evaluateSlotStatus(
          room,
          slot,
          nowMs,
          bufferMinutes,
          isEn
        ),
      }));

      return {
        room,
        bufferMinutes,
        collision,
        unavailableBadge,
        quote,
        upsell4h,
        miniSlots,
      };
    });
  }, [
    rooms,
    startAt,
    endAt,
    nowMs,
    settings,
    isEn,
    activeCombos,
    activePresetCode,
    overrides,
    specialDateRules,
    stepMinutes,
    weekendDays,
    extraHourPrice,
    miniDayColumns,
  ]);

  const availableRooms = useMemo(() => {
    const list = roomCards.filter((c) => c.collision === null);
    if (!initialRoomId) return list;
    return [...list].sort((a, b) => {
      if (a.room.id === initialRoomId) return -1;
      if (b.room.id === initialRoomId) return 1;
      return 0;
    });
  }, [roomCards, initialRoomId]);

  const unavailableRooms = useMemo(
    () => roomCards.filter((c) => c.collision !== null),
    [roomCards]
  );

  const isUnavailableExpanded =
    availableRooms.length === 0 ? true : (unavailableManualOpen ?? false);

  const timeOptions = useMemo(
    () => buildTimeOptions(stepMinutes),
    [stepMinutes]
  );

  const stayWindowSummary = useMemo(
    () => formatStayWindowSummary(startAt, endAt, isEn, isDailyActive),
    [startAt, endAt, isEn, isDailyActive]
  );

  const customTimeButtonLabel = useMemo(
    () => formatCustomTimeButtonLabel(startAt, endAt, isEn, isDailyActive),
    [startAt, endAt, isEn, isDailyActive]
  );

  const canDecreaseGlobal1h =
    endAt.getTime() - 60 * 60_000 > startAt.getTime();

  const startAtInPast = startAt.getTime() < nowMs - 5 * 60_000;

  // Handlers
  const handleDateChange = useCallback(
    (newDate: string) => {
      if (!newDate || newDate < todayVN) return;
      setSelectedDate(newDate);
      setClickPhase('idle');
      setInlineRoomHint(null);

      const preset = activeCombos.find((c) => c.code === activePresetCode);
      if (
        preset &&
        preset.kind === 'FIXED_WINDOW' &&
        preset.startTime &&
        preset.endTime
      ) {
        const s = parseVietnamDateTime(newDate, preset.startTime);
        if (s.getTime() >= nowMs - 5 * 60_000) {
          const nightsForWindow =
            preset.code.toUpperCase() === 'DAILY' ? dailyNights : 1;
          const endDate = preset.crossDay
            ? addDaysToDateStr(newDate, nightsForWindow)
            : newDate;
          const e = parseVietnamDateTime(endDate, preset.endTime);
          setRange({ start: s, end: e });
          return;
        }
        const fallbackCombo =
          activeCombos.find((c) => c.code.toUpperCase() === '2_HOURS') ??
          activeCombos.find((c) => c.kind === 'FIXED_DURATION');
        const nextStart = snapNextFutureSlot(
          newDate,
          nowMs,
          stepMinutes,
          openHour
        );
        const durMs = (fallbackCombo?.durationMinutes || 180) * 60_000;
        setActivePresetCode(fallbackCombo ? fallbackCombo.code : 'CUSTOM');
        setRange({
          start: nextStart,
          end: new Date(nextStart.getTime() + durMs),
        });
        return;
      }

      const durationMs = Math.max(stepMs, endAt.getTime() - startAt.getTime());
      let nextStart = parseVietnamDateTime(newDate, fromTimeStr);
      if (nextStart.getTime() < nowMs) {
        nextStart = snapNextFutureSlot(newDate, nowMs, stepMinutes, openHour);
      }
      setRange({
        start: nextStart,
        end: new Date(nextStart.getTime() + durationMs),
      });
    },
    [
      todayVN,
      activeCombos,
      activePresetCode,
      dailyNights,
      stepMs,
      endAt,
      startAt,
      fromTimeStr,
      nowMs,
      stepMinutes,
      openHour,
    ]
  );

  const handleDailyNightsChange = useCallback(
    (nextNights: number) => {
      const clamped = Math.max(1, Math.min(14, Math.round(nextNights)));
      setDailyNights(clamped);
      setActivePresetCode('DAILY');
      setClickPhase('idle');
      setInlineRoomHint(null);

      const dailyCombo = activeCombos.find(
        (c) => c.code.toUpperCase() === 'DAILY'
      );
      const startTime = dailyCombo?.startTime || '14:00';
      const endTime = dailyCombo?.endTime || '11:00';

      let targetDate = selectedDate;
      let s = parseVietnamDateTime(targetDate, startTime);
      if (s.getTime() < nowMs - 5 * 60_000) {
        targetDate = addDaysToDateStr(todayVN, 1);
        s = parseVietnamDateTime(targetDate, startTime);
        setSelectedDate(targetDate);
      }
      const endDate = addDaysToDateStr(targetDate, clamped);
      const e = parseVietnamDateTime(endDate, endTime);
      setRange({ start: s, end: e });
    },
    [activeCombos, selectedDate, nowMs, todayVN]
  );

  const handleApplyPreset = useCallback(
    (combo: ComboDefinition, preferredRoom?: TimelineRoom) => {
      const isSelectingDaily = combo.code.toUpperCase() === 'DAILY';
      const nextNights = isSelectingDaily
        ? activePresetCode.toUpperCase() === 'DAILY'
          ? dailyNights
          : 1
        : 1;
      if (!isSelectingDaily || activePresetCode.toUpperCase() !== 'DAILY') {
        setDailyNights(nextNights);
      }
      setActivePresetCode(combo.code);
      setCustomTimeOpen(false);
      setClickPhase('idle');
      setInlineRoomHint(null);

      if (combo.kind === 'FIXED_WINDOW' && combo.startTime && combo.endTime) {
        let targetDate = selectedDate;
        let s = parseVietnamDateTime(targetDate, combo.startTime);
        if (s.getTime() < nowMs - 5 * 60_000) {
          targetDate = addDaysToDateStr(todayVN, 1);
          s = parseVietnamDateTime(targetDate, combo.startTime);
          setSelectedDate(targetDate);
        }
        const endDate = combo.crossDay
          ? addDaysToDateStr(targetDate, isSelectingDaily ? nextNights : 1)
          : targetDate;
        const e = parseVietnamDateTime(endDate, combo.endTime);
        setRange({ start: s, end: e });
        return;
      }

      if (!preferredRoom) {
        const computed = packageAvailabilityByCode.get(combo.code);
        if (computed) {
          setRange({ start: computed.start, end: computed.end });
          return;
        }
      }

      const durationMs = (combo.durationMinutes || 180) * 60_000;
      let candidateStart = startAt;
      const candidateParts = getVietnamDateParts(candidateStart);
      if (
        candidateParts.dateStr !== selectedDate ||
        candidateStart.getTime() < nowMs
      ) {
        candidateStart = snapNextFutureSlot(
          selectedDate,
          nowMs,
          stepMinutes,
          openHour
        );
      }

      // If preferred room is busy at candidateStart, snap to its earliest free slot on selectedDate
      const targetRoom = preferredRoom ?? rooms[0];
      if (targetRoom) {
        const buf = getEffectiveBufferMinutes(targetRoom, settings);
        const currentBusy = checkRangeCollision(
          targetRoom,
          candidateStart,
          new Date(candidateStart.getTime() + durationMs),
          nowMs,
          buf,
          isEn
        );
        if (currentBusy) {
          const freeCol = detailedSlots.find((col) => {
            if (col.dateStr !== selectedDate || col.startMs < nowMs) {
              return false;
            }
            const testEnd = new Date(col.startMs + durationMs);
            return (
              checkRangeCollision(
                targetRoom,
                col.start,
                testEnd,
                nowMs,
                buf,
                isEn
              ) === null
            );
          });
          if (freeCol) {
            candidateStart = freeCol.start;
          }
        }
      }

      setRange({
        start: candidateStart,
        end: new Date(candidateStart.getTime() + durationMs),
      });
    },
    [
      selectedDate,
      todayVN,
      activePresetCode,
      dailyNights,
      startAt,
      nowMs,
      stepMinutes,
      openHour,
      rooms,
      settings,
      isEn,
      detailedSlots,
      packageAvailabilityByCode,
    ]
  );

  const handleGlobalQuickAdjustEndHours = useCallback(
    (deltaHours: number) => {
      const nextEnd = new Date(endAt.getTime() + deltaHours * 60 * 60_000);
      if (nextEnd.getTime() <= startAt.getTime()) return;
      setRange({ start: startAt, end: nextEnd });
      setActivePresetCode('CUSTOM');
      setClickPhase('idle');
      setInlineRoomHint(null);
    },
    [startAt, endAt]
  );

  const handleQuickAdjustEndHours = useCallback(
    (room: TimelineRoom, deltaHours: number) => {
      const nextEnd = new Date(endAt.getTime() + deltaHours * 60 * 60_000);
      if (nextEnd.getTime() <= startAt.getTime()) return;
      setInlineRoomHint(null);

      const buf = getEffectiveBufferMinutes(room, settings);
      const wasFree =
        checkRangeCollision(room, startAt, endAt, nowMs, buf, isEn) === null;
      if (wasFree && deltaHours > 0) {
        const col = checkRangeCollision(
          room,
          startAt,
          nextEnd,
          nowMs,
          buf,
          isEn
        );
        if (col) {
          setInlineRoomHint({
            roomId: room.id,
            message: isEn
              ? `Cannot extend check-out (${col.detail}).`
              : `Không thể thêm giờ trả phòng (${col.detail}).`,
          });
          return;
        }
      }

      setRange({ start: startAt, end: nextEnd });
      setActivePresetCode('CUSTOM');
      setClickPhase('idle');
    },
    [startAt, endAt, settings, nowMs, isEn]
  );

  const handleCustomFromChange = (newDate: string, newTime: string) => {
    try {
      const nextStart = parseVietnamDateTime(newDate, newTime);
      const prevDur = Math.max(stepMs, endAt.getTime() - startAt.getTime());
      const nextEnd =
        endAt.getTime() <= nextStart.getTime()
          ? new Date(nextStart.getTime() + prevDur)
          : endAt;
      setRange({ start: nextStart, end: nextEnd });
      if (newDate >= todayVN && newDate !== selectedDate) {
        setSelectedDate(newDate);
      }
      setActivePresetCode('CUSTOM');
      setClickPhase('idle');
      setInlineRoomHint(null);
    } catch {
      // ignore invalid partial input
    }
  };

  const handleCustomToChange = (newDate: string, newTime: string) => {
    try {
      const nextEnd = parseVietnamDateTime(newDate, newTime);
      setRange({
        start: startAt,
        end:
          nextEnd.getTime() <= startAt.getTime()
            ? new Date(startAt.getTime() + stepMs)
            : nextEnd,
      });
      setActivePresetCode('CUSTOM');
      setClickPhase('idle');
      setInlineRoomHint(null);
    } catch {
      // ignore invalid partial input
    }
  };

  const handleMiniStripClick = (
    room: TimelineRoom,
    slot: TimeSlotColumn,
    evalResult: SlotEvaluation
  ) => {
    if (evalResult.status !== 'FREE') return;
    setInlineRoomHint(null);
    setExpandedPickerRoomId(room.id);
    setPickingRoomId(room.id);
    setActivePresetCode('CUSTOM');

    const buf = getEffectiveBufferMinutes(room, settings);
    const currentDur = Math.max(
      60 * 60_000,
      Math.min(endAt.getTime() - startAt.getTime(), 12 * 60 * 60_000)
    );
    const tryEnd = new Date(slot.startMs + currentDur);
    const canKeepDuration =
      checkRangeCollision(room, slot.start, tryEnd, nowMs, buf, isEn) === null;

    setRange({
      start: slot.start,
      end: canKeepDuration ? tryEnd : slot.end,
    });
    setClickPhase('picked_start');
  };

  const handleDetailedSlotClick = (
    room: TimelineRoom,
    slot: TimeSlotColumn,
    evalResult: SlotEvaluation
  ) => {
    setInlineRoomHint(null);
    const buf = getEffectiveBufferMinutes(room, settings);

    if (
      clickPhase === 'picked_start' &&
      pickingRoomId === room.id &&
      slot.startMs > startAt.getTime()
    ) {
      const candidateEnd = slot.start;
      const collision = checkRangeCollision(
        room,
        startAt,
        candidateEnd,
        nowMs,
        buf,
        isEn
      );
      if (collision) {
        setInlineRoomHint({
          roomId: room.id,
          message: isEn
            ? `Cannot select across unavailable time (${collision.detail}).`
            : `Không thể chọn xuyên qua giờ bận (${collision.detail}).`,
        });
        return;
      }
      setRange({ start: startAt, end: candidateEnd });
      setClickPhase('idle');
      setHoverSlotMs(null);
      setActivePresetCode('CUSTOM');
      return;
    }

    if (evalResult.status !== 'FREE') return;
    setPickingRoomId(room.id);
    setRange({ start: slot.start, end: slot.end });
    setClickPhase('picked_start');
    setActivePresetCode('CUSTOM');
  };

  const buildCheckoutHref = useCallback(
    (room: TimelineRoom) => {
      const sp = new URLSearchParams({
        roomId: room.id,
        location:
          selectedProperty !== 'all' ? selectedProperty : room.property.slug,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        adults: String(guests),
        children: '0',
      });
      return `/checkout?${sp.toString()}`;
    },
    [selectedProperty, startAt, endAt, guests]
  );

  const buildRoomZaloHref = useCallback(
    (room?: TimelineRoom) => {
      const phone = settings.zaloPhone || settings.hotline;
      if (!room) {
        return buildZaloUrl(
          phone,
          isEn
            ? `Hi 23 Residence, I'd like to ask about available rooms on ${selectedDate} for ${guests} guest(s).`
            : `Xin chào 23 Residence, mình muốn hỏi phòng trống ngày ${selectedDate} cho ${guests} khách.`
        );
      }
      const rName = isEn && room.nameEn ? room.nameEn : room.name;
      const pName =
        isEn && room.property.nameEn ? room.property.nameEn : room.property.name;
      const msg = isEn
        ? `Hi 23 Residence, I'd like to ask about ${rName} (${pName}) from ${formatVietnamDateTime(startAt, 'en')} to ${formatVietnamDateTime(endAt, 'en')} (${guests} guests).`
        : `Xin chào 23 Residence, mình muốn hỏi phòng ${rName} (${pName}) khung giờ ${formatVietnamDateTime(startAt, 'vi')} → ${formatVietnamDateTime(endAt, 'vi')} (${guests} khách).`;
      return buildZaloUrl(phone, msg);
    },
    [
      settings.zaloPhone,
      settings.hotline,
      selectedDate,
      guests,
      startAt,
      endAt,
      isEn,
    ]
  );

  // Render compact future-only availability strip OR single clean expanded slot picker
  const renderMiniStrip = (card: RoomCardData, isUnavailable: boolean) => {
    const { room, miniSlots } = card;
    const isExpanded = expandedPickerRoomId === room.id;
    const crossesIntoNextDay = !isUnavailable && toDateStr > selectedDate;
    const freeSummary = formatFreeRangesSummary(miniSlots, selectedDate, isEn);
    const axisLabels = buildStripAxisLabels(
      miniStripConfig.startHourOffset,
      miniStripConfig.totalSlots,
      isEn
    );

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-[#5a4a37] font-medium truncate">
            {freeSummary}
          </span>
          <button
            type="button"
            onClick={() =>
              setExpandedPickerRoomId((prev) =>
                prev === room.id ? null : room.id
              )
            }
            className="inline-flex items-center gap-1 font-semibold text-[#8a6d29] hover:text-[#171310] transition-colors cursor-pointer shrink-0"
          >
            <span>
              {isExpanded
                ? isEn
                  ? 'Hide'
                  : 'Thu gọn'
                : isEn
                  ? 'Change time'
                  : 'Đổi giờ'}
            </span>
            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>

        {isExpanded ? (
          <ExpandedSlotPicker
            card={card}
            detailedSlots={detailedSlots}
            startAt={startAt}
            endAt={endAt}
            fromDateStr={fromDateStr}
            fromTimeStr={fromTimeStr}
            toDateStr={toDateStr}
            toTimeStr={toTimeStr}
            selectedDate={selectedDate}
            todayVN={todayVN}
            tomorrowVN={tomorrowVN}
            nowMs={nowMs}
            timeOptions={timeOptions}
            extraHourPrice={extraHourPrice}
            stayWindowSummary={stayWindowSummary}
            isEn={isEn}
            isPickingThisRoom={
              clickPhase === 'picked_start' && pickingRoomId === room.id
            }
            roomHint={
              inlineRoomHint?.roomId === room.id ? inlineRoomHint.message : null
            }
            hoverSlotMs={hoverSlotMs}
            onHoverSlot={setHoverSlotMs}
            onDonePicking={() => {
              setClickPhase('idle');
              setHoverSlotMs(null);
            }}
            onCustomFromChange={handleCustomFromChange}
            onCustomToChange={handleCustomToChange}
            onQuickAdjustEndHours={handleQuickAdjustEndHours}
            onSlotClick={handleDetailedSlotClick}
          />
        ) : (
          <>
            {/* Compact future-only hourly ticks */}
            <div className="flex gap-[3px] h-6 w-full">
              {miniSlots.map(({ slot, evalResult }) => {
                const overlapsRange =
                  slot.startMs < endAt.getTime() &&
                  slot.endMs > startAt.getTime();
                const isSelected =
                  !isUnavailable &&
                  evalResult.status === 'FREE' &&
                  overlapsRange;

                let tickClass =
                  'flex-1 h-full rounded-[3px] transition-all border ';
                if (evalResult.status !== 'FREE') {
                  tickClass +=
                    'bg-[#2a231e] border-[#2a231e] cursor-not-allowed';
                } else if (isSelected) {
                  tickClass +=
                    'bg-[#cba858] border-[#b08f42] cursor-pointer hover:bg-[#be9b4c]';
                } else {
                  tickClass +=
                    'bg-[#FDFBF7] border-[#cba858]/40 hover:bg-[#cba858]/40 hover:border-[#cba858] cursor-pointer';
                }

                return (
                  <button
                    key={slot.index}
                    type="button"
                    disabled={evalResult.status !== 'FREE'}
                    title={
                      evalResult.status === 'FREE'
                        ? isEn
                          ? `Free ${slot.timeStr}–${slot.endTimeStr} (click to pick)`
                          : `Trống ${slot.timeStr}–${slot.endTimeStr} (bấm để chọn)`
                        : evalResult.tooltip
                    }
                    onClick={() => handleMiniStripClick(room, slot, evalResult)}
                    className={tickClass}
                    aria-label={`${room.name} ${slot.timeStr} ${evalResult.tooltip}`}
                  />
                );
              })}
            </div>

            {/* Clean hour axis labels (with explicit next-day checkout cue when crossing midnight) */}
            <div className="flex items-center justify-between text-[10px] text-[#9a8b79] font-medium px-0.5 select-none">
              {axisLabels.map((lbl, idx) => {
                const isLast = idx === axisLabels.length - 1;
                if (isLast && crossesIntoNextDay) {
                  return (
                    <span
                      key="cross-day"
                      className="text-[#8a6d29] font-semibold"
                    >
                      {formatCrossDayEndLabel(endAt, selectedDate, isEn)}
                    </span>
                  );
                }
                return <span key={`${lbl}-${idx}`}>{lbl}</span>;
              })}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5 font-sans pb-24 sm:pb-6">
      {/* === SINGLE COMPACT CONTROL BAR === */}
      <div className="bg-white border border-[#cba858]/30 rounded-xl shadow-sm p-3.5 sm:p-4 space-y-3">
        {/* Row 1: Property Pills (with real live counts) + Vietnamese Date Picker + Rate Tier + Guests */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Property Pills */}
          <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1 -mx-1 px-1 sm:flex-wrap sm:overflow-visible sm:pb-0 sm:mx-0 sm:px-0">
            <button
              type="button"
              onClick={() => setSelectedProperty('all')}
              className={`shrink-0 whitespace-nowrap min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full border transition-all cursor-pointer ${
                selectedProperty === 'all'
                  ? 'bg-[#171310] text-[#e6c88a] border-[#171310] shadow-xs'
                  : 'bg-[#FDFBF7] text-[#4a3e31] border-[#cba858]/35 hover:border-[#cba858]'
              }`}
            >
              <span>{isEn ? 'All' : 'Tất cả'}</span>
              {hasAllPropertiesLoaded && (
                <span
                  className={`text-[11px] font-semibold ${
                    selectedProperty === 'all'
                      ? 'text-[#e6c88a]/85'
                      : propertyFreeCounts.total === 0
                        ? 'text-[#9a8b79]'
                        : 'text-[#8a6d29]'
                  }`}
                >
                  ({propertyFreeCounts.total})
                </span>
              )}
            </button>
            {properties.map((prop) => {
              const active = selectedProperty === prop.slug;
              const label = isEn && prop.nameEn ? prop.nameEn : prop.name;
              const showCount =
                hasAllPropertiesLoaded || prop.slug === selectedProperty;
              const count = propertyFreeCounts.bySlug[prop.slug] ?? 0;
              const isMutedEmpty = showCount && count === 0 && !active;

              return (
                <button
                  key={prop.id}
                  type="button"
                  onClick={() => setSelectedProperty(prop.slug)}
                  className={`shrink-0 whitespace-nowrap min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#171310] text-[#e6c88a] border-[#171310] shadow-xs'
                      : isMutedEmpty
                        ? 'bg-stone-50/80 text-[#8a7c6c] border-[#cba858]/20 opacity-65 hover:opacity-100 hover:border-[#cba858]/50'
                        : 'bg-[#FDFBF7] text-[#4a3e31] border-[#cba858]/35 hover:border-[#cba858]'
                  }`}
                >
                  <span>{label}</span>
                  {showCount && (
                    <span
                      className={`text-[11px] font-semibold ${
                        active
                          ? 'text-[#e6c88a]/85'
                          : count === 0
                            ? 'text-[#9a8b79]'
                            : 'text-[#8a6d29]'
                      }`}
                    >
                      ({count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Unified Date Stepper + Guests */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Unified Date Stepper: < [Hôm nay · 30/12] > */}
            <div className="inline-flex items-center bg-[#FDFBF7] border border-[#cba858]/40 rounded-lg overflow-hidden">
              <button
                type="button"
                disabled={selectedDate <= todayVN}
                onClick={() =>
                  handleDateChange(addDaysToDateStr(selectedDate, -1))
                }
                aria-label={isEn ? 'Previous day' : 'Ngày trước'}
                className="min-h-[44px] min-w-[40px] sm:min-h-0 sm:min-w-0 p-2.5 sm:p-2 inline-flex items-center justify-center text-[#4a3e31] hover:bg-[#cba858]/15 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronLeft size={15} />
              </button>

              <div
                onClick={() => {
                  try {
                    dateInputRef.current?.showPicker?.();
                  } catch {
                    dateInputRef.current?.focus();
                  }
                }}
                className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[44px] sm:min-h-0 cursor-pointer hover:bg-[#cba858]/10 transition-colors"
              >
                <Calendar size={14} className="text-[#cba858] shrink-0" />
                <span className="text-xs sm:text-sm font-semibold text-[#171310] whitespace-nowrap select-none">
                  {formatUnifiedDateLabel(
                    selectedDate,
                    todayVN,
                    tomorrowVN,
                    isEn
                  )}
                </span>
                <input
                  ref={dateInputRef}
                  type="date"
                  value={selectedDate}
                  min={todayVN}
                  aria-label={isEn ? 'Select date' : 'Chọn ngày'}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base md:text-sm min-h-[44px] sm:min-h-0"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  handleDateChange(addDaysToDateStr(selectedDate, 1))
                }
                aria-label={isEn ? 'Next day' : 'Ngày sau'}
                className="min-h-[44px] min-w-[40px] sm:min-h-0 sm:min-w-0 p-2.5 sm:p-2 inline-flex items-center justify-center text-[#4a3e31] hover:bg-[#cba858]/15 cursor-pointer transition-colors"
              >
                <ChevronRight size={15} />
              </button>
            </div>

            {/* Guests Single Dropdown */}
            <div className="inline-flex items-center gap-1.5 bg-[#FDFBF7] border border-[#cba858]/40 rounded-lg px-2.5 py-0 sm:py-1.5 min-h-[44px] sm:min-h-0">
              <Users size={14} className="text-[#cba858] shrink-0" />
              <select
                aria-label={isEn ? 'Guests' : 'Số khách'}
                value={guests}
                onChange={(e) => setGuests(Math.max(1, Number(e.target.value)))}
                className="text-base md:text-sm min-h-[44px] sm:min-h-0 font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer pr-1"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n === 6
                      ? isEn
                        ? '6+ guests'
                        : '6+ khách'
                      : isEn
                        ? `${n} ${n > 1 ? 'guests' : 'guest'}`
                        : `${n} khách`}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Row 2: Active Package Chips (past combos hidden) + Single Custom-Time Toggle */}
        <div className="pt-2.5 border-t border-[#cba858]/15 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1 -mx-1 px-1 sm:flex-wrap sm:overflow-visible sm:pb-0 sm:mx-0 sm:px-0">
            {visibleCombos.length > 0 ? (
              visibleCombos.map((combo) => {
                const active =
                  activePresetCode === combo.code && !customTimeOpen;
                const chipLabel = getShortComboChipLabel(combo, isEn);
                const pkgInfo = packageAvailabilityByCode.get(combo.code);
                const freeCount = pkgInfo?.freeCount ?? 0;
                const isUnavailableCombo = freeCount === 0;
                const baseHint =
                  combo.kind === 'FIXED_WINDOW' &&
                  combo.startTime &&
                  combo.endTime
                    ? `${combo.startTime}–${combo.endTime}${combo.crossDay ? ' (+1)' : ''}`
                    : combo.durationMinutes
                      ? formatDurationHuman(combo.durationMinutes, isEn)
                      : '';
                const titleHint = isUnavailableCombo
                  ? baseHint
                    ? `${baseHint} · ${isEn ? 'Sold out' : 'Đã kín'}`
                    : isEn
                      ? 'Sold out'
                      : 'Đã kín'
                  : baseHint || undefined;

                return (
                  <button
                    key={combo.id}
                    type="button"
                    title={titleHint}
                    onClick={() => handleApplyPreset(combo)}
                    className={`shrink-0 whitespace-nowrap min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#cba858] text-[#171310] border-[#cba858] shadow-xs'
                        : isUnavailableCombo
                          ? 'bg-stone-50/80 text-[#8a7c6c] border-[#cba858]/20 opacity-55 hover:opacity-90 hover:border-[#cba858]/50'
                          : 'bg-white text-[#3c3227] border-[#cba858]/30 hover:border-[#cba858] hover:bg-[#FDFBF7]'
                    }`}
                  >
                    <span>{chipLabel}</span>
                    <span
                      className={`text-[11px] font-semibold ${
                        active
                          ? 'text-[#171310]/80'
                          : isUnavailableCombo
                            ? 'text-[#9a8b79]'
                            : 'text-[#8a6d29]'
                      }`}
                    >
                      ({freeCount})
                    </span>
                  </button>
                );
              })
            ) : (
              <button
                type="button"
                onClick={() => handleDateChange(tomorrowVN)}
                className="shrink-0 whitespace-nowrap min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FDFBF7] border border-[#cba858]/50 text-xs font-semibold text-[#7c5c19] hover:bg-[#cba858]/15 hover:border-[#cba858] transition-colors cursor-pointer"
              >
                <span>{isEn ? 'View tomorrow →' : 'Xem ngày mai →'}</span>
              </button>
            )}
          </div>

          {/* Right cluster: inline Số đêm stepper (when DAILY active) + Đổi giờ toggle */}
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0 max-w-full">
            {isDailyActive && (
              <div
                className="inline-flex items-center gap-1 bg-[#FDFBF7] border border-[#cba858]/55 rounded-full px-1.5 py-0.5 min-h-[40px] sm:min-h-[38px]"
                role="group"
                aria-label={isEn ? 'Number of nights' : 'Số đêm'}
              >
                <span className="text-[11px] font-semibold text-[#8a6d29] pl-2 pr-0.5 whitespace-nowrap">
                  {isEn ? 'Nights' : 'Số đêm'}
                </span>
                <button
                  type="button"
                  disabled={dailyNights <= 1}
                  onClick={() => handleDailyNightsChange(dailyNights - 1)}
                  aria-label={isEn ? 'Decrease nights' : 'Giảm số đêm'}
                  className="w-8 h-8 sm:w-7 sm:h-7 rounded-full border border-[#cba858]/40 bg-white text-[#171310] font-bold text-sm inline-flex items-center justify-center hover:bg-[#cba858]/20 hover:border-[#cba858] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  −
                </button>
                <span className="min-w-[54px] text-center text-xs font-bold text-[#171310] whitespace-nowrap px-1 select-none">
                  {isEn
                    ? `${dailyNights} ${dailyNights > 1 ? 'nights' : 'night'}`
                    : `${dailyNights} đêm`}
                </span>
                <button
                  type="button"
                  disabled={dailyNights >= 14}
                  onClick={() => handleDailyNightsChange(dailyNights + 1)}
                  aria-label={isEn ? 'Increase nights' : 'Tăng số đêm'}
                  className="w-8 h-8 sm:w-7 sm:h-7 rounded-full border border-[#cba858]/40 bg-white text-[#171310] font-bold text-sm inline-flex items-center justify-center hover:bg-[#cba858]/20 hover:border-[#cba858] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  +
                </button>
              </div>
            )}

            {/* Single Unified Custom-Time Toggle Button */}
            <button
              type="button"
              onClick={() => setCustomTimeOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-[38px] max-w-full rounded-full border text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                customTimeOpen
                  ? 'bg-[#cba858] text-[#171310] border-[#cba858] shadow-xs'
                  : activePresetCode === 'CUSTOM'
                    ? 'bg-[#FDFBF7] text-[#171310] border-[#cba858] ring-1 ring-[#cba858]/30'
                    : 'bg-[#FDFBF7] text-[#171310] border-[#cba858]/40 hover:border-[#cba858]'
              }`}
            >
              <Clock
                size={13}
                className={`shrink-0 ${
                  customTimeOpen ? 'text-[#171310]' : 'text-[#cba858]'
                }`}
              />
              <span className="truncate">{customTimeButtonLabel}</span>
              {customTimeOpen ? (
                <ChevronUp
                  size={13}
                  className="text-[#171310] shrink-0"
                />
              ) : (
                <ChevronDown size={13} className="text-[#8a6d29] shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsible Custom Từ -> Đến Pickers (ONLY when user opens Tự chọn giờ) */}
        {customTimeOpen && (
          <div className="pt-3 border-t border-[#cba858]/20 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5 bg-[#FDFBF7] border border-[#cba858]/35 rounded-lg px-3 py-2">
              <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#8a6d29] mb-1">
                {isEn ? 'Check-in' : 'Từ ngày / giờ'}
              </label>
              <div className="flex items-center gap-2">
                <div
                  onClick={() => {
                    try {
                      fromDateInputRef.current?.showPicker?.();
                    } catch {
                      fromDateInputRef.current?.focus();
                    }
                  }}
                  className="relative flex-1 inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 cursor-pointer"
                >
                  <Calendar size={13} className="text-[#cba858] shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-[#171310] whitespace-nowrap select-none">
                    {formatFullDateWithWeekday(fromDateStr, isEn)}
                  </span>
                  <input
                    ref={fromDateInputRef}
                    type="date"
                    value={fromDateStr}
                    min={todayVN}
                    aria-label={isEn ? 'Check-in date' : 'Từ ngày'}
                    onChange={(e) =>
                      handleCustomFromChange(e.target.value, fromTimeStr)
                    }
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base md:text-sm min-h-[44px] sm:min-h-0"
                  />
                </div>
                <select
                  value={
                    timeOptions.includes(fromTimeStr)
                      ? fromTimeStr
                      : timeOptions[0]
                  }
                  onChange={(e) =>
                    handleCustomFromChange(fromDateStr, e.target.value)
                  }
                  className="w-24 sm:w-20 text-base md:text-sm min-h-[44px] sm:min-h-0 font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer"
                >
                  {timeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="hidden sm:flex sm:col-span-1 items-center justify-center pb-2.5 text-[#cba858]">
              <ArrowRight size={16} />
            </div>

            <div className="sm:col-span-5 bg-[#FDFBF7] border border-[#cba858]/35 rounded-lg px-3 py-2">
              <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#8a6d29] mb-1">
                {isEn ? 'Check-out' : 'Đến ngày / giờ'}
              </label>
              <div className="flex items-center gap-2">
                <div
                  onClick={() => {
                    try {
                      toDateInputRef.current?.showPicker?.();
                    } catch {
                      toDateInputRef.current?.focus();
                    }
                  }}
                  className="relative flex-1 inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 cursor-pointer"
                >
                  <Calendar size={13} className="text-[#cba858] shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-[#171310] whitespace-nowrap select-none">
                    {formatFullDateWithWeekday(toDateStr, isEn)}
                  </span>
                  <input
                    ref={toDateInputRef}
                    type="date"
                    value={toDateStr}
                    min={fromDateStr}
                    aria-label={isEn ? 'Check-out date' : 'Đến ngày'}
                    onChange={(e) =>
                      handleCustomToChange(e.target.value, toTimeStr)
                    }
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base md:text-sm min-h-[44px] sm:min-h-0"
                  />
                </div>
                <select
                  value={
                    timeOptions.includes(toTimeStr) ? toTimeStr : timeOptions[0]
                  }
                  onChange={(e) =>
                    handleCustomToChange(toDateStr, e.target.value)
                  }
                  className="w-24 sm:w-20 text-base md:text-sm min-h-[44px] sm:min-h-0 font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer"
                >
                  {timeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="sm:col-span-1 flex justify-end">
              <button
                type="button"
                onClick={() => setCustomTimeOpen(false)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3 py-2.5 bg-[#171310] text-[#e6c88a] hover:bg-[#cba858] hover:text-[#171310] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                {isEn ? 'OK' : 'Xong'}
              </button>
            </div>

            {/* Effortless Extra-Hour Strip inside expanded Đổi giờ panel */}
            <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#cba858]/15">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDFBF7] border border-[#cba858]/35 text-[11px] font-semibold text-[#7c5c19]">
                <Clock size={12} className="text-[#cba858] shrink-0" />
                <span>
                  {isEn
                    ? `Extra hour: +${formatMoney(extraHourPrice, true)}/h`
                    : `Giờ thêm: +${formatMoney(extraHourPrice, false)}/giờ`}
                </span>
              </span>

              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!canDecreaseGlobal1h}
                  onClick={() => handleGlobalQuickAdjustEndHours(-1)}
                  title={isEn ? '1 hour earlier check-out' : 'Giảm 1 giờ trả phòng'}
                  className="min-h-[38px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-full border border-[#cba858]/45 bg-white text-xs font-bold text-[#5a4a37] hover:bg-[#cba858]/15 hover:border-[#cba858] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  -1h
                </button>
                <button
                  type="button"
                  onClick={() => handleGlobalQuickAdjustEndHours(1)}
                  title={
                    isEn
                      ? `Add 1 extra hour (+${formatMoney(extraHourPrice, true)})`
                      : `Thêm 1 giờ trả phòng (+${formatMoney(extraHourPrice, false)})`
                  }
                  className="min-h-[38px] sm:min-h-0 px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-full border border-[#cba858] bg-[#FDFBF7] text-xs font-bold text-[#171310] hover:bg-[#cba858] hover:text-[#171310] transition-colors cursor-pointer whitespace-nowrap"
                >
                  +1h (+{extraHourShort})
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Contextual Warnings (only when relevant) */}
        {startAtInPast && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-300/70 text-amber-900 px-3 py-2 rounded-lg text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <AlertTriangle size={14} className="text-amber-600 shrink-0" />
              {isEn
                ? 'This start time has already passed today.'
                : 'Giờ nhận phòng bạn chọn hôm nay đã qua.'}
            </span>
            <button
              type="button"
              onClick={() => handleDateChange(addDaysToDateStr(todayVN, 1))}
              className="px-2.5 py-1 bg-[#171310] text-[#e6c88a] rounded-md font-semibold text-[11px] hover:bg-[#cba858] hover:text-[#171310] transition-colors cursor-pointer"
            >
              {isEn ? 'Switch to Tomorrow' : 'Chọn ngày mai'}
            </button>
          </div>
        )}

        {fetchWarning && (
          <div className="flex items-center gap-2 bg-amber-50/80 border border-amber-200 text-amber-900 px-3 py-2 rounded-lg text-xs">
            <Info size={14} className="shrink-0" />
            <span>{fetchWarning}</span>
          </div>
        )}

        {availabilityFetchPlan.extendsBeyondLoadedHorizon && (
          <div className="flex items-center gap-2 bg-[#FDFBF7] border border-[#cba858]/30 text-[#6e541b] px-3 py-2 rounded-lg text-xs">
            <Info size={14} className="text-[#cba858] shrink-0" />
            <span>
              {isEn
                ? 'For stays longer than 8 days, final full-range availability is verified live at checkout.'
                : 'Với kỳ nghỉ trên 8 ngày, hệ thống sẽ xác nhận trống toàn bộ lịch lần cuối ở bước đặt phòng.'}
            </span>
          </div>
        )}
      </div>

      {/* === SUBTLE STATUS & MINI LEGEND ROW === */}
      {rooms.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#6b5e50]">
          <div className="flex flex-wrap items-center gap-2">
            {isLoadingRooms ? (
              <span className="inline-flex items-center gap-1.5 text-[#8a6d29] font-semibold">
                <Loader2 size={14} className="animate-spin" />
                {isEn ? 'Updating rooms...' : 'Đang cập nhật phòng trống...'}
              </span>
            ) : availableRooms.length === 1 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#cba858]/18 border border-[#cba858]/50 text-[#7c5c19] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#b88d2f]" />
                {isEn
                  ? 'Only 1 room left for this slot'
                  : 'Chỉ còn 1 phòng trống khung này'}
              </span>
            ) : (
              <span>
                <strong className="text-[#171310]">
                  {availableRooms.length}
                </strong>{' '}
                {isEn ? 'rooms available' : 'phòng đang trống'}
              </span>
            )}

            {!isLoadingRooms &&
              availableRooms.length <= 1 &&
              selectedDate === todayVN && (
                <button
                  type="button"
                  onClick={() => handleDateChange(tomorrowVN)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDFBF7] border border-[#cba858]/45 text-[#7c5c19] hover:bg-[#cba858]/15 hover:border-[#cba858] font-semibold transition-colors cursor-pointer"
                >
                  {isEn ? 'Check tomorrow →' : 'Xem ngày mai →'}
                </button>
              )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#7a6a58]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#FDFBF7] border border-[#cba858]/50 inline-block" />
              {isEn ? 'Free' : 'Trống'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#cba858] inline-block" />
              {isEn ? 'Selected' : 'Đang chọn'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#2a231e] inline-block" />
              {isEn ? 'Booked' : 'Đã kín'}
            </span>
          </div>
        </div>
      )}

      {/* === ROOMS SECTION === */}
      {rooms.length === 0 ? (
        <div className="bg-white border border-[#cba858]/30 rounded-xl p-10 text-center space-y-3">
          <p className="font-heading text-xl text-[#171310]">
            {isEn
              ? 'No matching rooms found'
              : 'Chưa có phòng phù hợp với bộ lọc'}
          </p>
          <p className="text-xs sm:text-sm text-[#6b5e50] max-w-md mx-auto">
            {isEn
              ? 'Try showing all branches or adjusting guest count, or message us on Zalo.'
              : 'Thử chọn "Tất cả" cơ sở hoặc điều chỉnh số khách, hoặc nhắn Zalo để được hỗ trợ ngay.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            {selectedProperty !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedProperty('all')}
                className="px-4 py-2 bg-[#171310] text-[#e6c88a] text-xs font-semibold rounded-lg hover:bg-[#cba858] hover:text-[#171310] transition-colors cursor-pointer"
              >
                {isEn ? 'Show all branches' : 'Xem tất cả cơ sở'}
              </button>
            )}
            <a
              href={buildRoomZaloHref()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0068FF] text-white text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity"
            >
              <MessageCircle size={14} />
              <span>{isEn ? 'Ask via Zalo' : 'Nhắn Zalo'}</span>
            </a>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. AVAILABLE ROOMS FIRST */}
          {availableRooms.length > 0 ? (
            <div
              className={
                availableRooms.length === 1
                  ? 'grid grid-cols-1 gap-5'
                  : 'grid grid-cols-1 lg:grid-cols-2 gap-5'
              }
            >
              {availableRooms.map((card) => {
                const { room, quote, upsell4h } = card;
                const isSingleCard = availableRooms.length === 1;
                const roomName =
                  isEn && room.nameEn ? room.nameEn : room.name;
                const propName =
                  isEn && room.property.nameEn
                    ? room.property.nameEn
                    : room.property.name;
                const packageLabel = getFriendlyPackageLabel(quote, isEn);
                const rateBadge = getApplicableRateBadge(quote, isEn);
                const savings = quote?.savingsVsHourly ?? 0;
                const showGreenSavings =
                  quote !== null &&
                  quote.durationMinutes <= 8 * 60 &&
                  savings > 0 &&
                  savings < quote.totalPrice * 1.2;
                const showFlatPackagePill =
                  quote !== null && quote.durationMinutes > 8 * 60;
                const topTip = quote?.smartTips?.[0] ?? null;
                const isHighlighted = initialRoomId === room.id;

                return (
                  <article
                    key={room.id}
                    className={`bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all flex border ${
                      isSingleCard ? 'flex-col lg:flex-row' : 'flex-col'
                    } ${
                      isHighlighted
                        ? 'border-[#cba858] ring-1 ring-[#cba858]/40'
                        : 'border-[#cba858]/25 hover:border-[#cba858]/55'
                    }`}
                  >
                    {/* Room Photo Header */}
                    <div
                      className={`relative bg-stone-100 overflow-hidden shrink-0 ${
                        isSingleCard
                          ? 'h-56 sm:h-64 lg:h-auto lg:min-h-[300px] lg:w-[42%]'
                          : 'h-48 sm:h-52 w-full'
                      }`}
                    >
                      <Image
                        src={room.images[0] || '/images/hero-1.jpg'}
                        alt={roomName}
                        fill
                        sizes={
                          isSingleCard
                            ? '(max-width: 1024px) 100vw, 42vw'
                            : '(max-width: 1024px) 100vw, 50vw'
                        }
                        className="object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#171310]/70 via-transparent to-[#171310]/20 pointer-events-none" />

                      {/* Top-left Property Badge */}
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#171310]/80 backdrop-blur-xs text-[#e6c88a] text-[11px] font-semibold tracking-wide">
                        {propName}
                      </span>

                      {/* Top-right Weekend / Holiday Badge (only when applicable) */}
                      {rateBadge && (
                        <span
                          className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-xs ${
                            rateBadge.isHoliday
                              ? 'bg-amber-500/90 text-[#171310]'
                              : 'bg-[#cba858]/90 text-[#171310]'
                          }`}
                        >
                          {rateBadge.label}
                        </span>
                      )}

                      {/* Bottom-left Capacity & Area Chips */}
                      <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 text-[#171310] text-[11px] font-semibold">
                          <Users size={11} className="text-[#8a6d29]" />
                          {room.capacity} {isEn ? 'guests' : 'khách'}
                        </span>
                        {room.area && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 text-[#171310] text-[11px] font-semibold">
                            <Maximize size={11} className="text-[#8a6d29]" />
                            {room.area}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Content */}
                    <div
                      className={`p-4 sm:p-5 flex-1 flex flex-col gap-3.5 min-w-0 ${
                        isSingleCard ? 'lg:w-[58%] lg:p-6' : ''
                      }`}
                    >
                      {/* Room Name + Prominent Final Price */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="font-heading text-lg sm:text-xl font-bold text-[#171310] leading-snug truncate">
                            {roomName}
                          </h2>
                          <p className="text-xs text-[#6b5e50] mt-0.5 flex items-center gap-1.5">
                            <Tag size={11} className="text-[#cba858] shrink-0" />
                            <span className="truncate">{packageLabel}</span>
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-heading text-xl sm:text-2xl font-bold text-[#171310] leading-none">
                            {quote ? formatMoney(quote.totalPrice, isEn) : '--'}
                          </div>
                          {showGreenSavings ? (
                            <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] font-semibold">
                              {isEn
                                ? `Save ${formatMoney(savings, true)}`
                                : `Tiết kiệm ${formatMoney(savings, false)}`}
                            </span>
                          ) : showFlatPackagePill ? (
                            <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-[#f5efe2] text-[#7a6a58] border border-[#cba858]/30 text-[11px] font-medium">
                              {isEn ? 'Flat package rate' : 'Giá trọn gói'}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {/* Subtle Clickable 2h+1 → 4h Upsell or Smart Saving Tip */}
                      {upsell4h ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActivePresetCode(upsell4h.combo.code);
                            setCustomTimeOpen(false);
                            setClickPhase('idle');
                            setInlineRoomHint(null);
                            setRange({
                              start: startAt,
                              end: upsell4h.endAt4h,
                            });
                          }}
                          className="w-full text-left flex items-center justify-between gap-2 bg-[#cba858]/10 hover:bg-[#cba858]/20 border border-[#cba858]/30 hover:border-[#cba858]/60 rounded-lg px-2.5 py-1.5 text-[11px] text-[#6e541b] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <Sparkles
                              size={12}
                              className="text-[#b08a32] shrink-0"
                            />
                            <span>
                              {isEn
                                ? `+${formatMoney(upsell4h.diff, true)} for 1 extra hour (4h Combo)`
                                : `+${formatMoney(upsell4h.diff, false)} ở thêm 1 giờ (Combo 4h)`}
                            </span>
                          </span>
                          <ArrowRight
                            size={12}
                            className="text-[#8a6d29] shrink-0"
                          />
                        </button>
                      ) : topTip ? (
                        <div className="flex items-start gap-1.5 bg-[#cba858]/10 border border-[#cba858]/25 rounded-lg px-2.5 py-2 text-[11px] text-[#6e541b]">
                          <Sparkles
                            size={13}
                            className="text-[#b08a32] shrink-0 mt-0.5"
                          />
                          <span>{isEn ? topTip.messageEn : topTip.message}</span>
                        </div>
                      ) : null}

                      {/* Crisp Nhận / Trả stay summary + effortless +1h (+80k) / -1h controls */}
                      <div className="rounded-lg bg-[#FDFBF7] border border-[#cba858]/30 px-2.5 py-2 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex items-center gap-1.5 text-xs text-[#171310]">
                            <Clock
                              size={12}
                              className="text-[#cba858] shrink-0"
                            />
                            <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8a6d29] shrink-0">
                              {isEn ? 'Stay' : 'Nhận / Trả'}
                            </span>
                            <span className="font-semibold text-[#171310] truncate">
                              {stayWindowSummary}
                            </span>
                          </div>

                          <div className="inline-flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={!canDecreaseGlobal1h}
                              onClick={() => handleQuickAdjustEndHours(room, -1)}
                              title={isEn ? '1 hour earlier' : 'Giảm 1 giờ'}
                              className="min-h-[34px] sm:min-h-0 px-2 py-1 sm:py-0.5 rounded-md border border-[#cba858]/40 bg-white text-[11px] font-bold text-[#5a4a37] hover:bg-[#cba858]/15 hover:border-[#cba858] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            >
                              -1h
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickAdjustEndHours(room, 1)}
                              title={
                                isEn
                                  ? `Add 1 extra hour (+${formatMoney(extraHourPrice, true)})`
                                  : `Thêm 1 giờ (+${formatMoney(extraHourPrice, false)})`
                              }
                              className="min-h-[34px] sm:min-h-0 px-2.5 py-1 sm:py-0.5 rounded-md border border-[#cba858]/70 bg-white text-[11px] font-bold text-[#171310] hover:bg-[#cba858] hover:border-[#cba858] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              +1h (+{extraHourShort})
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f5efe2] border border-[#cba858]/30 text-[10px] font-semibold text-[#7c5c19]">
                            {isEn
                              ? `Extra hour: +${formatMoney(extraHourPrice, true)}/h`
                              : `Giờ thêm: +${formatMoney(extraHourPrice, false)}/giờ`}
                          </span>
                          {dailyNights > 1 && isDailyActive && (
                            <span className="text-[10px] font-medium text-[#8a6d29]">
                              {isEn
                                ? `${dailyNights} consecutive nights`
                                : `${dailyNights} đêm liên tiếp`}
                            </span>
                          )}
                        </div>

                        {expandedPickerRoomId !== room.id &&
                          inlineRoomHint?.roomId === room.id && (
                            <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                              {inlineRoomHint.message}
                            </p>
                          )}
                      </div>

                      {/* Mini Interactive 24h Availability Strip */}
                      {renderMiniStrip(card, false)}

                      {/* Card Actions Footer */}
                      <div className="mt-auto pt-3 border-t border-[#cba858]/15 flex flex-col sm:flex-row sm:items-center gap-2">
                        <Link
                          href={buildCheckoutHref(room)}
                          className="w-full sm:w-auto sm:flex-1 min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#171310] hover:bg-[#cba858] text-[#e6c88a] hover:text-[#171310] text-sm font-semibold rounded-lg transition-colors"
                        >
                          <span>{isEn ? 'Book now' : 'Đặt ngay'}</span>
                          <ArrowRight size={15} />
                        </Link>

                        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:shrink-0">
                          <button
                            type="button"
                            onClick={() => setPriceSheetRoom(room)}
                            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center px-3 py-2.5 border border-[#cba858]/40 text-[#5a4a37] hover:border-[#cba858] hover:text-[#171310] hover:bg-[#FDFBF7] text-xs font-semibold rounded-lg transition-colors cursor-pointer sm:shrink-0"
                          >
                            {isEn ? 'Price list' : 'Xem bảng giá'}
                          </button>

                          <a
                            href={buildRoomZaloHref(room)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={isEn ? 'Ask via Zalo' : 'Hỏi nhanh qua Zalo'}
                            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 sm:gap-1 px-2.5 py-2.5 border border-[#0068FF]/25 text-[#0068FF] hover:bg-[#0068FF]/5 text-xs font-semibold rounded-lg transition-colors sm:shrink-0"
                          >
                            <MessageCircle size={14} />
                            <span>Zalo</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="bg-white border border-[#cba858]/35 rounded-xl p-6 text-center space-y-2.5">
              <p className="font-heading text-lg text-[#171310]">
                {isEn
                  ? 'No rooms are free for this exact window'
                  : 'Chưa có phòng trống trọn khung giờ này'}
              </p>
              <p className="text-xs sm:text-sm text-[#6b5e50] max-w-lg mx-auto">
                {isEn
                  ? 'Tap any white slot on the room timelines below to pick a nearby available hour, or switch to another package.'
                  : 'Bạn có thể bấm trực tiếp vào ô trống trên lịch từng phòng bên dưới để chọn khung giờ gần nhất, hoặc đổi sang gói khác.'}
              </p>
            </div>
          )}

          {/* 2. UNAVAILABLE ROOMS COLLAPSIBLE SECTION */}
          {unavailableRooms.length > 0 && (
            <div className="pt-2">
              {availableRooms.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setUnavailableManualOpen((prev) =>
                      prev === null ? true : !prev
                    )
                  }
                  className="w-full min-h-[44px] flex items-center justify-between gap-2 px-4 py-3 bg-[#f7f2e8] hover:bg-[#f1e9da] border border-[#cba858]/25 rounded-xl text-xs sm:text-sm font-semibold text-[#5a4a37] transition-colors cursor-pointer"
                >
                  <span>
                    {isUnavailableExpanded
                      ? isEn
                        ? `Hide ${unavailableRooms.length} unavailable rooms`
                        : `Ẩn ${unavailableRooms.length} phòng đã kín khung này`
                      : isEn
                        ? `Show ${unavailableRooms.length} unavailable rooms for this time`
                        : `Xem ${unavailableRooms.length} phòng đã kín khung này`}
                  </span>
                  {isUnavailableExpanded ? (
                    <ChevronUp size={16} className="text-[#8a6d29]" />
                  ) : (
                    <ChevronDown size={16} className="text-[#8a6d29]" />
                  )}
                </button>
              )}

              {isUnavailableExpanded && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
                  {unavailableRooms.map((card) => {
                    const { room, collision, unavailableBadge } = card;
                    const roomName =
                      isEn && room.nameEn ? room.nameEn : room.name;
                    const propName =
                      isEn && room.property.nameEn
                        ? room.property.nameEn
                        : room.property.name;

                    return (
                      <article
                        key={room.id}
                        className="bg-[#faf7f2] border border-[#cba858]/20 rounded-xl p-4 space-y-3.5"
                      >
                        <div className="flex items-start gap-3">
                          <div className="relative w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-stone-200 border border-[#cba858]/20">
                            <Image
                              src={room.images[0] || '/images/hero-1.jpg'}
                              alt={roomName}
                              fill
                              sizes="64px"
                              className="object-cover opacity-80"
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="font-heading text-base font-bold text-[#2C261F] truncate">
                                  {roomName}
                                </h3>
                                <p className="text-[11px] text-[#7a6a58] truncate">
                                  {propName} • {room.capacity}{' '}
                                  {isEn ? 'guests' : 'khách'}
                                  {room.area ? ` • ${room.area}` : ''}
                                </p>
                              </div>

                              {/* Muted reason & next free time pill */}
                              {unavailableBadge && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-stone-200/80 text-[#5a4e42] text-[11px] font-semibold shrink-0">
                                  {collision?.status === 'BLOCK' ? (
                                    <Wrench size={11} />
                                  ) : (
                                    <Clock size={11} />
                                  )}
                                  <span>{unavailableBadge}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Mini 24h strip so user can spot free hours right away */}
                        {renderMiniStrip(card, true)}

                        {/* Compact footer actions */}
                        <div className="pt-2.5 border-t border-[#cba858]/15 flex flex-col sm:flex-row sm:items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPickerRoomId((prev) =>
                                prev === room.id ? null : room.id
                              )
                            }
                            className="w-full sm:w-auto sm:flex-1 min-h-[44px] sm:min-h-0 px-3 py-2 bg-white border border-[#cba858]/40 text-[#171310] hover:border-[#cba858] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                          >
                            {expandedPickerRoomId === room.id
                              ? isEn
                                ? 'Close timeline'
                                : 'Đóng lịch giờ'
                              : isEn
                                ? 'View other free hours'
                                : 'Xem giờ trống khác'}
                          </button>

                          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:shrink-0">
                            <button
                              type="button"
                              onClick={() => setPriceSheetRoom(room)}
                              className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center px-3 py-2 border border-[#cba858]/30 text-[#5a4a37] hover:text-[#171310] hover:bg-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                            >
                              {isEn ? 'Price list' : 'Xem bảng giá'}
                            </button>

                            <a
                              href={buildRoomZaloHref(room)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1 px-2.5 py-2 border border-[#0068FF]/25 text-[#0068FF] hover:bg-[#0068FF]/5 text-xs font-semibold rounded-lg transition-colors"
                            >
                              <MessageCircle size={13} />
                              <span>Zalo</span>
                            </a>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* === PHÒNG 501 DARK-GOLD PRICE SHEET MODAL === */}
      {priceSheetRoom && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Room price sheet' : 'Bảng giá phòng'}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#171310]/70 backdrop-blur-xs"
          onClick={() => setPriceSheetRoom(null)}
        >
          <div
            className="w-full sm:max-w-lg bg-[#171310] text-[#FDFBF7] border border-[#cba858]/50 border-b-0 sm:border-b rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[88vh] overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Drag Handle Pill */}
            <div className="sm:hidden pt-3 px-5">
              <div
                aria-hidden="true"
                className="sm:hidden w-10 h-1 rounded-full bg-[#cba858]/40 mx-auto mb-3"
              />
            </div>

            {/* Modal Header */}
            <div className="px-5 pb-4 sm:py-4 border-b border-[#cba858]/25 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] text-[#cba858] font-semibold">
                  ◆ 23 RESIDENCE • {isEn ? 'PRICE SHEET' : 'BẢNG GIÁ PHÒNG'}
                </p>
                <h3 className="font-heading text-xl text-[#e6c88a] mt-0.5">
                  {isEn && priceSheetRoom.nameEn
                    ? priceSheetRoom.nameEn
                    : priceSheetRoom.name}
                </h3>
                <p className="text-xs text-[#FDFBF7]/65 mt-0.5">
                  {isEn && priceSheetRoom.property.nameEn
                    ? priceSheetRoom.property.nameEn
                    : priceSheetRoom.property.name}
                  {' • '}
                  {priceSheetRoom.capacity} {isEn ? 'guests' : 'khách'}
                  {priceSheetRoom.area ? ` • ${priceSheetRoom.area}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPriceSheetRoom(null)}
                aria-label={isEn ? 'Close' : 'Đóng'}
                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 p-2 sm:p-1.5 inline-flex items-center justify-center rounded-lg text-[#e6c88a]/80 hover:text-[#171310] hover:bg-[#cba858] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Dark-Gold Price Table */}
            <div className="px-4 pt-4 sm:px-5 sm:pt-5">
              <div className="border border-[#cba858]/35 rounded-lg overflow-hidden">
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#231d17] text-[#e6c88a] border-b border-[#cba858]/35">
                      <th className="text-left px-3.5 py-2.5 font-semibold uppercase tracking-wider text-[10px]">
                        {isEn ? 'Package' : 'Gói dịch vụ'}
                      </th>
                      <th className="text-right px-3.5 py-2.5 font-semibold uppercase tracking-wider text-[10px]">
                        {isEn ? 'Mon – Thu' : 'Thứ 2 – Thứ 5'}
                      </th>
                      <th className="text-right px-3.5 py-2.5 font-semibold uppercase tracking-wider text-[10px]">
                        {isEn ? 'Fri – Sun' : 'Thứ 6 – CN'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#cba858]/20">
                    {activeCombos.map((combo) => {
                      const wdPrice = resolveComboBasePrice(
                        combo,
                        priceSheetRoom,
                        false,
                        overrides
                      );
                      const wePrice = resolveComboBasePrice(
                        combo,
                        priceSheetRoom,
                        true,
                        overrides
                      );
                      const label =
                        isEn && combo.nameEn ? combo.nameEn : combo.name;
                      const sub =
                        combo.kind === 'FIXED_WINDOW' &&
                        combo.startTime &&
                        combo.endTime
                          ? `${combo.startTime} – ${combo.endTime}${combo.crossDay ? ' (+1)' : ''}`
                          : combo.durationMinutes
                            ? formatDurationHuman(combo.durationMinutes, isEn)
                            : '';

                      return (
                        <tr
                          key={combo.id}
                          onClick={() => {
                            handleApplyPreset(combo, priceSheetRoom);
                            setPriceSheetRoom(null);
                          }}
                          className="hover:bg-[#cba858]/15 transition-colors cursor-pointer"
                          title={
                            isEn
                              ? 'Click to apply this package'
                              : 'Bấm để áp dụng gói này'
                          }
                        >
                          <td className="px-3.5 py-2.5">
                            <span className="font-semibold text-[#FDFBF7] block">
                              {label}
                            </span>
                            {sub && (
                              <span className="text-[11px] text-[#FDFBF7]/55">
                                {sub}
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-semibold text-[#e6c88a] whitespace-nowrap">
                            {formatMoney(wdPrice, isEn)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-semibold text-[#f3d89b] whitespace-nowrap">
                            {formatMoney(wePrice, isEn)}
                          </td>
                        </tr>
                      );
                    })}

                    <tr className="bg-[#1d1813]">
                      <td className="px-3.5 py-2.5">
                        <span className="font-medium text-[#FDFBF7]/85 block">
                          {isEn ? 'Extra Hour' : 'Giờ thêm'}
                        </span>
                        <span className="text-[11px] text-[#FDFBF7]/50">
                          {isEn ? 'Per hour' : 'Mỗi giờ thêm'}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold text-[#e6c88a]/90 whitespace-nowrap">
                        {formatMoney(
                          getHourlyUnitPrice(priceSheetRoom, false, {
                            hourlyOvertimeRate: settings.hourlyOvertimeRate,
                            extraHourPrice,
                          }),
                          isEn
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold text-[#f3d89b]/90 whitespace-nowrap">
                        {formatMoney(
                          getHourlyUnitPrice(priceSheetRoom, true, {
                            hourlyOvertimeRate: settings.hourlyOvertimeRate,
                            extraHourPrice,
                          }),
                          isEn
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <p className="mt-3 text-center text-[11px] text-[#FDFBF7]/60">
                {isEn
                  ? 'Tap any package row to apply it right away.'
                  : 'Bấm vào một gói bất kỳ để áp dụng ngay.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
