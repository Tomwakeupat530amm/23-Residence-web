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
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Calendar,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
  Moon,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import {
  PENDING_HOLD_MINUTES,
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
  resolveComboBasePrice,
  summarizeNightlyBreakdown,
  type ComboDefinition,
  type QuoteResult,
  type RoomComboOverride,
  type SpecialDateRuleInput,
} from '@/lib/combo-engine';
import {
  extractRoomHighlights,
  parseAreaSqm,
  type RoomHighlightResult,
} from '@/lib/room-highlights';
import {
  findNearestAvailableRange,
  type NearestAvailableRange,
} from '@/lib/calendar-availability';
import type { SiteSettingsDTO } from '@/lib/settings';
import {
  BookingModeBar,
  type BookingMode,
} from '@/components/booking/BookingModeBar';
import {
  DateRangePriceCalendar,
  type CalendarDaySummary,
} from '@/components/booking/DateRangePriceCalendar';
import { RoomPhotoCarousel } from '@/components/booking/RoomPhotoCarousel';
import {
  RoomDetailDrawer,
  type RoomDetailDrawerRoom,
} from '@/components/booking/RoomDetailDrawer';
import {
  MiniDateStrip,
  type MiniDateStripDay,
} from '@/components/booking/MiniDateStrip';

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
  amenities?: unknown;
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
    address?: string | null;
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
  initialCheckOutDate?: string; // YYYY-MM-DD (VN)
  initialMode?: BookingMode;
  initialLocation: string; // 'all' or property slug
  initialGuests: number;
  initialStartAt?: string; // ISO
  initialEndAt?: string; // ISO
  initialPresetCode?: string;
  initialRoomId?: string;
  hasExplicitQuery?: boolean;
  serverNowIso?: string;
  locale: string;
}

type SortOption = 'recommended' | 'price_asc' | 'area_desc';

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

interface CalendarApiDaySummary extends CalendarDaySummary {
  availableRoomCount: number;
  totalRooms: number;
  minDailyPrice: number | null;
  isWeekend: boolean;
  isPast: boolean;
  freeRoomIds: string[];
}

interface CalendarApiResponse {
  startMonth: string;
  months: number;
  weekendDays: number[];
  losDiscount3NightsPct: number;
  losDiscount7NightsPct: number;
  dates: Record<string, CalendarApiDaySummary>;
  branchCounts?: Record<string, { name: string; totalRooms: number }>;
}

interface RoomHourAddon {
  earlyHours: number;
  lateHours: number;
}

interface LiveApiSettings {
  extraHourPrice?: number;
  holdMinutes?: number;
  losDiscount3NightsPct?: number;
  losDiscount7NightsPct?: number;
  weekendDays?: number[];
  cancellationPolicy?: string | null;
  cancellationPolicyEn?: string | null;
}

interface SavedLastSearch {
  propertyId: string;
  mode: BookingMode;
  checkInDate: string;
  checkOutDate: string;
  guests: number;
}

interface RoomCardData {
  room: TimelineRoom;
  bufferMinutes: number;
  highlights: RoomHighlightResult;
  areaSqm: number;
  collision: CollisionInfo | null;
  unavailableBadge: string | null;
  effectiveStart: Date;
  effectiveEnd: Date;
  earlyHours: number;
  lateHours: number;
  canEarly1h: boolean;
  canEarly2h: boolean;
  canLate1h: boolean;
  canLate2h: boolean;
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
  miniDateDays: MiniDateStripDay[];
}

const LAST_SEARCH_STORAGE_KEY = '23r_last_search_v1';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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

function formatWeekdayShortDate(dateStr: string, isEn: boolean): string {
  try {
    const dt = parseVietnamDateTime(dateStr, '12:00');
    const dow = getVietnamDateParts(dt).dayOfWeek;
    const label = isEn ? WEEKDAY_SHORT_EN[dow] : WEEKDAY_SHORT_VI[dow];
    return `${label} ${formatShortDate(dateStr)}`;
  } catch {
    return formatShortDate(dateStr);
  }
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

function formatMoney(amount: number, isEn: boolean): string {
  const rounded = Math.round(amount);
  return isEn
    ? `${rounded.toLocaleString('en-US')} VND`
    : `${rounded.toLocaleString('vi-VN')}₫`;
}

function formatCompactK(amount: number, isEn: boolean): string {
  const rounded = Math.round(amount);
  if (rounded >= 1000 && rounded % 1000 === 0) {
    return `${rounded / 1000}k`;
  }
  if (rounded >= 10_000) {
    return `${Math.round(rounded / 1000)}k`;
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
    (dayDiff === 1 && fromHm === '14:00' && toP.hour >= 11 && toP.hour <= 17);

  if (dayDiff >= 1 && looksLikeDaily) {
    const nights = Math.max(1, dayDiff);
    const nightLabel = isEn
      ? `${nights} ${nights > 1 ? 'nights' : 'night'}`
      : `${nights} đêm`;
    return `${formatWeekdayShortDate(fromP.dateStr, isEn)} → ${formatWeekdayShortDate(toP.dateStr, isEn)} · ${nightLabel}`;
  }

  const nextFromDay = addDaysToDateStr(fromP.dateStr, 1);
  const endCue =
    toP.dateStr === nextFromDay
      ? isEn
        ? 'tomorrow'
        : 'hôm sau'
      : formatShortDate(toP.dateStr);
  return `${fromHm} → ${toHm} ${endCue} (${durShort})`;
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

function getShortComboChipLabel(combo: ComboDefinition, isEn: boolean): string {
  const code = combo.code.toUpperCase();
  if (code === '2_HOURS') return isEn ? '2h + 1h free' : '2h tặng 1h';
  if (code === '4_HOURS') return '4h';
  if (code === 'DAYTIME') return isEn ? 'Daytime' : 'Trong ngày';
  if (code === 'OVERNIGHT') return isEn ? 'Overnight' : 'Qua đêm';
  if (code === 'DAILY') return isEn ? 'Multi-day' : 'Ngày đêm';
  const raw = isEn && combo.nameEn ? combo.nameEn : combo.name;
  return raw.replace(/\s*\([^)]*\)\s*/g, '').trim() || raw;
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
    return { label: isEn ? 'Weekend Fri–Sun' : 'Cuối tuần T6–CN', isHoliday: false };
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

function resolveDailyWindowRange(params: {
  checkInDate: string;
  checkOutDate: string;
  todayVN: string;
  nowMs: number;
  stepMinutes: number;
  openHour: number;
  dailyStartTime: string;
  dailyEndTime: string;
}): { checkInDate: string; checkOutDate: string; start: Date; end: Date } {
  const {
    todayVN,
    nowMs,
    stepMinutes,
    openHour,
    dailyStartTime,
    dailyEndTime,
  } = params;
  let ciDate = params.checkInDate >= todayVN ? params.checkInDate : todayVN;
  const rawNights = Math.max(1, diffCalendarDays(ciDate, params.checkOutDate));
  let coDate = addDaysToDateStr(ciDate, rawNights);

  let start = parseVietnamDateTime(ciDate, dailyStartTime);
  if (ciDate === todayVN && start.getTime() < nowMs - 5 * 60_000) {
    const nextSlot = snapNextFutureSlot(ciDate, nowMs, stepMinutes, openHour);
    const nextParts = getVietnamDateParts(nextSlot);
    if (nextParts.dateStr === ciDate && nextParts.hour < 23) {
      start = nextSlot;
    } else {
      ciDate = addDaysToDateStr(todayVN, 1);
      coDate = addDaysToDateStr(ciDate, rawNights);
      start = parseVietnamDateTime(ciDate, dailyStartTime);
    }
  }

  const end = parseVietnamDateTime(coDate, dailyEndTime);
  return { checkInDate: ciDate, checkOutDate: coDate, start, end };
}

function getUpcomingWeekendRange(
  todayVN: string,
  nowMs: number
): { checkIn: string; checkOut: string } {
  const todayParts = getVietnamDateParts(new Date(nowMs));
  let deltaToFri = (5 - todayParts.dayOfWeek + 7) % 7;
  if (deltaToFri === 0 && todayParts.hour >= 22) {
    deltaToFri = 7;
  }
  const fri = addDaysToDateStr(todayVN, deltaToFri);
  const sun = addDaysToDateStr(fri, 2);
  return { checkIn: fri, checkOut: sun };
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

/**
 * Checks whether extending check-out or shifting check-in is strictly collision-free
 * including trailing cleaning buffer before any upcoming booking/block.
 */
function canShiftCheckInOut(
  room: TimelineRoom,
  candidateStart: Date,
  candidateEnd: Date,
  nowMs: number,
  bufferMinutes: number,
  isEn: boolean
): boolean {
  if (candidateEnd.getTime() <= candidateStart.getTime()) return false;
  if (
    checkRangeCollision(
      room,
      candidateStart,
      candidateEnd,
      nowMs,
      bufferMinutes,
      isEn
    ) !== null
  ) {
    return false;
  }

  // Also ensure candidateEnd + cleaning buffer does not encroach on a next booking/block
  const bufferMs = Math.max(0, bufferMinutes) * 60_000;
  if (bufferMs > 0) {
    const endWithBufferMs = candidateEnd.getTime() + bufferMs;
    const intervals = collectBusyIntervals(room, 0);
    for (const item of intervals) {
      if (item.status === 'BUFFER') continue;
      if (
        candidateStart.getTime() < item.endMs &&
        endWithBufferMs > item.startMs
      ) {
        return false;
      }
    }
  }
  return true;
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

function checkCalendarDailyCollision(
  roomId: string,
  checkInDate: string,
  nights: number,
  calendarDates: Record<string, CalendarApiDaySummary>,
  isEn: boolean
): { collision: CollisionInfo; badge: string } | null {
  for (let i = 0; i < nights; i++) {
    const dayStr = i === 0 ? checkInDate : addDaysToDateStr(checkInDate, i);
    const summary = calendarDates[dayStr];
    if (!summary) continue;
    if (summary.isPast) {
      return {
        collision: {
          status: 'PAST',
          detail: isEn ? 'Selected date has passed' : 'Ngày đã chọn đã qua',
        },
        badge: isEn ? 'Date passed' : 'Ngày đã qua',
      };
    }
    if (!summary.freeRoomIds.includes(roomId)) {
      const shortD = formatShortDate(dayStr);
      return {
        collision: {
          status: 'BOOKED',
          detail: isEn ? `Booked on ${shortD}` : `Đã kín đêm ${shortD}`,
        },
        badge: isEn ? `Booked ${shortD}` : `Đã kín ${shortD}`,
      };
    }
  }
  return null;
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
        amenities: r.amenities !== undefined ? r.amenities : fb?.amenities,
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
          address:
            typeof propRaw?.address === 'string'
              ? propRaw.address
              : typeof r.propertyAddress === 'string'
                ? r.propertyAddress
                : fb?.property.address ?? null,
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

function mergeNormalizedRoomChunks(chunks: TimelineRoom[][]): TimelineRoom[] {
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
  stayWindowSummary: string;
  isEn: boolean;
  isPickingThisRoom: boolean;
  roomHint: string | null;
  hoverSlotMs: number | null;
  onHoverSlot: (ms: number | null) => void;
  onDonePicking: () => void;
  onCustomFromChange: (dateStr: string, timeStr: string) => void;
  onCustomToChange: (dateStr: string, timeStr: string) => void;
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
  stayWindowSummary,
  isEn,
  isPickingThisRoom,
  roomHint,
  hoverSlotMs,
  onHoverSlot,
  onDonePicking,
  onCustomFromChange,
  onCustomToChange,
  onSlotClick,
}: ExpandedSlotPickerProps) {
  const { room, bufferMinutes, quote, collision } = card;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isRoomFreeForRange = collision === null;

  const nextSelectedDate = useMemo(
    () => addDaysToDateStr(selectedDate, 1),
    [selectedDate]
  );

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

  let firstFreeMarked = false;

  return (
    <div className="pt-2.5 border-t border-[#cba858]/20 space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="bg-[#FDFBF7] border border-[#cba858]/35 rounded-lg px-2.5 py-1.5 flex flex-col gap-0.5 min-w-0">
          <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8a6d29]">
            {isEn ? 'Check-in' : 'Nhận phòng'}
          </span>
          <div className="flex items-center gap-1.5 font-semibold text-[#171310] min-w-0">
            <select
              aria-label={isEn ? 'Check-in date' : 'Ngày nhận phòng'}
              value={fromDateStr}
              onChange={(e) => onCustomFromChange(e.target.value, fromTimeStr)}
              className="min-w-0 flex-1 text-base md:text-sm min-h-[44px] md:min-h-[36px] bg-transparent focus:outline-none cursor-pointer text-[#171310]"
            >
              {checkInDateOptions.map((d) => (
                <option key={d} value={d}>
                  {formatDateWithWeekday(d, isEn)}
                </option>
              ))}
            </select>
            <span className="text-[#cba858] shrink-0">•</span>
            <select
              aria-label={isEn ? 'Check-in time' : 'Giờ nhận phòng'}
              value={
                timeOptions.includes(fromTimeStr) ? fromTimeStr : timeOptions[0]
              }
              onChange={(e) => onCustomFromChange(fromDateStr, e.target.value)}
              className="shrink-0 text-base md:text-sm min-h-[44px] md:min-h-[36px] bg-transparent focus:outline-none cursor-pointer text-[#171310]"
            >
              {timeOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="bg-[#FDFBF7] border border-[#cba858]/35 rounded-lg px-2.5 py-1.5 flex flex-col gap-0.5 min-w-0">
          <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8a6d29]">
            {isEn ? 'Check-out' : 'Trả phòng'}
          </span>
          <div className="flex items-center gap-1.5 font-semibold text-[#171310] min-w-0">
            <select
              aria-label={isEn ? 'Check-out date' : 'Ngày trả phòng'}
              value={toDateStr}
              onChange={(e) => onCustomToChange(e.target.value, toTimeStr)}
              className="min-w-0 flex-1 text-base md:text-sm min-h-[44px] md:min-h-[36px] bg-transparent focus:outline-none cursor-pointer text-[#171310]"
            >
              {checkOutDateOptions.map((d) => (
                <option key={d} value={d}>
                  {formatDateWithWeekday(d, isEn)}
                </option>
              ))}
            </select>
            <span className="text-[#cba858] shrink-0">•</span>
            <select
              aria-label={isEn ? 'Check-out time' : 'Giờ trả phòng'}
              value={
                timeOptions.includes(toTimeStr) ? toTimeStr : timeOptions[0]
              }
              onChange={(e) => onCustomToChange(toDateStr, e.target.value)}
              className="shrink-0 text-base md:text-sm min-h-[44px] md:min-h-[36px] bg-transparent focus:outline-none cursor-pointer text-[#171310]"
            >
              {timeOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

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
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#cba858]/15 text-[11px] font-semibold text-[#7c5c19] cursor-pointer touch-manipulation"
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

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleScrollStep(-1)}
          aria-label={isEn ? 'Scroll earlier hours' : 'Xem giờ trước'}
          className="hidden sm:flex w-7 h-12 rounded-md border border-[#cba858]/30 bg-[#FDFBF7] hover:bg-[#cba858]/15 hover:border-[#cba858] text-[#5a4a37] items-center justify-center shrink-0 transition-colors cursor-pointer touch-manipulation"
        >
          <ChevronLeft size={14} />
        </button>

        <div
          ref={scrollRef}
          className="flex-1 min-w-0 overflow-x-auto pb-1.5 snap-x snap-proximity overscroll-x-contain [scrollbar-width:none] sm:[scrollbar-width:thin] sm:[scrollbar-color:rgba(203,168,88,0.45)_transparent] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:[&::-webkit-scrollbar]:block"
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
                      'min-w-[54px] min-h-[48px] px-1.5 rounded-lg border flex flex-col items-center justify-center text-[11px] sm:text-[10px] font-semibold transition-all select-none shrink-0 snap-start touch-manipulation active:scale-[0.96] ';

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
          className="hidden sm:flex w-7 h-12 rounded-md border border-[#cba858]/30 bg-[#FDFBF7] hover:bg-[#cba858]/15 hover:border-[#cba858] text-[#5a4a37] items-center justify-center shrink-0 transition-colors cursor-pointer touch-manipulation"
        >
          <ChevronRight size={14} />
        </button>
      </div>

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
  initialCheckOutDate,
  initialMode,
  initialLocation,
  initialGuests,
  initialStartAt,
  initialEndAt,
  initialPresetCode,
  initialRoomId,
  hasExplicitQuery = false,
  serverNowIso,
  locale,
}: CinemaRoomTimelineProps) {
  const router = useRouter();
  const isEn = locale === 'en';
  const stepMinutes = settings.slotStepMinutes === 30 ? 30 : 60;
  const stepMs = stepMinutes * 60_000;
  const openHour = Math.max(0, Math.min(23, settings.openHour ?? 0));

  const activeCombos = useMemo(() => {
    const src = combos.length > 0 ? combos : DEFAULT_FALLBACK_COMBOS;
    return [...src]
      .filter((c) => c.isActive !== false)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [combos]);

  const dailyCombo = useMemo(
    () =>
      activeCombos.find((c) => c.code.toUpperCase() === 'DAILY') ??
      DEFAULT_FALLBACK_COMBOS[4],
    [activeCombos]
  );

  const overnightCombo = useMemo(
    () =>
      activeCombos.find((c) => c.code.toUpperCase() === 'OVERNIGHT') ??
      DEFAULT_FALLBACK_COMBOS[3],
    [activeCombos]
  );

  const hourlyCombos = useMemo(
    () =>
      activeCombos.filter((c) => {
        const code = c.code.toUpperCase();
        return code !== 'DAILY' && code !== 'OVERNIGHT';
      }),
    [activeCombos]
  );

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

  const resolvedInitialDate =
    initialDate >= todayVN ? initialDate : todayVN;
  const resolvedInitialCheckOut =
    initialCheckOutDate && initialCheckOutDate > resolvedInitialDate
      ? initialCheckOutDate
      : addDaysToDateStr(resolvedInitialDate, 1);

  const [bookingMode, setBookingMode] = useState<BookingMode>(
    () => initialMode ?? 'hourly'
  );
  const [selectedProperty, setSelectedProperty] = useState<string>(
    initialLocation || 'all'
  );
  const [checkInDate, setCheckInDate] = useState<string>(resolvedInitialDate);
  const [checkOutDate, setCheckOutDate] = useState<string>(
    resolvedInitialCheckOut
  );
  const [guests, setGuests] = useState<number>(Math.max(1, initialGuests || 2));
  const [sortBy, setSortBy] = useState<SortOption>('recommended');

  const [calendarOpen, setCalendarOpen] = useState<boolean>(false);
  const [calendarVisibleMonth, setCalendarVisibleMonth] = useState<string>(() =>
    resolvedInitialDate.slice(0, 7)
  );
  const [calendarCache, setCalendarCache] = useState<
    Record<string, CalendarApiResponse>
  >({});
  const [isCalendarLoading, setIsCalendarLoading] = useState<boolean>(false);

  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const fromDateInputRef = useRef<HTMLInputElement | null>(null);
  const toDateInputRef = useRef<HTMLInputElement | null>(null);
  const filterCardRef = useRef<HTMLDivElement | null>(null);
  const [showCompactStickyBar, setShowCompactStickyBar] =
    useState<boolean>(false);

  useEffect(() => {
    const el = filterCardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowCompactStickyBar(
          !entry.isIntersecting && entry.boundingClientRect.bottom < 24
        );
      },
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const [range, setRange] = useState<{ start: Date; end: Date }>(() => {
    const baseNow = serverNowIso ? Date.parse(serverNowIso) : Date.now();
    if (initialMode === 'daily') {
      const resolved = resolveDailyWindowRange({
        checkInDate: resolvedInitialDate,
        checkOutDate: resolvedInitialCheckOut,
        todayVN: getVietnamTodayStr(new Date(baseNow)),
        nowMs: baseNow,
        stepMinutes,
        openHour,
        dailyStartTime: dailyCombo.startTime || '14:00',
        dailyEndTime: dailyCombo.endTime || '11:00',
      });
      return { start: resolved.start, end: resolved.end };
    }
    if (initialStartAt && initialEndAt) {
      const s = new Date(initialStartAt);
      const e = new Date(initialEndAt);
      if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e > s) {
        return { start: s, end: e };
      }
    }
    if (initialMode === 'overnight') {
      const oStart = overnightCombo.startTime || '22:00';
      const oEnd = overnightCombo.endTime || '10:00';
      let target = resolvedInitialDate;
      let s = parseVietnamDateTime(target, oStart);
      if (s.getTime() < baseNow - 5 * 60_000) {
        target = addDaysToDateStr(getVietnamTodayStr(new Date(baseNow)), 1);
        s = parseVietnamDateTime(target, oStart);
      }
      const e = parseVietnamDateTime(addDaysToDateStr(target, 1), oEnd);
      return { start: s, end: e };
    }
    const defaultStart = snapNextFutureSlot(
      resolvedInitialDate,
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
    if (initialMode === 'daily') return 'DAILY';
    if (initialMode === 'overnight') return 'OVERNIGHT';
    if (initialPresetCode) return initialPresetCode;
    if (initialStartAt && initialEndAt) return 'CUSTOM';
    const has2h = hourlyCombos.some((c) => c.code === '2_HOURS');
    return has2h ? '2_HOURS' : 'CUSTOM';
  });

  const [customTimeOpen, setCustomTimeOpen] = useState<boolean>(false);
  const [apiSettings, setApiSettings] = useState<LiveApiSettings>({});
  const [liveOverrides, setLiveOverrides] =
    useState<RoomComboOverride[]>(overrides);

  // Per-room Early Check-in / Late Check-out tick add-ons (#13)
  const [roomHourAddons, setRoomHourAddons] = useState<
    Record<string, RoomHourAddon>
  >({});

  // Room Detail Drawer (#12)
  const [drawerRoomId, setDrawerRoomId] = useState<string | null>(null);

  const [allRooms, setAllRooms] = useState<TimelineRoom[]>(initialRooms);
  const [hasAllPropertiesLoaded, setHasAllPropertiesLoaded] = useState<boolean>(
    (initialLocation || 'all') === 'all'
  );
  const [isLoadingRooms, setIsLoadingRooms] = useState<boolean>(false);
  const [fetchWarning, setFetchWarning] = useState<string | null>(null);

  // Interactive per-room inline hourly picker state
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
  const [unavailableManualOpen, setUnavailableManualOpen] = useState<
    boolean | null
  >(null);

  const didInitialFetchSkipRef = useRef<boolean>(false);
  const hasRestoredStorageRef = useRef<boolean>(false);

  const dailyNightsCount = useMemo(
    () => Math.max(1, diffCalendarDays(checkInDate, checkOutDate)),
    [checkInDate, checkOutDate]
  );

  // Active calendar cache lookup for current branch & guest count
  const calendarPropertyKey =
    selectedProperty === 'all' ? 'ALL' : selectedProperty;

  const activeCalendarMeta = useMemo(() => {
    const exactKey = `${calendarVisibleMonth}|${calendarPropertyKey}|${guests}`;
    if (calendarCache[exactKey]) return calendarCache[exactKey];
    const checkInMonthKey = `${checkInDate.slice(0, 7)}|${calendarPropertyKey}|${guests}`;
    if (calendarCache[checkInMonthKey]) return calendarCache[checkInMonthKey];
    return null;
  }, [
    calendarCache,
    calendarVisibleMonth,
    calendarPropertyKey,
    guests,
    checkInDate,
  ]);

  // Merge all cached calendar months for the active property + guests so range selection across month boundaries stays seamless
  const activeCalendarDates = useMemo<
    Record<string, CalendarApiDaySummary>
  >(() => {
    const suffix = `|${calendarPropertyKey}|${guests}`;
    const merged: Record<string, CalendarApiDaySummary> = {};
    for (const [key, payload] of Object.entries(calendarCache)) {
      if (!key.endsWith(suffix)) continue;
      Object.assign(merged, payload.dates);
    }
    if (activeCalendarMeta) {
      Object.assign(merged, activeCalendarMeta.dates);
    }
    return merged;
  }, [calendarCache, calendarPropertyKey, guests, activeCalendarMeta]);

  const weekendDays = useMemo(() => {
    if (
      activeCalendarMeta?.weekendDays &&
      activeCalendarMeta.weekendDays.length > 0
    ) {
      return activeCalendarMeta.weekendDays;
    }
    if (apiSettings.weekendDays && apiSettings.weekendDays.length > 0) {
      return apiSettings.weekendDays;
    }
    return settings.weekendDays && settings.weekendDays.length > 0
      ? settings.weekendDays
      : DEFAULT_WEEKEND_DAYS;
  }, [activeCalendarMeta, apiSettings.weekendDays, settings.weekendDays]);

  const losDiscount3NightsPct = useMemo(() => {
    if (typeof activeCalendarMeta?.losDiscount3NightsPct === 'number') {
      return activeCalendarMeta.losDiscount3NightsPct;
    }
    if (typeof apiSettings.losDiscount3NightsPct === 'number') {
      return apiSettings.losDiscount3NightsPct;
    }
    return settings.losDiscount3NightsPct ?? 0;
  }, [
    activeCalendarMeta,
    apiSettings.losDiscount3NightsPct,
    settings.losDiscount3NightsPct,
  ]);

  const losDiscount7NightsPct = useMemo(() => {
    if (typeof activeCalendarMeta?.losDiscount7NightsPct === 'number') {
      return activeCalendarMeta.losDiscount7NightsPct;
    }
    if (typeof apiSettings.losDiscount7NightsPct === 'number') {
      return apiSettings.losDiscount7NightsPct;
    }
    return settings.losDiscount7NightsPct ?? 0;
  }, [
    activeCalendarMeta,
    apiSettings.losDiscount7NightsPct,
    settings.losDiscount7NightsPct,
  ]);

  const extraHourPrice = useMemo(() => {
    if (apiSettings.extraHourPrice && apiSettings.extraHourPrice > 0) {
      return apiSettings.extraHourPrice;
    }
    return settings.extraHourPrice && settings.extraHourPrice > 0
      ? settings.extraHourPrice
      : 80000;
  }, [apiSettings.extraHourPrice, settings.extraHourPrice]);

  const extraHourShort = useMemo(
    () => formatCompactK(extraHourPrice, isEn),
    [extraHourPrice, isEn]
  );

  // Real holdMinutes from settings (unified fallback PENDING_HOLD_MINUTES)
  const effectiveHoldMinutes = useMemo(() => {
    if (
      typeof apiSettings.holdMinutes === 'number' &&
      apiSettings.holdMinutes > 0
    ) {
      return apiSettings.holdMinutes;
    }
    if (typeof settings.holdMinutes === 'number' && settings.holdMinutes > 0) {
      return settings.holdMinutes;
    }
    return PENDING_HOLD_MINUTES;
  }, [apiSettings.holdMinutes, settings.holdMinutes]);

  const effectiveCancellationPolicy = useMemo(() => {
    if (isEn) {
      return (
        apiSettings.cancellationPolicyEn ??
        settings.cancellationPolicyEn ??
        apiSettings.cancellationPolicy ??
        settings.cancellationPolicy ??
        null
      );
    }
    return (
      apiSettings.cancellationPolicy ?? settings.cancellationPolicy ?? null
    );
  }, [
    isEn,
    apiSettings.cancellationPolicy,
    apiSettings.cancellationPolicyEn,
    settings.cancellationPolicy,
    settings.cancellationPolicyEn,
  ]);

  // #16 Restore last search from localStorage ONLY when URL has no explicit query params
  useEffect(() => {
    if (hasRestoredStorageRef.current) return;
    hasRestoredStorageRef.current = true;
    if (hasExplicitQuery) return;

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(LAST_SEARCH_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<SavedLastSearch>;
        if (!parsed || typeof parsed !== 'object') return;

        const validMode: BookingMode | null =
          parsed.mode === 'hourly' ||
          parsed.mode === 'overnight' ||
          parsed.mode === 'daily'
            ? parsed.mode
            : null;
        if (!validMode) return;

        if (typeof parsed.propertyId === 'string') {
          if (parsed.propertyId === 'all') {
            setSelectedProperty('all');
          } else {
            const matched = properties.find(
              (p) => p.slug === parsed.propertyId || p.id === parsed.propertyId
            );
            if (matched) setSelectedProperty(matched.slug);
          }
        }

        if (
          typeof parsed.guests === 'number' &&
          Number.isFinite(parsed.guests)
        ) {
          setGuests(Math.max(1, Math.min(6, Math.round(parsed.guests))));
        }

        const savedCi =
          typeof parsed.checkInDate === 'string' &&
          DATE_RE.test(parsed.checkInDate) &&
          parsed.checkInDate >= todayVN
            ? parsed.checkInDate
            : todayVN;
        const savedCo =
          typeof parsed.checkOutDate === 'string' &&
          DATE_RE.test(parsed.checkOutDate) &&
          parsed.checkOutDate > savedCi
            ? parsed.checkOutDate
            : addDaysToDateStr(savedCi, 1);

        setBookingMode(validMode);
        setCheckInDate(savedCi);
        setCheckOutDate(savedCo);
        setCalendarVisibleMonth(savedCi.slice(0, 7));

        if (validMode === 'daily') {
          const resolved = resolveDailyWindowRange({
            checkInDate: savedCi,
            checkOutDate: savedCo,
            todayVN,
            nowMs,
            stepMinutes,
            openHour,
            dailyStartTime: dailyCombo.startTime || '14:00',
            dailyEndTime: dailyCombo.endTime || '11:00',
          });
          setCheckInDate(resolved.checkInDate);
          setCheckOutDate(resolved.checkOutDate);
          setRange({ start: resolved.start, end: resolved.end });
          setActivePresetCode('DAILY');
        } else if (validMode === 'overnight') {
          const oStart = overnightCombo.startTime || '22:00';
          const oEnd = overnightCombo.endTime || '10:00';
          let target = savedCi;
          let s = parseVietnamDateTime(target, oStart);
          if (s.getTime() < nowMs - 5 * 60_000) {
            target = addDaysToDateStr(todayVN, 1);
            s = parseVietnamDateTime(target, oStart);
          }
          const e = parseVietnamDateTime(addDaysToDateStr(target, 1), oEnd);
          setCheckInDate(target);
          setCheckOutDate(addDaysToDateStr(target, 1));
          setRange({ start: s, end: e });
          setActivePresetCode('OVERNIGHT');
        } else {
          const nextStart = snapNextFutureSlot(
            savedCi,
            nowMs,
            stepMinutes,
            openHour
          );
          setRange({
            start: nextStart,
            end: new Date(nextStart.getTime() + 3 * 60 * 60_000),
          });
          setActivePresetCode('2_HOURS');
        }
      } catch {
        // Ignore storage read errors (private mode / corrupted value)
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    hasExplicitQuery,
    properties,
    todayVN,
    nowMs,
    stepMinutes,
    openHour,
    dailyCombo.startTime,
    dailyCombo.endTime,
    overnightCombo.startTime,
    overnightCombo.endTime,
  ]);

  // #16 Persist last search to localStorage safely
  useEffect(() => {
    if (!hasRestoredStorageRef.current) return;
    try {
      const payload: SavedLastSearch = {
        propertyId: selectedProperty,
        mode: bookingMode,
        checkInDate,
        checkOutDate,
        guests,
      };
      window.localStorage.setItem(
        LAST_SEARCH_STORAGE_KEY,
        JSON.stringify(payload)
      );
    } catch {
      // Ignore storage write errors
    }
  }, [selectedProperty, bookingMode, checkInDate, checkOutDate, guests]);

  // #2 + #3 Fetch /api/availability/calendar?month=YYYY-MM&months=2&propertyId=...&guests=...
  // Cached in state by `${month}|${propertyId}|${guests}`
  const calendarCacheKey = `${calendarVisibleMonth}|${calendarPropertyKey}|${guests}`;
  const isCalendarKeyCached = Boolean(calendarCache[calendarCacheKey]);

  useEffect(() => {
    if (bookingMode !== 'daily' && !calendarOpen) return;
    if (isCalendarKeyCached) return;

    const controller = new AbortController();
    const fetchCalendar = async () => {
      setIsCalendarLoading(true);
      try {
        const sp = new URLSearchParams({
          month: calendarVisibleMonth,
          months: '2',
          propertyId: calendarPropertyKey,
          guests: String(guests),
        });
        const res = await fetch(`/api/availability/calendar?${sp.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`CALENDAR_HTTP_${res.status}`);
        const json = (await res.json()) as CalendarApiResponse;
        if (json && json.dates) {
          setCalendarCache((prev) => ({
            ...prev,
            [calendarCacheKey]: json,
          }));
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      } finally {
        if (!controller.signal.aborted) {
          setIsCalendarLoading(false);
        }
      }
    };

    void fetchCalendar();
    return () => controller.abort();
  }, [
    bookingMode,
    calendarOpen,
    calendarVisibleMonth,
    calendarPropertyKey,
    guests,
    calendarCacheKey,
    isCalendarKeyCached,
  ]);

  // Plan how many 48h chunks to load from /api/availability
  const availabilityFetchPlan = useMemo(() => {
    const dayStartMs = parseVietnamDateTime(checkInDate, '00:00').getTime();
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
    const maxChunks = 4;
    const chunks = Math.min(maxChunks, Math.max(1, Math.ceil(neededHours / 48)));
    return {
      hours: 48,
      chunks,
      extendsBeyondLoadedHorizon: neededHours > chunks * 48,
    };
  }, [checkInDate, endAt]);

  // Fetch /api/availability?property=all whenever checkInDate, guests, or multi-day window chunks change
  useEffect(() => {
    const matchesInitialAll =
      checkInDate === resolvedInitialDate &&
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
                ? checkInDate
                : addDaysToDateStr(checkInDate, chunkIdx * 2);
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
          const obj = firstPayload as Record<string, unknown>;
          if (obj.settings && typeof obj.settings === 'object') {
            const s = obj.settings as Record<string, unknown>;
            setApiSettings({
              extraHourPrice:
                typeof s.extraHourPrice === 'number' && s.extraHourPrice > 0
                  ? s.extraHourPrice
                  : undefined,
              holdMinutes:
                typeof s.holdMinutes === 'number' && s.holdMinutes > 0
                  ? s.holdMinutes
                  : undefined,
              losDiscount3NightsPct:
                typeof s.losDiscount3NightsPct === 'number'
                  ? s.losDiscount3NightsPct
                  : undefined,
              losDiscount7NightsPct:
                typeof s.losDiscount7NightsPct === 'number'
                  ? s.losDiscount7NightsPct
                  : undefined,
              weekendDays: Array.isArray(s.weekendDays)
                ? s.weekendDays.filter(
                    (d): d is number => typeof d === 'number'
                  )
                : undefined,
              cancellationPolicy:
                typeof s.cancellationPolicy === 'string'
                  ? s.cancellationPolicy
                  : undefined,
              cancellationPolicyEn:
                typeof s.cancellationPolicyEn === 'string'
                  ? s.cancellationPolicyEn
                  : undefined,
            });
          }
          if (Array.isArray(obj.overrides)) {
            const parsedOverrides: RoomComboOverride[] = [];
            for (const item of obj.overrides) {
              if (!item || typeof item !== 'object') continue;
              const rec = item as Record<string, unknown>;
              if (
                typeof rec.roomId === 'string' &&
                typeof rec.comboId === 'string' &&
                typeof rec.weekdayPrice === 'number' &&
                typeof rec.weekendPrice === 'number'
              ) {
                parsedOverrides.push({
                  roomId: rec.roomId,
                  comboId: rec.comboId,
                  weekdayPrice: rec.weekdayPrice,
                  weekendPrice: rec.weekendPrice,
                });
              }
            }
            if (parsedOverrides.length > 0) {
              setLiveOverrides(parsedOverrides);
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
    checkInDate,
    guests,
    availabilityFetchPlan.hours,
    availabilityFetchPlan.chunks,
    resolvedInitialDate,
    initialLocation,
    initialGuests,
    initialRooms,
    isEn,
  ]);

  const rooms = useMemo(() => {
    if (selectedProperty === 'all') return allRooms;
    return allRooms.filter((r) => r.property.slug === selectedProperty);
  }, [allRooms, selectedProperty]);

  const fromParts = useMemo(() => getVietnamDateParts(startAt), [startAt]);
  const toParts = useMemo(() => getVietnamDateParts(endAt), [endAt]);
  const fromDateStr = fromParts.dateStr;
  const fromTimeStr = `${pad2(fromParts.hour)}:${pad2(fromParts.minute)}`;
  const toDateStr = toParts.dateStr;
  const toTimeStr = `${pad2(toParts.hour)}:${pad2(toParts.minute)}`;

  // Future-only hourly strip columns (only used in hourly & overnight modes)
  const miniStripConfig = useMemo(() => {
    const dayOriginMs = parseVietnamDateTime(checkInDate, '00:00').getTime();
    const hourMs = 60 * 60_000;

    let startHourOffset: number;
    let totalSlots: number;

    if (checkInDate === todayVN) {
      const elapsedHours = Math.max(
        0,
        Math.ceil((nowMs - dayOriginMs) / hourMs)
      );
      startHourOffset = Math.min(24, elapsedHours);
      const remainingToday = Math.max(0, 24 - startHourOffset);
      totalSlots = remainingToday < 6 ? 10 : remainingToday;
    } else {
      const bookingStartsEarly =
        fromParts.dateStr === checkInDate && fromParts.hour < 8;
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
    checkInDate,
    todayVN,
    nowMs,
    fromParts.dateStr,
    fromParts.hour,
    weekendDays,
  ]);

  const miniDayColumns = miniStripConfig.cols;

  // Visible hourly combos for hourly mode (hide combos whose fixed check-in passed today)
  const visibleHourlyCombos = useMemo(() => {
    return hourlyCombos.filter((combo) => {
      if (combo.kind === 'FIXED_WINDOW' && combo.startTime && combo.endTime) {
        const comboStart = parseVietnamDateTime(checkInDate, combo.startTime);
        if (comboStart.getTime() < nowMs - 5 * 60_000) {
          return false;
        }
        return true;
      }
      if (checkInDate === todayVN) {
        const nextSlot = snapNextFutureSlot(
          checkInDate,
          nowMs,
          stepMinutes,
          openHour
        );
        if (getVietnamDateParts(nextSlot).dateStr > checkInDate) {
          return false;
        }
      }
      return true;
    });
  }, [hourlyCombos, checkInDate, todayVN, nowMs, stepMinutes, openHour]);

  // 36h detailed timeline columns for inline expanded hourly slot picker
  const detailedSlots = useMemo<TimeSlotColumn[]>(() => {
    const totalCols = Math.round((36 * 60) / stepMinutes);
    const origin = parseVietnamDateTime(checkInDate, `${pad2(openHour)}:00`);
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
  }, [checkInDate, openHour, stepMinutes, stepMs, weekendDays]);

  // Available room counts per property for active window (used by branch pills + other-branch recovery)
  const propertyFreeCounts = useMemo(() => {
    const bySlug: Record<string, number> = {};
    let total = 0;
    const useCalendarCheck =
      bookingMode === 'daily' &&
      selectedProperty === 'all' &&
      Object.keys(activeCalendarDates).length > 0;

    for (const room of allRooms) {
      const buf = getEffectiveBufferMinutes(room, settings);
      const intervalFree =
        checkRangeCollision(room, startAt, endAt, nowMs, buf, isEn) === null;
      const calCollision = useCalendarCheck
        ? checkCalendarDailyCollision(
            room.id,
            checkInDate,
            dailyNightsCount,
            activeCalendarDates,
            isEn
          )
        : null;
      if (intervalFree && !calCollision) {
        total += 1;
        bySlug[room.property.slug] = (bySlug[room.property.slug] ?? 0) + 1;
      }
    }
    return { total, bySlug };
  }, [
    allRooms,
    bookingMode,
    selectedProperty,
    activeCalendarDates,
    checkInDate,
    dailyNightsCount,
    startAt,
    endAt,
    nowMs,
    settings,
    isEn,
  ]);

  // Real available room counts & target windows per hourly combo chip
  const hourlyPackageAvailabilityByCode = useMemo(() => {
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

    for (const combo of hourlyCombos) {
      if (combo.kind === 'FIXED_WINDOW' && combo.startTime && combo.endTime) {
        const s = parseVietnamDateTime(checkInDate, combo.startTime);
        const endDate = combo.crossDay
          ? addDaysToDateStr(checkInDate, 1)
          : checkInDate;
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
        candidateParts.dateStr !== checkInDate ||
        candidateStart.getTime() < nowMs
      ) {
        candidateStart = snapNextFutureSlot(
          checkInDate,
          nowMs,
          stepMinutes,
          openHour
        );
      }

      let candidateEnd = new Date(candidateStart.getTime() + durationMs);
      let freeCount = countFreeForWindow(candidateStart, candidateEnd);

      if (freeCount === 0 && rooms.length > 0) {
        for (const col of detailedSlots) {
          if (col.dateStr !== checkInDate || col.startMs < nowMs) continue;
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
    hourlyCombos,
    checkInDate,
    startAt,
    nowMs,
    stepMinutes,
    openHour,
    settings,
    isEn,
    detailedSlots,
  ]);

  // Mode counts badge for BookingModeBar (#1)
  const modeCounts = useMemo<Partial<Record<BookingMode, number>>>(() => {
    let hourlyMax = 0;
    for (const info of hourlyPackageAvailabilityByCode.values()) {
      if (info.freeCount > hourlyMax) hourlyMax = info.freeCount;
    }

    const oStart = overnightCombo.startTime || '22:00';
    const oEnd = overnightCombo.endTime || '10:00';
    let overnightDate = checkInDate;
    let ovS = parseVietnamDateTime(overnightDate, oStart);
    if (ovS.getTime() < nowMs - 5 * 60_000) {
      overnightDate = tomorrowVN;
      ovS = parseVietnamDateTime(overnightDate, oStart);
    }
    const ovE = parseVietnamDateTime(addDaysToDateStr(overnightDate, 1), oEnd);
    let overnightFree = 0;
    for (const room of rooms) {
      const buf = getEffectiveBufferMinutes(room, settings);
      if (checkRangeCollision(room, ovS, ovE, nowMs, buf, isEn) === null) {
        overnightFree += 1;
      }
    }

    const dailyWin = resolveDailyWindowRange({
      checkInDate,
      checkOutDate,
      todayVN,
      nowMs,
      stepMinutes,
      openHour,
      dailyStartTime: dailyCombo.startTime || '14:00',
      dailyEndTime: dailyCombo.endTime || '11:00',
    });
    let dailyFree = 0;
    const hasCalendarCoverage = Boolean(activeCalendarDates[dailyWin.checkInDate]);
    for (const room of rooms) {
      const buf = getEffectiveBufferMinutes(room, settings);
      const intervalOk =
        checkRangeCollision(
          room,
          dailyWin.start,
          dailyWin.end,
          nowMs,
          buf,
          isEn
        ) === null;
      const calCollision = hasCalendarCoverage
        ? checkCalendarDailyCollision(
            room.id,
            dailyWin.checkInDate,
            Math.max(1, diffCalendarDays(dailyWin.checkInDate, dailyWin.checkOutDate)),
            activeCalendarDates,
            isEn
          )
        : null;
      if (intervalOk && !calCollision) {
        dailyFree += 1;
      }
    }

    return {
      hourly: hourlyMax,
      overnight: overnightFree,
      daily: dailyFree,
    };
  }, [
    hourlyPackageAvailabilityByCode,
    overnightCombo.startTime,
    overnightCombo.endTime,
    dailyCombo.startTime,
    dailyCombo.endTime,
    checkInDate,
    checkOutDate,
    todayVN,
    tomorrowVN,
    nowMs,
    stepMinutes,
    openHour,
    rooms,
    settings,
    isEn,
    activeCalendarDates,
  ]);

  // Compute DP quote (with LOS discount + nightly breakdown), highlights, early/late add-ons, mini strip & MiniDateStrip for EVERY room
  const roomCards = useMemo<RoomCardData[]>(() => {
    const validWindow = endAt.getTime() > startAt.getTime();
    const combo4h = hourlyCombos.find(
      (c) => c.code.toUpperCase() === '4_HOURS'
    );
    const is2hPresetActive =
      bookingMode === 'hourly' && activePresetCode.toUpperCase() === '2_HOURS';

    const stripStartDate =
      checkInDate > todayVN
        ? addDaysToDateStr(checkInDate, -1)
        : checkInDate;

    return rooms.map((room) => {
      const bufferMinutes = getEffectiveBufferMinutes(room, settings);
      const highlights = extractRoomHighlights({
        area: room.area,
        bedType: isEn && room.bedTypeEn ? room.bedTypeEn : room.bedType,
        description:
          isEn && room.descriptionEn ? room.descriptionEn : room.description,
        amenities: room.amenities,
      });
      const areaSqm = parseAreaSqm(room.area, room.description);

      // Base window collision
      let collision = checkRangeCollision(
        room,
        startAt,
        endAt,
        nowMs,
        bufferMinutes,
        isEn
      );
      let unavailableBadge = collision
        ? getUnavailablePillLabel(
            room,
            startAt,
            endAt,
            nowMs,
            bufferMinutes,
            isEn
          )
        : null;

      // Cross-check multi-night calendar availability in daily mode (covers full 60+ day horizon)
      if (!collision && bookingMode === 'daily') {
        const calRes = checkCalendarDailyCollision(
          room.id,
          checkInDate,
          dailyNightsCount,
          activeCalendarDates,
          isEn
        );
        if (calRes) {
          collision = calRes.collision;
          unavailableBadge = calRes.badge;
        }
      }

      // Per-card early check-in / late check-out add-ons (#13)
      const requestedAddon = roomHourAddons[room.id] ?? {
        earlyHours: 0,
        lateHours: 0,
      };
      const baseAvailable = collision === null && validWindow;

      const rawEarly = baseAvailable
        ? Math.max(0, Math.min(2, requestedAddon.earlyHours))
        : 0;
      const rawLate = baseAvailable
        ? Math.max(0, Math.min(2, requestedAddon.lateHours))
        : 0;

      // Validate requested early/late hours against bookings + cleaning buffer + past time
      let earlyHours = rawEarly;
      let lateHours = rawLate;
      if (earlyHours > 0) {
        const testStart = new Date(startAt.getTime() - earlyHours * 3_600_000);
        if (
          !canShiftCheckInOut(
            room,
            testStart,
            endAt,
            nowMs,
            bufferMinutes,
            isEn
          )
        ) {
          earlyHours = 0;
        }
      }
      const effectiveStart = new Date(
        startAt.getTime() - earlyHours * 3_600_000
      );
      if (lateHours > 0) {
        const testEnd = new Date(endAt.getTime() + lateHours * 3_600_000);
        if (
          !canShiftCheckInOut(
            room,
            effectiveStart,
            testEnd,
            nowMs,
            bufferMinutes,
            isEn
          )
        ) {
          lateHours = 0;
        }
      }
      const effectiveEnd = new Date(endAt.getTime() + lateHours * 3_600_000);

      const canEarly1h =
        baseAvailable &&
        canShiftCheckInOut(
          room,
          new Date(startAt.getTime() - 3_600_000),
          effectiveEnd,
          nowMs,
          bufferMinutes,
          isEn
        );
      const canEarly2h =
        canEarly1h &&
        canShiftCheckInOut(
          room,
          new Date(startAt.getTime() - 2 * 3_600_000),
          effectiveEnd,
          nowMs,
          bufferMinutes,
          isEn
        );
      const canLate1h =
        baseAvailable &&
        canShiftCheckInOut(
          room,
          effectiveStart,
          new Date(endAt.getTime() + 3_600_000),
          nowMs,
          bufferMinutes,
          isEn
        );
      const canLate2h =
        canLate1h &&
        canShiftCheckInOut(
          room,
          effectiveStart,
          new Date(endAt.getTime() + 2 * 3_600_000),
          nowMs,
          bufferMinutes,
          isEn
        );

      let quote: QuoteResult | null = null;
      if (effectiveEnd.getTime() > effectiveStart.getTime()) {
        try {
          quote = calculateOptimalComboQuote({
            room,
            startAt: effectiveStart,
            endAt: effectiveEnd,
            combos: activeCombos,
            overrides: liveOverrides,
            specialDateRules,
            settings: {
              slotStepMinutes: stepMinutes,
              weekendDays,
              hourlyOvertimeRate: settings.hourlyOvertimeRate,
              extraHourPrice,
              losDiscount3NightsPct,
              losDiscount7NightsPct,
            },
          });
        } catch {
          quote = null;
        }
      }

      // Subtle 2h+1 -> 4h upsell in hourly mode
      let upsell4h: RoomCardData['upsell4h'] = null;
      if (
        is2hPresetActive &&
        combo4h &&
        collision === null &&
        quote &&
        earlyHours === 0 &&
        lateHours === 0
      ) {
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
              overrides: liveOverrides,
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

      const miniSlots =
        bookingMode !== 'daily'
          ? miniDayColumns.map((slot) => ({
              slot,
              evalResult: evaluateSlotStatus(
                room,
                slot,
                nowMs,
                bufferMinutes,
                isEn
              ),
            }))
          : [];

      // Build 7-day MiniDateStrip data for daily mode (#5)
      const miniDateDays: MiniDateStripDay[] =
        bookingMode === 'daily'
          ? Array.from({ length: 7 }, (_, idx) => {
              const dStr = addDaysToDateStr(stripStartDate, idx);
              const isPast = dStr < todayVN;
              const calDay = activeCalendarDates[dStr];
              const midday = parseVietnamDateTime(dStr, '14:00');
              const dow = getVietnamDateParts(midday).dayOfWeek;
              const isWeekend = calDay
                ? calDay.isWeekend
                : weekendDays.includes(dow);

              let isFree: boolean;
              if (isPast) {
                isFree = false;
              } else if (calDay) {
                isFree = calDay.freeRoomIds.includes(room.id);
              } else {
                const dEnd = parseVietnamDateTime(
                  addDaysToDateStr(dStr, 1),
                  dailyCombo.endTime || '11:00'
                );
                isFree =
                  checkRangeCollision(
                    room,
                    midday,
                    dEnd,
                    nowMs,
                    bufferMinutes,
                    isEn
                  ) === null;
              }

              const dayPrice = isPast
                ? null
                : resolveComboBasePrice(
                    dailyCombo,
                    room,
                    isWeekend,
                    liveOverrides
                  );

              return {
                dateStr: dStr,
                isFree,
                isWeekend,
                isPast,
                price: dayPrice,
              };
            })
          : [];

      return {
        room,
        bufferMinutes,
        highlights,
        areaSqm,
        collision,
        unavailableBadge,
        effectiveStart,
        effectiveEnd,
        earlyHours,
        lateHours,
        canEarly1h,
        canEarly2h,
        canLate1h,
        canLate2h,
        quote,
        upsell4h,
        miniSlots,
        miniDateDays,
      };
    });
  }, [
    rooms,
    startAt,
    endAt,
    nowMs,
    settings,
    isEn,
    bookingMode,
    activeCombos,
    hourlyCombos,
    dailyCombo,
    activePresetCode,
    liveOverrides,
    specialDateRules,
    stepMinutes,
    weekendDays,
    extraHourPrice,
    losDiscount3NightsPct,
    losDiscount7NightsPct,
    checkInDate,
    todayVN,
    dailyNightsCount,
    activeCalendarDates,
    roomHourAddons,
    miniDayColumns,
  ]);

  // Apply #16 Sort control on available rooms
  const availableRooms = useMemo(() => {
    const list = roomCards.filter((c) => c.collision === null);
    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') {
        const pa = a.quote?.totalPrice ?? Number.MAX_SAFE_INTEGER;
        const pb = b.quote?.totalPrice ?? Number.MAX_SAFE_INTEGER;
        if (pa !== pb) return pa - pb;
      } else if (sortBy === 'area_desc') {
        if (a.areaSqm !== b.areaSqm) return b.areaSqm - a.areaSqm;
      } else if (initialRoomId) {
        if (a.room.id === initialRoomId) return -1;
        if (b.room.id === initialRoomId) return 1;
      }
      return (a.room.sortOrder ?? 0) - (b.room.sortOrder ?? 0);
    });
  }, [roomCards, sortBy, initialRoomId]);

  const unavailableRooms = useMemo(
    () => roomCards.filter((c) => c.collision !== null),
    [roomCards]
  );

  // #6 Smart Sold-Out Recovery: nearest available range in daily mode
  const nearestAvailableRange = useMemo<NearestAvailableRange | null>(() => {
    if (bookingMode !== 'daily' || availableRooms.length > 0) return null;
    if (Object.keys(activeCalendarDates).length === 0) return null;
    return findNearestAvailableRange({
      dates: activeCalendarDates,
      desiredCheckIn: checkInDate,
      nights: dailyNightsCount,
      maxSearchDays: 30,
    });
  }, [
    bookingMode,
    availableRooms.length,
    activeCalendarDates,
    checkInDate,
    dailyNightsCount,
  ]);

  // #6 Smart Sold-Out Recovery: other branches with free rooms for the exact same window
  const otherAvailableBranches = useMemo(() => {
    if (availableRooms.length > 0 || selectedProperty === 'all') return [];
    return properties
      .filter((prop) => prop.slug !== selectedProperty)
      .map((prop) => ({
        slug: prop.slug,
        name: isEn && prop.nameEn ? prop.nameEn : prop.name,
        count: propertyFreeCounts.bySlug[prop.slug] ?? 0,
      }))
      .filter((b) => b.count > 0);
  }, [
    availableRooms.length,
    selectedProperty,
    properties,
    propertyFreeCounts.bySlug,
    isEn,
  ]);

  const isUnavailableExpanded =
    availableRooms.length === 0 ? true : (unavailableManualOpen ?? false);

  const timeOptions = useMemo(
    () => buildTimeOptions(stepMinutes),
    [stepMinutes]
  );

  const stayWindowSummary = useMemo(
    () => formatStayWindowSummary(startAt, endAt, isEn, bookingMode === 'daily'),
    [startAt, endAt, isEn, bookingMode]
  );

  const startAtInPast = startAt.getTime() < nowMs - 5 * 60_000;

  // Room Detail Drawer derived data (#12)
  const drawerCard = useMemo(
    () =>
      drawerRoomId
        ? roomCards.find((c) => c.room.id === drawerRoomId) ?? null
        : null,
    [drawerRoomId, roomCards]
  );

  const selectedDrawerRoom = useMemo<RoomDetailDrawerRoom | null>(() => {
    if (!drawerCard) return null;
    const { room, highlights } = drawerCard;
    const matchedProp = properties.find((p) => p.id === room.propertyId);
    const roomName = isEn && room.nameEn ? room.nameEn : room.name;
    const propName =
      isEn && room.property.nameEn
        ? room.property.nameEn
        : room.property.name;

    return {
      id: room.id,
      name: roomName,
      propertyName: propName,
      propertyAddress: room.property.address ?? matchedProp?.address ?? null,
      capacity: room.capacity,
      area: highlights.areaLabel ?? room.area ?? null,
      bedType: isEn && room.bedTypeEn ? room.bedTypeEn : room.bedType ?? null,
      description:
        isEn && room.descriptionEn
          ? room.descriptionEn
          : room.description ?? null,
      highlights: highlights.highlights,
      allTags: highlights.allTags,
      images: room.images.length > 0 ? room.images : ['/images/hero-1.jpg'],
      comboPrices: activeCombos.map((combo) => ({
        code: combo.code,
        name: isEn && combo.nameEn ? combo.nameEn : combo.name,
        weekdayPrice: resolveComboBasePrice(combo, room, false, liveOverrides),
        weekendPrice: resolveComboBasePrice(combo, room, true, liveOverrides),
        timeHint:
          combo.kind === 'FIXED_WINDOW' && combo.startTime && combo.endTime
            ? `${combo.startTime}–${combo.endTime}${combo.crossDay ? ' (+1)' : ''}`
            : combo.durationMinutes
              ? formatDurationHuman(combo.durationMinutes, isEn)
              : null,
      })),
    };
  }, [drawerCard, properties, isEn, activeCombos, liveOverrides]);

  const drawerRangeLabel = useMemo(() => {
    if (!drawerCard) return stayWindowSummary;
    return formatStayWindowSummary(
      drawerCard.effectiveStart,
      drawerCard.effectiveEnd,
      isEn,
      bookingMode === 'daily'
    );
  }, [drawerCard, stayWindowSummary, isEn, bookingMode]);

  // === HANDLERS ===

  const handleModeChange = useCallback(
    (nextMode: BookingMode) => {
      if (nextMode === bookingMode) return;
      setBookingMode(nextMode);
      setCustomTimeOpen(false);
      setClickPhase('idle');
      setInlineRoomHint(null);
      setExpandedPickerRoomId(null);
      setRoomHourAddons({});

      if (nextMode === 'daily') {
        const safeCo =
          checkOutDate > checkInDate
            ? checkOutDate
            : addDaysToDateStr(checkInDate, 1);
        const resolved = resolveDailyWindowRange({
          checkInDate,
          checkOutDate: safeCo,
          todayVN,
          nowMs,
          stepMinutes,
          openHour,
          dailyStartTime: dailyCombo.startTime || '14:00',
          dailyEndTime: dailyCombo.endTime || '11:00',
        });
        setCheckInDate(resolved.checkInDate);
        setCheckOutDate(resolved.checkOutDate);
        setCalendarVisibleMonth(resolved.checkInDate.slice(0, 7));
        setRange({ start: resolved.start, end: resolved.end });
        setActivePresetCode('DAILY');
        return;
      }

      if (nextMode === 'overnight') {
        const oStart = overnightCombo.startTime || '22:00';
        const oEnd = overnightCombo.endTime || '10:00';
        let targetDate = checkInDate >= todayVN ? checkInDate : todayVN;
        let s = parseVietnamDateTime(targetDate, oStart);
        if (s.getTime() < nowMs - 5 * 60_000) {
          targetDate = tomorrowVN;
          s = parseVietnamDateTime(targetDate, oStart);
        }
        const nextOut = addDaysToDateStr(targetDate, 1);
        const e = parseVietnamDateTime(nextOut, oEnd);
        setCheckInDate(targetDate);
        setCheckOutDate(nextOut);
        setRange({ start: s, end: e });
        setActivePresetCode('OVERNIGHT');
        return;
      }

      // Switching to hourly
      const preferredCombo =
        hourlyCombos.find((c) => c.code.toUpperCase() === '2_HOURS') ??
        hourlyCombos[0];
      const targetDate = checkInDate >= todayVN ? checkInDate : todayVN;
      setCheckInDate(targetDate);
      if (preferredCombo) {
        const computed = hourlyPackageAvailabilityByCode.get(
          preferredCombo.code
        );
        if (computed && computed.start.getTime() >= nowMs - 5 * 60_000) {
          setRange({ start: computed.start, end: computed.end });
          setActivePresetCode(preferredCombo.code);
          return;
        }
        const nextStart = snapNextFutureSlot(
          targetDate,
          nowMs,
          stepMinutes,
          openHour
        );
        const durMs = (preferredCombo.durationMinutes || 180) * 60_000;
        setRange({
          start: nextStart,
          end: new Date(nextStart.getTime() + durMs),
        });
        setActivePresetCode(preferredCombo.code);
      } else {
        const nextStart = snapNextFutureSlot(
          targetDate,
          nowMs,
          stepMinutes,
          openHour
        );
        setRange({
          start: nextStart,
          end: new Date(nextStart.getTime() + 3 * 60 * 60_000),
        });
        setActivePresetCode('CUSTOM');
      }
    },
    [
      bookingMode,
      checkInDate,
      checkOutDate,
      todayVN,
      tomorrowVN,
      nowMs,
      stepMinutes,
      openHour,
      dailyCombo.startTime,
      dailyCombo.endTime,
      overnightCombo.startTime,
      overnightCombo.endTime,
      hourlyCombos,
      hourlyPackageAvailabilityByCode,
    ]
  );

  const handleSelectDateRange = useCallback(
    (nextCheckIn: string, nextCheckOut: string) => {
      if (!DATE_RE.test(nextCheckIn) || !DATE_RE.test(nextCheckOut)) return;
      const safeCi = nextCheckIn >= todayVN ? nextCheckIn : todayVN;
      const safeCo =
        nextCheckOut > safeCi ? nextCheckOut : addDaysToDateStr(safeCi, 1);

      const resolved = resolveDailyWindowRange({
        checkInDate: safeCi,
        checkOutDate: safeCo,
        todayVN,
        nowMs,
        stepMinutes,
        openHour,
        dailyStartTime: dailyCombo.startTime || '14:00',
        dailyEndTime: dailyCombo.endTime || '11:00',
      });

      setBookingMode('daily');
      setCheckInDate(resolved.checkInDate);
      setCheckOutDate(resolved.checkOutDate);
      setCalendarVisibleMonth(resolved.checkInDate.slice(0, 7));
      setRange({ start: resolved.start, end: resolved.end });
      setActivePresetCode('DAILY');
      setCalendarOpen(false);
      setClickPhase('idle');
      setInlineRoomHint(null);
      setRoomHourAddons({});
    },
    [
      todayVN,
      nowMs,
      stepMinutes,
      openHour,
      dailyCombo.startTime,
      dailyCombo.endTime,
    ]
  );

  const handleSingleDateChange = useCallback(
    (newDate: string) => {
      if (!newDate || newDate < todayVN) return;
      setCheckInDate(newDate);
      setCheckOutDate(addDaysToDateStr(newDate, 1));
      setCalendarVisibleMonth(newDate.slice(0, 7));
      setCustomTimeOpen(false);
      setExpandedPickerRoomId(null);
      setUnavailableManualOpen(null);
      setClickPhase('idle');
      setInlineRoomHint(null);
      setRoomHourAddons({});

      if (bookingMode === 'overnight') {
        const oStart = overnightCombo.startTime || '22:00';
        const oEnd = overnightCombo.endTime || '10:00';
        const s = parseVietnamDateTime(newDate, oStart);
        const e = parseVietnamDateTime(addDaysToDateStr(newDate, 1), oEnd);
        setRange({ start: s, end: e });
        setActivePresetCode('OVERNIGHT');
        return;
      }

      // Hourly mode date change
      const preset = hourlyCombos.find((c) => c.code === activePresetCode);
      if (
        preset &&
        preset.kind === 'FIXED_WINDOW' &&
        preset.startTime &&
        preset.endTime
      ) {
        const s = parseVietnamDateTime(newDate, preset.startTime);
        if (s.getTime() >= nowMs - 5 * 60_000) {
          const endDate = preset.crossDay
            ? addDaysToDateStr(newDate, 1)
            : newDate;
          const e = parseVietnamDateTime(endDate, preset.endTime);
          setRange({ start: s, end: e });
          return;
        }
        const fallbackCombo =
          hourlyCombos.find((c) => c.code.toUpperCase() === '2_HOURS') ??
          hourlyCombos.find((c) => c.kind === 'FIXED_DURATION');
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
      if (
        checkInDate === todayVN &&
        newDate > todayVN &&
        activePresetCode !== 'CUSTOM' &&
        fromParts.hour >= 21
      ) {
        nextStart = snapNextFutureSlot(newDate, nowMs, stepMinutes, openHour);
      } else if (nextStart.getTime() < nowMs) {
        nextStart = snapNextFutureSlot(newDate, nowMs, stepMinutes, openHour);
      }
      setRange({
        start: nextStart,
        end: new Date(nextStart.getTime() + durationMs),
      });
    },
    [
      checkInDate,
      todayVN,
      bookingMode,
      overnightCombo.startTime,
      overnightCombo.endTime,
      hourlyCombos,
      activePresetCode,
      nowMs,
      stepMinutes,
      openHour,
      stepMs,
      endAt,
      startAt,
      fromTimeStr,
      fromParts.hour,
    ]
  );

  const handleApplyHourlyPreset = useCallback(
    (combo: ComboDefinition) => {
      setBookingMode('hourly');
      setActivePresetCode(combo.code);
      setCustomTimeOpen(false);
      setClickPhase('idle');
      setInlineRoomHint(null);
      setRoomHourAddons({});

      if (combo.kind === 'FIXED_WINDOW' && combo.startTime && combo.endTime) {
        let targetDate = checkInDate;
        let s = parseVietnamDateTime(targetDate, combo.startTime);
        if (s.getTime() < nowMs - 5 * 60_000) {
          targetDate = tomorrowVN;
          s = parseVietnamDateTime(targetDate, combo.startTime);
          setCheckInDate(targetDate);
          setCheckOutDate(addDaysToDateStr(targetDate, 1));
        }
        const endDate = combo.crossDay
          ? addDaysToDateStr(targetDate, 1)
          : targetDate;
        const e = parseVietnamDateTime(endDate, combo.endTime);
        setRange({ start: s, end: e });
        return;
      }

      const computed = hourlyPackageAvailabilityByCode.get(combo.code);
      if (computed) {
        setRange({ start: computed.start, end: computed.end });
        return;
      }

      const durationMs = (combo.durationMinutes || 180) * 60_000;
      let candidateStart = startAt;
      const candidateParts = getVietnamDateParts(candidateStart);
      if (
        candidateParts.dateStr !== checkInDate ||
        candidateStart.getTime() < nowMs
      ) {
        candidateStart = snapNextFutureSlot(
          checkInDate,
          nowMs,
          stepMinutes,
          openHour
        );
      }
      setRange({
        start: candidateStart,
        end: new Date(candidateStart.getTime() + durationMs),
      });
    },
    [
      checkInDate,
      tomorrowVN,
      nowMs,
      hourlyPackageAvailabilityByCode,
      startAt,
      stepMinutes,
      openHour,
    ]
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
      if (newDate >= todayVN && newDate !== checkInDate) {
        setCheckInDate(newDate);
      }
      setActivePresetCode('CUSTOM');
      setClickPhase('idle');
      setInlineRoomHint(null);
      setRoomHourAddons({});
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
      setRoomHourAddons({});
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
    setBookingMode('hourly');
    setActivePresetCode('CUSTOM');
    setRoomHourAddons({});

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
      setRoomHourAddons({});
      return;
    }

    if (evalResult.status !== 'FREE') return;
    setPickingRoomId(room.id);
    setRange({ start: slot.start, end: slot.end });
    setClickPhase('picked_start');
    setActivePresetCode('CUSTOM');
    setRoomHourAddons({});
  };

  const handleMiniDateStripSelect = useCallback(
    (dateStr: string) => {
      if (!DATE_RE.test(dateStr) || dateStr < todayVN) return;
      const nextOut = addDaysToDateStr(dateStr, dailyNightsCount);
      handleSelectDateRange(dateStr, nextOut);
    },
    [todayVN, dailyNightsCount, handleSelectDateRange]
  );

  const handleToggleEarlyAddon = useCallback(
    (roomId: string, nextHours: number) => {
      setRoomHourAddons((prev) => {
        const cur = prev[roomId] ?? { earlyHours: 0, lateHours: 0 };
        return {
          ...prev,
          [roomId]: { ...cur, earlyHours: nextHours },
        };
      });
    },
    []
  );

  const handleToggleLateAddon = useCallback(
    (roomId: string, nextHours: number) => {
      setRoomHourAddons((prev) => {
        const cur = prev[roomId] ?? { earlyHours: 0, lateHours: 0 };
        return {
          ...prev,
          [roomId]: { ...cur, lateHours: nextHours },
        };
      });
    },
    []
  );

  const handleCalendarMonthChange = useCallback((startMonth: string) => {
    setCalendarVisibleMonth(startMonth);
  }, []);

  const buildCheckoutHref = useCallback(
    (
      room: TimelineRoom,
      effStart: Date = startAt,
      effEnd: Date = endAt,
      quote?: QuoteResult | null
    ) => {
      const sp = new URLSearchParams({
        roomId: room.id,
        propertyId: room.propertyId,
        location:
          selectedProperty !== 'all' ? selectedProperty : room.property.slug,
        startAt: effStart.toISOString(),
        endAt: effEnd.toISOString(),
        guests: String(guests),
        adults: String(guests),
        children: '0',
      });
      const comboCode =
        quote?.primaryComboCode ||
        (bookingMode === 'daily'
          ? 'DAILY'
          : bookingMode === 'overnight'
            ? 'OVERNIGHT'
            : activePresetCode !== 'CUSTOM'
              ? activePresetCode
              : '');
      if (comboCode) {
        sp.set('comboCode', comboCode);
      }
      return `/checkout?${sp.toString()}`;
    },
    [selectedProperty, startAt, endAt, guests, bookingMode, activePresetCode]
  );

  const handleDrawerBookNow = useCallback(
    (roomId: string) => {
      const card = roomCards.find((c) => c.room.id === roomId);
      setDrawerRoomId(null);
      if (!card) return;
      router.push(
        buildCheckoutHref(
          card.room,
          card.effectiveStart,
          card.effectiveEnd,
          card.quote
        )
      );
    },
    [roomCards, router, buildCheckoutHref]
  );

  const buildRoomZaloHref = useCallback(
    (room?: TimelineRoom, effStart: Date = startAt, effEnd: Date = endAt) => {
      const phone = settings.zaloPhone || settings.hotline;
      if (!room) {
        return buildZaloUrl(
          phone,
          isEn
            ? `Hi 23 Residence, I'd like to ask about available rooms on ${checkInDate} for ${guests} guest(s).`
            : `Xin chào 23 Residence, mình muốn hỏi phòng trống ngày ${checkInDate} cho ${guests} khách.`
        );
      }
      const rName = isEn && room.nameEn ? room.nameEn : room.name;
      const pName =
        isEn && room.property.nameEn ? room.property.nameEn : room.property.name;
      const msg = isEn
        ? `Hi 23 Residence, I'd like to ask about ${rName} (${pName}) from ${formatVietnamDateTime(effStart, 'en')} to ${formatVietnamDateTime(effEnd, 'en')} (${guests} guests).`
        : `Xin chào 23 Residence, mình muốn hỏi phòng ${rName} (${pName}) khung giờ ${formatVietnamDateTime(effStart, 'vi')} → ${formatVietnamDateTime(effEnd, 'vi')} (${guests} khách).`;
      return buildZaloUrl(phone, msg);
    },
    [
      settings.zaloPhone,
      settings.hotline,
      checkInDate,
      guests,
      startAt,
      endAt,
      isEn,
    ]
  );

  const compactStickySummary = useMemo(() => {
    const activeProp =
      selectedProperty === 'all'
        ? null
        : properties.find((p) => p.slug === selectedProperty);
    const branchLabel = activeProp
      ? isEn && activeProp.nameEn
        ? activeProp.nameEn
        : activeProp.name
      : isEn
        ? 'All'
        : 'Tất cả';

    const rangePart =
      bookingMode === 'daily'
        ? `${formatShortDate(checkInDate)}–${formatShortDate(checkOutDate)} (${dailyNightsCount}${isEn ? 'n' : 'đ'})`
        : bookingMode === 'overnight'
          ? `${isEn ? 'Overnight' : 'Qua đêm'} ${formatShortDate(checkInDate)}`
          : `${formatShortDate(checkInDate)} · ${fromTimeStr}–${toTimeStr}`;

    const guestPart = isEn
      ? `${guests} ${guests > 1 ? 'guests' : 'guest'}`
      : `${guests} khách`;

    return `${branchLabel} · ${rangePart} · ${guestPart}`;
  }, [
    selectedProperty,
    properties,
    isEn,
    bookingMode,
    checkInDate,
    checkOutDate,
    dailyNightsCount,
    fromTimeStr,
    toTimeStr,
    guests,
  ]);

  // Daily mode quick chips metadata
  const weekendQuickRange = useMemo(
    () => getUpcomingWeekendRange(todayVN, nowMs),
    [todayVN, nowMs]
  );

  const dailyQuickChips = useMemo(() => {
    const isWeekendActive =
      checkInDate === weekendQuickRange.checkIn &&
      checkOutDate === weekendQuickRange.checkOut;

    return [
      {
        id: '1n',
        label: isEn ? '1 night' : '1 đêm',
        badge: null as string | null,
        active: !isWeekendActive && dailyNightsCount === 1,
        onClick: () =>
          handleSelectDateRange(checkInDate, addDaysToDateStr(checkInDate, 1)),
      },
      {
        id: '2n',
        label: isEn ? '2 nights' : '2 đêm',
        badge: null as string | null,
        active: !isWeekendActive && dailyNightsCount === 2,
        onClick: () =>
          handleSelectDateRange(checkInDate, addDaysToDateStr(checkInDate, 2)),
      },
      {
        id: 'weekend',
        label: isEn ? 'This weekend' : 'Cuối tuần này',
        badge: null as string | null,
        active: isWeekendActive,
        onClick: () =>
          handleSelectDateRange(
            weekendQuickRange.checkIn,
            weekendQuickRange.checkOut
          ),
      },
      {
        id: '3n',
        label: isEn ? '3 nights' : '3 đêm',
        badge:
          losDiscount3NightsPct > 0 ? `-${losDiscount3NightsPct}%` : null,
        active: dailyNightsCount === 3,
        onClick: () =>
          handleSelectDateRange(checkInDate, addDaysToDateStr(checkInDate, 3)),
      },
      {
        id: '7n',
        label: isEn ? '1 week' : '1 tuần',
        badge:
          losDiscount7NightsPct > 0 ? `-${losDiscount7NightsPct}%` : null,
        active: dailyNightsCount === 7,
        onClick: () =>
          handleSelectDateRange(checkInDate, addDaysToDateStr(checkInDate, 7)),
      },
    ];
  }, [
    isEn,
    checkInDate,
    checkOutDate,
    dailyNightsCount,
    weekendQuickRange.checkIn,
    weekendQuickRange.checkOut,
    losDiscount3NightsPct,
    losDiscount7NightsPct,
    handleSelectDateRange,
  ]);

  // Render streamlined hourly strip (for hourly & overnight modes ONLY)
  const renderHourlyMiniStrip = (card: RoomCardData, isUnavailable: boolean) => {
    const { room, miniSlots, effectiveStart, effectiveEnd } = card;
    const isExpanded = expandedPickerRoomId === room.id;
    const crossesIntoNextDay = !isUnavailable && toDateStr > checkInDate;
    const freeSummary = formatFreeRangesSummary(miniSlots, checkInDate, isEn);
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
            className="min-h-[36px] px-2 -mr-2 rounded-lg inline-flex items-center gap-1 font-semibold text-[#8a6d29] hover:text-[#171310] hover:bg-[#cba858]/10 transition-colors cursor-pointer shrink-0 touch-manipulation"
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
            selectedDate={checkInDate}
            todayVN={todayVN}
            tomorrowVN={tomorrowVN}
            nowMs={nowMs}
            timeOptions={timeOptions}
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
            onSlotClick={handleDetailedSlotClick}
          />
        ) : (
          <>
            <div className="flex gap-[3px] h-7 sm:h-5 w-full">
              {miniSlots.map(({ slot, evalResult }) => {
                const overlapsRange =
                  slot.startMs < effectiveEnd.getTime() &&
                  slot.endMs > effectiveStart.getTime();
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

            <div className="flex items-center justify-between text-[10px] text-[#9a8b79] font-medium px-0.5 select-none">
              {axisLabels.map((lbl, idx) => {
                const isLast = idx === axisLabels.length - 1;
                if (isLast && crossesIntoNextDay) {
                  return (
                    <span
                      key="cross-day"
                      className="text-[#8a6d29] font-semibold"
                    >
                      {formatCrossDayEndLabel(endAt, checkInDate, isEn)}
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
    <div className="space-y-5 font-sans pb-[calc(6rem+env(safe-area-inset-bottom))] sm:pb-8 overflow-x-clip">
      {/* Slim mobile-only floating summary bar once the 3-row filter card scrolls out of view */}
      {showCompactStickyBar && !calendarOpen && drawerRoomId === null && (
        <div className="fixed top-[max(0.5rem,env(safe-area-inset-top))] inset-x-3 z-30 lg:hidden animate-in fade-in slide-in-from-top-2 duration-150">
          <button
            type="button"
            onClick={() =>
              filterCardRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              })
            }
            aria-label={
              isEn
                ? 'Scroll back to search filters'
                : 'Quay lại bộ lọc tìm phòng'
            }
            className="w-full min-h-[44px] flex items-center justify-between gap-2 rounded-full bg-[#171310]/95 backdrop-blur-md border border-[#cba858]/50 px-3.5 py-2 text-[#FDFBF7] shadow-lg active:scale-[0.99] transition-transform cursor-pointer touch-manipulation"
          >
            <span className="min-w-0 flex-1 flex items-center gap-2 text-xs font-medium truncate">
              <span
                className="shrink-0 w-2 h-2 rounded-full bg-[#cba858]"
                aria-hidden="true"
              />
              <span className="truncate">{compactStickySummary}</span>
            </span>
            <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#cba858] px-2.5 py-1 text-[11px] font-bold text-[#171310] whitespace-nowrap">
              <span>{isEn ? 'Filters' : 'Đổi lọc'}</span>
              <ChevronUp size={13} aria-hidden="true" />
            </span>
          </button>
        </div>
      )}

      {/* === 3-ROW MODE-ADAPTIVE CONTROL BAR (non-sticky on phones/portrait tablets; sticky on desktop) === */}
      <div
        ref={filterCardRef}
        className="relative lg:sticky lg:top-4 z-30 scroll-mt-4 bg-white/95 backdrop-blur-md border border-[#cba858]/30 rounded-2xl shadow-sm p-3 sm:p-4 space-y-2.5 sm:space-y-3"
      >
        {/* ROW 1: Full-width Segmented Mode Switch (zero collision at any width) */}
        <div className="w-full min-w-0">
          <BookingModeBar
            mode={bookingMode}
            onChange={handleModeChange}
            counts={modeCounts}
            locale={isEn ? 'en' : 'vi'}
            className="w-full"
          />
        </div>

        {/* ROW 2: Branch Pills + Date Stepper / DateRange Trigger + Guests + Sort */}
        <div className="pt-2.5 border-t border-[#cba858]/15 flex flex-wrap items-center justify-between gap-2.5 min-w-0">
          {/* Branch Pills — 1-line swipeable strip on mobile */}
          <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto sm:flex-wrap sm:overflow-visible snap-x snap-proximity overscroll-x-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden pb-0.5 sm:pb-0 w-full sm:w-auto min-w-0 max-w-full">
            <button
              type="button"
              onClick={() => setSelectedProperty('all')}
              className={`shrink-0 snap-start whitespace-nowrap min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full border active:scale-[0.98] transition-all cursor-pointer touch-manipulation ${
                selectedProperty === 'all'
                  ? 'bg-[#171310] text-[#e6c88a] border-[#171310] shadow-2xs'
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
                  className={`shrink-0 snap-start whitespace-nowrap min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full border active:scale-[0.98] transition-all cursor-pointer touch-manipulation ${
                    active
                      ? 'bg-[#171310] text-[#e6c88a] border-[#171310] shadow-2xs'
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

          {/* Date Control + Guests + Sort */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 min-w-0 max-w-full w-full sm:w-auto">
            {bookingMode === 'daily' ? (
              <button
                type="button"
                onClick={() => setCalendarOpen(true)}
                className="w-full sm:w-auto max-w-full min-h-[44px] md:min-h-[38px] inline-flex items-center justify-between sm:justify-start gap-2 px-3 py-1.5 rounded-xl bg-[#FDFBF7] border border-[#cba858]/55 hover:border-[#cba858] hover:bg-[#faf4e8] text-[#171310] active:scale-[0.99] transition-all cursor-pointer shrink-0 shadow-2xs touch-manipulation"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <CalendarRange
                    size={15}
                    className="text-[#cba858] shrink-0"
                  />
                  <span className="text-xs sm:text-sm font-semibold truncate">
                    {formatWeekdayShortDate(checkInDate, isEn)} →{' '}
                    {formatWeekdayShortDate(checkOutDate, isEn)}
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#171310] text-[#e6c88a] text-[11px] font-semibold whitespace-nowrap shrink-0">
                  {isEn
                    ? `${dailyNightsCount} ${dailyNightsCount > 1 ? 'nights' : 'night'}`
                    : `${dailyNightsCount} đêm`}
                </span>
              </button>
            ) : (
              <div className="w-full sm:w-auto inline-flex items-center justify-between sm:justify-start bg-[#FDFBF7] border border-[#cba858]/45 rounded-xl overflow-hidden shrink-0 max-w-full">
                <button
                  type="button"
                  disabled={checkInDate <= todayVN}
                  onClick={() =>
                    handleSingleDateChange(addDaysToDateStr(checkInDate, -1))
                  }
                  aria-label={
                    bookingMode === 'overnight'
                      ? isEn
                        ? 'Previous night'
                        : 'Đêm trước'
                      : isEn
                        ? 'Previous day'
                        : 'Ngày trước'
                  }
                  className="min-h-[44px] min-w-[44px] md:min-h-[38px] md:min-w-[34px] inline-flex items-center justify-center text-[#4a3e31] hover:bg-[#cba858]/15 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors shrink-0 touch-manipulation"
                >
                  <ChevronLeft size={16} />
                </button>
                <div
                  onClick={() => {
                    try {
                      dateInputRef.current?.showPicker?.();
                    } catch {
                      dateInputRef.current?.focus();
                    }
                  }}
                  className="relative flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[44px] md:min-h-[38px] cursor-pointer hover:bg-[#cba858]/10 transition-colors min-w-0"
                >
                  <Calendar size={14} className="text-[#cba858] shrink-0" />
                  <span className="text-sm font-semibold text-[#171310] whitespace-nowrap select-none truncate">
                    {formatUnifiedDateLabel(
                      checkInDate,
                      todayVN,
                      tomorrowVN,
                      isEn
                    )}
                  </span>
                  <input
                    ref={dateInputRef}
                    type="date"
                    value={checkInDate}
                    min={todayVN}
                    aria-label={
                      bookingMode === 'overnight'
                        ? isEn
                          ? 'Select night'
                          : 'Chọn đêm'
                        : isEn
                          ? 'Select date'
                          : 'Chọn ngày'
                    }
                    onChange={(e) => handleSingleDateChange(e.target.value)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base md:text-sm min-h-[44px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleSingleDateChange(addDaysToDateStr(checkInDate, 1))
                  }
                  aria-label={
                    bookingMode === 'overnight'
                      ? isEn
                        ? 'Next night'
                        : 'Đêm sau'
                      : isEn
                        ? 'Next day'
                        : 'Ngày sau'
                  }
                  className="min-h-[44px] min-w-[44px] md:min-h-[38px] md:min-w-[34px] inline-flex items-center justify-center text-[#4a3e31] hover:bg-[#cba858]/15 cursor-pointer transition-colors shrink-0 touch-manipulation"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto min-w-0">
              <div className="min-w-0 inline-flex items-center gap-1.5 bg-[#FDFBF7] border border-[#cba858]/35 rounded-xl px-2.5 min-h-[44px] md:min-h-[38px] sm:shrink-0">
                <Users size={13} className="text-[#cba858] shrink-0" />
                <select
                  aria-label={isEn ? 'Guests' : 'Số khách'}
                  value={guests}
                  onChange={(e) =>
                    setGuests(Math.max(1, Number(e.target.value)))
                  }
                  className="w-full min-w-0 truncate text-base md:text-sm min-h-[44px] md:min-h-[36px] font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer pr-1"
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

              <div className="min-w-0 inline-flex items-center gap-1.5 bg-[#FDFBF7] border border-[#cba858]/35 rounded-xl px-2.5 min-h-[44px] md:min-h-[38px] sm:shrink-0">
                <ArrowUpDown size={13} className="text-[#cba858] shrink-0" />
                <select
                  aria-label={isEn ? 'Sort rooms' : 'Sắp xếp phòng'}
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="w-full min-w-0 truncate text-base md:text-sm min-h-[44px] md:min-h-[36px] font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer pr-1"
                >
                  <option value="recommended">
                    {isEn ? 'Recommended' : 'Gợi ý'}
                  </option>
                  <option value="price_asc">
                    {isEn ? 'Lowest price' : 'Giá thấp nhất'}
                  </option>
                  <option value="area_desc">
                    {isEn ? 'Largest room' : 'Phòng rộng nhất'}
                  </option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 3: Mode-Specific Controls */}
        <div className="pt-2.5 border-t border-[#cba858]/15 min-w-0">
          {bookingMode === 'hourly' && (
            <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto sm:flex-wrap sm:overflow-visible snap-x snap-proximity overscroll-x-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden pb-0.5 sm:pb-0">
              {visibleHourlyCombos.length > 0 ? (
                visibleHourlyCombos.map((combo) => {
                  const active =
                    activePresetCode === combo.code && !customTimeOpen;
                  const chipLabel = getShortComboChipLabel(combo, isEn);
                  const pkgInfo = hourlyPackageAvailabilityByCode.get(
                    combo.code
                  );
                  const freeCount = pkgInfo?.freeCount ?? 0;
                  const isUnavailableCombo = freeCount === 0;

                  return (
                    <button
                      key={combo.id}
                      type="button"
                      onClick={() => handleApplyHourlyPreset(combo)}
                      className={`shrink-0 snap-start whitespace-nowrap min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer touch-manipulation ${
                        active
                          ? 'bg-[#cba858] text-[#171310] border-[#cba858] shadow-2xs'
                          : isUnavailableCombo
                            ? 'bg-stone-50/80 text-[#8a7c6c] border-[#cba858]/20 opacity-70 hover:opacity-100 hover:border-[#cba858]/50'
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
                <>
                  <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 text-xs font-medium text-[#7a6a58] pr-1">
                    <Info size={13} className="text-[#cba858] shrink-0" />
                    <span>
                      {isEn
                        ? 'No hourly packages left today'
                        : 'Hết gói theo giờ hôm nay'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSingleDateChange(tomorrowVN)}
                    className="shrink-0 snap-start whitespace-nowrap min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FDFBF7] border border-[#cba858]/55 text-xs font-semibold text-[#7c5c19] hover:bg-[#cba858]/15 active:scale-[0.98] cursor-pointer transition-all touch-manipulation"
                  >
                    {isEn ? 'View tomorrow →' : 'Xem ngày mai →'}
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setCustomTimeOpen((prev) => !prev)}
                className={`shrink-0 snap-start whitespace-nowrap min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer touch-manipulation ${
                  customTimeOpen || activePresetCode === 'CUSTOM'
                    ? 'bg-[#171310] text-[#e6c88a] border-[#171310]'
                    : 'bg-[#FDFBF7] text-[#3c3227] border-[#cba858]/40 hover:border-[#cba858]'
                }`}
              >
                <Clock size={12} className="shrink-0" />
                <span>
                  {activePresetCode === 'CUSTOM'
                    ? `${fromTimeStr}–${toTimeStr}`
                    : isEn
                      ? 'Custom hours'
                      : 'Đổi giờ'}
                </span>
                {customTimeOpen ? (
                  <ChevronUp size={12} />
                ) : (
                  <ChevronDown size={12} />
                )}
              </button>
            </div>
          )}

          {bookingMode === 'overnight' && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full bg-[#FDFBF7] border border-[#cba858]/35 font-semibold text-[#5a4a37] shrink-0">
                <Moon size={13} className="text-[#cba858] shrink-0" />
                <span>
                  {overnightCombo.startTime || '22:00'} →{' '}
                  {overnightCombo.endTime || '10:00'}{' '}
                  {isEn ? 'next day' : 'hôm sau'}
                </span>
              </span>
              <span className="text-[11px] font-medium text-[#7a6a58]">
                {isEn
                  ? 'Flat overnight rate · Check-out next morning'
                  : 'Giá trọn gói qua đêm · Trả phòng sáng hôm sau'}
              </span>
            </div>
          )}

          {bookingMode === 'daily' && (
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto sm:flex-wrap sm:overflow-visible snap-x snap-proximity overscroll-x-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden pb-0.5 sm:pb-0 w-full md:w-auto min-w-0 max-w-full">
                {dailyQuickChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.onClick}
                    className={`shrink-0 snap-start whitespace-nowrap min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer touch-manipulation ${
                      chip.active
                        ? 'bg-[#cba858] text-[#171310] border-[#cba858] shadow-2xs'
                        : 'bg-white text-[#4a3e31] border-[#cba858]/30 hover:border-[#cba858] hover:bg-[#FDFBF7]'
                    }`}
                  >
                    <span>{chip.label}</span>
                    {chip.badge && (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                          chip.active
                            ? 'bg-[#171310]/15 text-[#171310]'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {chip.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-medium text-[#7a6a58] shrink-0">
                <Clock size={12} className="text-[#cba858] shrink-0" />
                <span>
                  {isEn
                    ? `Check-in ${dailyCombo.startTime || '14:00'} · Check-out ${dailyCombo.endTime || '11:00'}`
                    : `Nhận ${dailyCombo.startTime || '14:00'} · Trả ${dailyCombo.endTime || '11:00'}`}
                </span>
              </span>
            </div>
          )}
        </div>

        {/* Collapsible Custom Time Picker (Hourly Mode ONLY) */}
        {bookingMode === 'hourly' && customTimeOpen && (
          <div className="pt-3 border-t border-[#cba858]/20 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5 bg-[#FDFBF7] border border-[#cba858]/35 rounded-xl px-3 py-2 min-w-0">
              <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#8a6d29] mb-1">
                {isEn ? 'Check-in' : 'Từ ngày / giờ'}
              </label>
              <div className="flex items-center gap-2 min-w-0">
                <div
                  onClick={() => {
                    try {
                      fromDateInputRef.current?.showPicker?.();
                    } catch {
                      fromDateInputRef.current?.focus();
                    }
                  }}
                  className="relative flex-1 min-w-0 inline-flex items-center gap-1.5 min-h-[44px] md:min-h-[36px] cursor-pointer"
                >
                  <Calendar size={13} className="text-[#cba858] shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-[#171310] whitespace-nowrap select-none truncate">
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
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base md:text-sm min-h-[44px]"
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
                  className="w-24 sm:w-20 shrink-0 text-base md:text-sm min-h-[44px] md:min-h-[36px] font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer"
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

            <div className="sm:col-span-5 bg-[#FDFBF7] border border-[#cba858]/35 rounded-xl px-3 py-2 min-w-0">
              <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#8a6d29] mb-1">
                {isEn ? 'Check-out' : 'Đến ngày / giờ'}
              </label>
              <div className="flex items-center gap-2 min-w-0">
                <div
                  onClick={() => {
                    try {
                      toDateInputRef.current?.showPicker?.();
                    } catch {
                      toDateInputRef.current?.focus();
                    }
                  }}
                  className="relative flex-1 min-w-0 inline-flex items-center gap-1.5 min-h-[44px] md:min-h-[36px] cursor-pointer"
                >
                  <Calendar size={13} className="text-[#cba858] shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-[#171310] whitespace-nowrap select-none truncate">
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
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base md:text-sm min-h-[44px]"
                  />
                </div>
                <select
                  value={
                    timeOptions.includes(toTimeStr) ? toTimeStr : timeOptions[0]
                  }
                  onChange={(e) =>
                    handleCustomToChange(toDateStr, e.target.value)
                  }
                  className="w-24 sm:w-20 shrink-0 text-base md:text-sm min-h-[44px] md:min-h-[36px] font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer"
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
                className="w-full sm:w-auto min-h-[44px] md:min-h-[38px] px-3 py-2 bg-[#171310] text-[#e6c88a] hover:bg-[#cba858] hover:text-[#171310] rounded-xl text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
              >
                {isEn ? 'OK' : 'Xong'}
              </button>
            </div>
          </div>
        )}

        {/* Contextual Warnings */}
        {startAtInPast && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-amber-50 border border-amber-300/70 text-amber-900 px-3 py-2.5 rounded-xl text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <AlertTriangle size={14} className="text-amber-600 shrink-0" />
              {isEn
                ? 'This start time has already passed today.'
                : 'Giờ nhận phòng bạn chọn hôm nay đã qua.'}
            </span>
            <button
              type="button"
              onClick={() =>
                bookingMode === 'daily'
                  ? handleSelectDateRange(
                      tomorrowVN,
                      addDaysToDateStr(tomorrowVN, dailyNightsCount)
                    )
                  : handleSingleDateChange(tomorrowVN)
              }
              className="w-full sm:w-auto min-h-[40px] sm:min-h-[34px] px-3.5 py-2 bg-[#171310] text-[#e6c88a] rounded-lg font-semibold text-xs hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
            >
              {isEn ? 'Switch to Tomorrow' : 'Chọn ngày mai'}
            </button>
          </div>
        )}

        {fetchWarning && (
          <div className="flex items-center gap-2 bg-amber-50/80 border border-amber-200 text-amber-900 px-3 py-2 rounded-xl text-xs">
            <Info size={14} className="shrink-0" />
            <span>{fetchWarning}</span>
          </div>
        )}
      </div>

      {/* === SUBTLE STATUS & ACTIVE RANGE SUMMARY ROW === */}
      {rooms.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#6b5e50]">
          <div className="flex flex-wrap items-center gap-2">
            {isLoadingRooms || (bookingMode === 'daily' && isCalendarLoading) ? (
              <span className="inline-flex items-center gap-1.5 text-[#8a6d29] font-semibold">
                <Loader2 size={14} className="animate-spin" />
                {isEn ? 'Updating rooms...' : 'Đang cập nhật phòng trống...'}
              </span>
            ) : availableRooms.length === 1 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-[#cba858]/55 text-[#7c5c19] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#b88d2f]" />
                {isEn ? 'Only 1 room left' : 'Chỉ còn 1 phòng cuối'}
              </span>
            ) : (
              <span>
                <strong className="text-[#171310]">
                  {availableRooms.length}
                </strong>{' '}
                {isEn ? 'rooms available' : 'phòng đang trống'}
              </span>
            )}

            <span className="text-[#9a8b79] hidden sm:inline">•</span>
            <span className="text-[#5a4a37] font-medium hidden sm:inline">
              {stayWindowSummary}
            </span>
          </div>

          {bookingMode !== 'daily' && (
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
          )}
        </div>
      )}

      {/* === ROOMS SECTION === */}
      {rooms.length === 0 ? (
        <div className="bg-white border border-[#cba858]/30 rounded-2xl p-10 text-center space-y-3">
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
          <div className="flex flex-col sm:flex-row sm:flex-wrap justify-center gap-2.5 pt-2">
            {selectedProperty !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedProperty('all')}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-[#171310] text-[#e6c88a] text-xs font-semibold rounded-xl hover:bg-[#cba858] hover:text-[#171310] active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
              >
                {isEn ? 'Show all branches' : 'Xem tất cả cơ sở'}
              </button>
            )}
            <a
              href={buildRoomZaloHref()}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0068FF] text-white text-xs font-semibold rounded-xl hover:opacity-90 active:scale-[0.98] transition-all touch-manipulation"
            >
              <MessageCircle size={14} />
              <span>{isEn ? 'Ask via Zalo' : 'Nhắn Zalo'}</span>
            </a>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. AVAILABLE ROOMS */}
          {availableRooms.length > 0 ? (
            <div
              className={
                availableRooms.length === 1
                  ? 'grid grid-cols-1 gap-5'
                  : 'grid grid-cols-1 lg:grid-cols-2 gap-5'
              }
            >
              {availableRooms.map((card, cardIdx) => {
                const {
                  room,
                  highlights,
                  quote,
                  upsell4h,
                  effectiveStart,
                  effectiveEnd,
                  earlyHours,
                  lateHours,
                  canEarly1h,
                  canEarly2h,
                  canLate1h,
                  canLate2h,
                  miniDateDays,
                } = card;
                const isSingleCard = availableRooms.length === 1;
                const roomName =
                  isEn && room.nameEn ? room.nameEn : room.name;
                const propName =
                  isEn && room.property.nameEn
                    ? room.property.nameEn
                    : room.property.name;
                const rateBadge = getApplicableRateBadge(quote, isEn);
                const isHighlighted = initialRoomId === room.id;

                // #14 LOS Discount
                const hasLosDiscount =
                  Boolean(quote?.losDiscount) &&
                  (quote?.losDiscount?.amount ?? 0) > 0;
                const subtotalBeforeDiscount =
                  quote?.subtotalBeforeDiscount ?? quote?.totalPrice ?? 0;

                // #9 Nightly breakdown summary for multi-night daily stays
                const nightCount = quote?.nightCount ?? 0;
                const nightlySummary =
                  bookingMode === 'daily' &&
                  nightCount >= 2 &&
                  quote?.nightlyBreakdown &&
                  quote.nightlyBreakdown.length > 0
                    ? summarizeNightlyBreakdown(quote.nightlyBreakdown)
                    : null;

                // Hourly savings pill
                const savings = quote?.savingsVsHourly ?? 0;
                const showHourlySavings =
                  bookingMode === 'hourly' &&
                  quote !== null &&
                  quote.durationMinutes <= 8 * 60 &&
                  savings > 0 &&
                  savings < quote.totalPrice * 1.2;

                const topTip =
                  bookingMode === 'hourly' ? quote?.smartTips?.[0] ?? null : null;

                // #15 Real scarcity badge on top-right when only 1 room left
                const topRightBadge =
                  availableRooms.length === 1 ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/95 text-[#171310] text-[11px] font-bold shadow-xs">
                      {isEn ? 'Only 1 room left' : 'Chỉ còn 1 phòng cuối'}
                    </span>
                  ) : rateBadge ? (
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-xs ${
                        rateBadge.isHoliday
                          ? 'bg-amber-500/90 text-[#171310]'
                          : 'bg-[#cba858]/90 text-[#171310]'
                      }`}
                    >
                      {rateBadge.label}
                    </span>
                  ) : undefined;

                const showAddonsRow =
                  extraHourPrice > 0 &&
                  (canEarly1h || canLate1h || earlyHours > 0 || lateHours > 0);

                return (
                  <article
                    key={room.id}
                    className={`bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all flex border ${
                      isSingleCard ? 'flex-col lg:flex-row' : 'flex-col'
                    } ${
                      isHighlighted
                        ? 'border-[#cba858] ring-1 ring-[#cba858]/40'
                        : 'border-[#cba858]/25 hover:border-[#cba858]/55'
                    }`}
                  >
                    {/* #7 Inline Photo Carousel */}
                    <div
                      className={
                        isSingleCard
                          ? 'w-full lg:w-[43%] shrink-0'
                          : 'w-full shrink-0'
                      }
                    >
                      <RoomPhotoCarousel
                        images={
                          room.images.length > 0
                            ? room.images
                            : ['/images/hero-1.jpg']
                        }
                        alt={roomName}
                        aspectClassName={
                          isSingleCard
                            ? 'aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[290px]'
                            : 'aspect-[16/10]'
                        }
                        topLeftBadge={
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#171310]/80 backdrop-blur-xs text-[#e6c88a] text-[11px] font-semibold tracking-wide">
                            {propName}
                          </span>
                        }
                        bottomLeftBadge={
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 text-[#171310] text-[11px] font-semibold">
                            <Users size={11} className="text-[#8a6d29]" />
                            {room.capacity} {isEn ? 'guests' : 'khách'}
                          </span>
                        }
                        topRightBadge={topRightBadge}
                        onImageClick={() => setDrawerRoomId(room.id)}
                        priority={cardIdx < 2}
                        className="h-full"
                      />
                    </div>

                    {/* Minimalist Card Body (#11 duplicate NHẬN/TRẢ box removed!) */}
                    <div
                      className={`p-3.5 sm:p-5 flex-1 flex flex-col gap-3 min-w-0 ${
                        isSingleCard ? 'lg:w-[57%] lg:p-6' : ''
                      }`}
                    >
                      {/* Room Name + #9/#14 Transparent Price (graceful mobile stacking so 360px never crushes room name) + #8 Highlights */}
                      <div className="space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1.5 sm:gap-3">
                          <h2 className="font-heading text-lg sm:text-xl font-bold text-[#171310] leading-snug line-clamp-2 sm:min-w-0 sm:flex-1">
                            {roomName}
                          </h2>

                          {/* #9 + #14 Transparent Total Price Block */}
                          <div className="flex flex-wrap sm:flex-col items-baseline sm:items-end justify-between sm:justify-start gap-x-2 gap-y-1 sm:text-right shrink-0">
                            <div className="flex items-baseline gap-1.5 sm:flex-col sm:items-end sm:gap-0.5">
                              {hasLosDiscount && (
                                <div className="text-xs text-[#9a8b79] line-through leading-none tabular-nums">
                                  {formatMoney(subtotalBeforeDiscount, isEn)}
                                </div>
                              )}
                              <div className="font-heading text-xl sm:text-2xl font-bold text-[#171310] leading-none tabular-nums">
                                {quote
                                  ? formatMoney(quote.totalPrice, isEn)
                                  : '--'}
                              </div>
                            </div>

                            {hasLosDiscount && quote?.losDiscount?.label ? (
                              <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] font-semibold">
                                {quote.losDiscount.label} · -
                                {formatMoney(quote.losDiscount.amount, isEn)}
                              </span>
                            ) : showHourlySavings ? (
                              <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] font-semibold">
                                {isEn
                                  ? `Save ${formatMoney(savings, true)}`
                                  : `Tiết kiệm ${formatMoney(savings, false)}`}
                              </span>
                            ) : bookingMode === 'daily' && nightCount <= 1 ? (
                              <span className="inline-block px-2 py-0.5 rounded-full bg-[#f5efe2] text-[#7a6a58] border border-[#cba858]/30 text-[11px] font-medium">
                                {rateBadge
                                  ? rateBadge.label
                                  : isEn
                                    ? 'Flat package rate'
                                    : 'Giá trọn gói'}
                              </span>
                            ) : bookingMode === 'overnight' ? (
                              <span className="inline-block px-2 py-0.5 rounded-full bg-[#f5efe2] text-[#7a6a58] border border-[#cba858]/30 text-[11px] font-medium">
                                {isEn ? 'Overnight rate' : 'Giá trọn gói'}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {/* #8 Up to 4 Real Room Highlights / USPs — full width for crisp wrapping */}
                        {highlights.highlights.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {highlights.highlights.slice(0, 4).map((tag) => (
                              <span
                                key={tag}
                                className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FDFBF7] border border-[#cba858]/30 text-[#5a4a37] text-xs font-medium"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* #9 Crisp Per-Night Breakdown Line for Multi-Night Daily Stays */}
                      {nightlySummary && (
                        <p className="text-xs sm:text-[11px] text-[#6b5e50] bg-[#FDFBF7] border border-[#cba858]/20 rounded-lg px-2.5 py-1.5 leading-relaxed">
                          <strong className="text-[#171310] tabular-nums">
                            ~{formatCompactK(nightlySummary.avgPerNight, isEn)}/
                            {isEn ? 'night' : 'đêm'}
                          </strong>
                          {' · '}
                          {isEn
                            ? nightlySummary.summaryTextEn
                            : nightlySummary.summaryText}
                        </p>
                      )}

                      {/* Subtle 2h+1 -> 4h Upsell or Smart Tip (Hourly mode only) */}
                      {upsell4h ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActivePresetCode(upsell4h.combo.code);
                            setCustomTimeOpen(false);
                            setClickPhase('idle');
                            setInlineRoomHint(null);
                            setRoomHourAddons({});
                            setRange({
                              start: startAt,
                              end: upsell4h.endAt4h,
                            });
                          }}
                          className="w-full min-h-[40px] text-left flex items-center justify-between gap-2 bg-[#cba858]/10 hover:bg-[#cba858]/20 border border-[#cba858]/30 hover:border-[#cba858]/60 rounded-lg px-2.5 py-2 text-xs sm:text-[11px] text-[#6e541b] active:scale-[0.99] transition-all cursor-pointer touch-manipulation"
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
                        <div className="flex items-start gap-1.5 bg-[#cba858]/10 border border-[#cba858]/25 rounded-lg px-2.5 py-1.5 text-[11px] text-[#6e541b]">
                          <Sparkles
                            size={12}
                            className="text-[#b08a32] shrink-0 mt-0.5"
                          />
                          <span>{isEn ? topTip.messageEn : topTip.message}</span>
                        </div>
                      ) : null}

                      {/* #13 Clean Early Check-in / Late Check-out Tick Add-ons */}
                      {showAddonsRow && (
                        <div className="flex flex-wrap items-center gap-2">
                          {(canEarly1h || earlyHours > 0) && (
                            <div className="flex items-center gap-1.5 flex-1 min-w-[148px] sm:flex-initial">
                              <button
                                type="button"
                                aria-pressed={earlyHours > 0}
                                onClick={() =>
                                  handleToggleEarlyAddon(
                                    room.id,
                                    earlyHours > 0 ? 0 : 1
                                  )
                                }
                                className={`flex-1 sm:flex-initial min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center sm:justify-start gap-1.5 px-2.5 py-1.5 rounded-xl sm:rounded-lg border text-xs sm:text-[11px] font-semibold active:scale-[0.98] transition-all cursor-pointer touch-manipulation ${
                                  earlyHours > 0
                                    ? 'bg-[#171310] text-[#e6c88a] border-[#cba858] ring-1 ring-[#cba858]/40 shadow-2xs'
                                    : 'bg-[#FDFBF7] text-[#4a3e31] border-[#cba858]/35 hover:border-[#cba858]'
                                }`}
                              >
                                <span
                                  className={`w-4 h-4 sm:w-3.5 sm:h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                                    earlyHours > 0
                                      ? 'bg-[#cba858] border-[#cba858] text-[#171310]'
                                      : 'border-[#cba858]/60 bg-white'
                                  }`}
                                >
                                  {earlyHours > 0 && <Check size={10} />}
                                </span>
                                <span className="truncate">
                                  {isEn
                                    ? `Early ${earlyHours || 1}h (+${formatCompactK(extraHourPrice * (earlyHours || 1), true)})`
                                    : `Nhận sớm ${earlyHours || 1}h (+${formatCompactK(extraHourPrice * (earlyHours || 1), false)})`}
                                </span>
                              </button>
                              {earlyHours === 1 && canEarly2h && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleEarlyAddon(room.id, 2)
                                  }
                                  className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] px-2 py-1 rounded-xl sm:rounded-lg border border-[#cba858]/50 bg-[#FDFBF7] text-xs sm:text-[10px] font-bold text-[#8a6d29] hover:bg-[#cba858]/15 active:scale-[0.96] cursor-pointer touch-manipulation shrink-0"
                                  title={
                                    isEn
                                      ? 'Extend to 2h early'
                                      : 'Tăng lên nhận sớm 2h'
                                  }
                                >
                                  2h
                                </button>
                              )}
                            </div>
                          )}

                          {(canLate1h || lateHours > 0) && (
                            <div className="flex items-center gap-1.5 flex-1 min-w-[148px] sm:flex-initial">
                              <button
                                type="button"
                                aria-pressed={lateHours > 0}
                                onClick={() =>
                                  handleToggleLateAddon(
                                    room.id,
                                    lateHours > 0 ? 0 : 1
                                  )
                                }
                                className={`flex-1 sm:flex-initial min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center sm:justify-start gap-1.5 px-2.5 py-1.5 rounded-xl sm:rounded-lg border text-xs sm:text-[11px] font-semibold active:scale-[0.98] transition-all cursor-pointer touch-manipulation ${
                                  lateHours > 0
                                    ? 'bg-[#171310] text-[#e6c88a] border-[#cba858] ring-1 ring-[#cba858]/40 shadow-2xs'
                                    : 'bg-[#FDFBF7] text-[#4a3e31] border-[#cba858]/35 hover:border-[#cba858]'
                                }`}
                              >
                                <span
                                  className={`w-4 h-4 sm:w-3.5 sm:h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                                    lateHours > 0
                                      ? 'bg-[#cba858] border-[#cba858] text-[#171310]'
                                      : 'border-[#cba858]/60 bg-white'
                                  }`}
                                >
                                  {lateHours > 0 && <Check size={10} />}
                                </span>
                                <span className="truncate">
                                  {isEn
                                    ? `Late ${lateHours || 1}h (+${formatCompactK(extraHourPrice * (lateHours || 1), true)})`
                                    : `Trả muộn ${lateHours || 1}h (+${formatCompactK(extraHourPrice * (lateHours || 1), false)})`}
                                </span>
                              </button>
                              {lateHours === 1 && canLate2h && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleLateAddon(room.id, 2)
                                  }
                                  className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] px-2 py-1 rounded-xl sm:rounded-lg border border-[#cba858]/50 bg-[#FDFBF7] text-xs sm:text-[10px] font-bold text-[#8a6d29] hover:bg-[#cba858]/15 active:scale-[0.96] cursor-pointer touch-manipulation shrink-0"
                                  title={
                                    isEn
                                      ? 'Extend to 2h late'
                                      : 'Tăng lên trả muộn 2h'
                                  }
                                >
                                  2h
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* #5 Mode-Adaptive Strip: MiniDateStrip in daily mode; Hourly strip in hourly/overnight */}
                      {bookingMode === 'daily' ? (
                        <MiniDateStrip
                          days={miniDateDays}
                          selectedCheckIn={checkInDate}
                          selectedCheckOut={checkOutDate}
                          onSelectDate={handleMiniDateStripSelect}
                        />
                      ) : (
                        renderHourlyMiniStrip(card, false)
                      )}

                      {/* #12 Clean Action Row + #15 Reassurance Line */}
                      <div className="mt-auto pt-3 border-t border-[#cba858]/15 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <Link
                            href={buildCheckoutHref(
                              room,
                              effectiveStart,
                              effectiveEnd,
                              quote
                            )}
                            className="w-full sm:w-auto sm:flex-1 min-h-[48px] inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-[#171310] hover:bg-[#cba858] text-[#e6c88a] hover:text-[#171310] text-sm font-semibold rounded-xl shadow-xs active:scale-[0.98] transition-all touch-manipulation"
                          >
                            <span>{isEn ? 'Book now' : 'Đặt ngay'}</span>
                            <ArrowRight size={16} />
                          </Link>

                          <div className="flex items-center gap-2 w-full sm:w-auto">
                            <button
                              type="button"
                              onClick={() => setDrawerRoomId(room.id)}
                              className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[48px] inline-flex items-center justify-center px-3.5 py-2.5 border border-[#cba858]/40 text-[#5a4a37] hover:border-[#cba858] hover:text-[#171310] hover:bg-[#FDFBF7] text-xs font-semibold rounded-xl active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
                            >
                              {isEn ? 'Details' : 'Xem chi tiết'}
                            </button>

                            <a
                              href={buildRoomZaloHref(
                                room,
                                effectiveStart,
                                effectiveEnd
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={
                                isEn ? 'Ask via Zalo' : 'Hỏi nhanh qua Zalo'
                              }
                              aria-label={
                                isEn
                                  ? `Message Zalo about ${roomName}`
                                  : `Nhắn Zalo hỏi về ${roomName}`
                              }
                              className="min-h-[44px] min-w-[44px] sm:min-h-[48px] sm:min-w-[48px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-0 border border-[#0068FF]/25 text-[#0068FF] hover:bg-[#0068FF]/5 text-xs font-semibold rounded-xl active:scale-[0.98] transition-all shrink-0 touch-manipulation"
                            >
                              <MessageCircle size={16} />
                              <span className="sm:hidden">Zalo</span>
                            </a>
                          </div>
                        </div>

                        {/* #15 Real Hold-Minutes Reassurance Line */}
                        <p className="flex items-center justify-center sm:justify-start gap-1.5 text-[11px] sm:text-xs leading-snug text-[#7a6b5b] text-center sm:text-left">
                          <ShieldCheck
                            size={13}
                            className="text-[#cba858] shrink-0"
                          />
                          <span>
                            {isEn
                              ? `Free ${effectiveHoldMinutes}-min hold · No account required`
                              : `Giữ phòng miễn phí ${effectiveHoldMinutes} phút · Không cần tài khoản`}
                          </span>
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* #6 SMART SOLD-OUT RECOVERY */
            <div className="space-y-3">
              {/* Warm-Gold Nearest Available Range Card (Daily mode) */}
              {bookingMode === 'daily' && nearestAvailableRange && (
                <div className="bg-gradient-to-br from-[#fdf8ec] to-[#f8eed6] border border-[#cba858]/60 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8a6d29]">
                      <Sparkles size={13} className="text-[#b88d2f]" />
                      <span>
                        {isEn
                          ? 'Nearest available dates'
                          : 'Gợi ý trống gần nhất'}
                      </span>
                    </div>
                    <p className="font-heading text-base sm:text-lg font-bold text-[#171310]">
                      {formatWeekdayShortDate(
                        nearestAvailableRange.checkIn,
                        isEn
                      )}{' '}
                      →{' '}
                      {formatWeekdayShortDate(
                        nearestAvailableRange.checkOut,
                        isEn
                      )}{' '}
                      <span className="font-sans text-sm font-semibold text-[#7c5c19]">
                        (
                        {isEn
                          ? `${nearestAvailableRange.nights} ${nearestAvailableRange.nights > 1 ? 'nights' : 'night'}`
                          : `${nearestAvailableRange.nights} đêm`}
                        )
                      </span>
                    </p>
                    <p className="text-xs text-[#6b5e50]">
                      {isEn
                        ? `${nearestAvailableRange.freeRoomIds.length} room(s) available`
                        : `${nearestAvailableRange.freeRoomIds.length} phòng còn trống`}
                      {nearestAvailableRange.estimatedTotal
                        ? isEn
                          ? ` · from ${formatMoney(nearestAvailableRange.estimatedTotal, true)}`
                          : ` · từ ${formatMoney(nearestAvailableRange.estimatedTotal, false)}`
                        : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleSelectDateRange(
                        nearestAvailableRange.checkIn,
                        nearestAvailableRange.checkOut
                      )
                    }
                    className="w-full sm:w-auto min-h-[48px] sm:min-h-[44px] px-4 py-2.5 bg-[#171310] hover:bg-[#cba858] text-[#e6c88a] hover:text-[#171310] text-sm font-semibold rounded-xl active:scale-[0.98] transition-all cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5 touch-manipulation"
                  >
                    <span>{isEn ? 'Select these dates' : 'Chọn ngày này'}</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              )}

              {/* Other Branches Available — full-width tappable CTAs on mobile */}
              {otherAvailableBranches.length > 0 && (
                <div className="bg-white border border-[#cba858]/40 rounded-2xl p-3.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5a4a37] shrink-0">
                    <MapPin size={14} className="text-[#cba858] shrink-0" />
                    <span>
                      {isEn
                        ? 'Other branches available:'
                        : 'Cơ sở khác đang trống:'}
                    </span>
                  </span>
                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 w-full sm:w-auto">
                    {otherAvailableBranches.map((branch) => (
                      <button
                        key={branch.slug}
                        type="button"
                        onClick={() => setSelectedProperty(branch.slug)}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-between sm:justify-center gap-2 px-3.5 py-2 sm:py-1 rounded-xl sm:rounded-full bg-[#FDFBF7] border border-[#cba858]/55 hover:bg-[#cba858] hover:text-[#171310] text-[#171310] text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span>{branch.name}</span>
                          <span className="text-[#8a6d29] font-bold">
                            ({branch.count})
                          </span>
                        </span>
                        <ArrowRight
                          size={14}
                          className="text-[#8a6d29] sm:hidden shrink-0"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* General Sold-Out Empty Prompt */}
              <div className="bg-white border border-[#cba858]/30 rounded-2xl p-5 sm:p-6 text-center space-y-2.5">
                <p className="font-heading text-lg text-[#171310]">
                  {bookingMode === 'daily'
                    ? isEn
                      ? 'All rooms are booked for these dates'
                      : 'Tất cả phòng đã kín cho khoảng ngày này'
                    : isEn
                      ? 'No rooms are free for this exact window'
                      : 'Chưa có phòng trống trọn khung giờ này'}
                </p>
                <p className="text-xs sm:text-sm text-[#6b5e50] max-w-lg mx-auto">
                  {bookingMode === 'daily'
                    ? isEn
                      ? 'Open the price calendar to spot nearby green dates, or message us on Zalo for quick assistance.'
                      : 'Mở lịch giá để xem các ngày còn trống gần nhất, hoặc nhắn Zalo để lễ tân hỗ trợ nhanh.'
                    : isEn
                      ? 'Tap any white slot on the room timelines below to pick a nearby available hour, or switch to another package.'
                      : 'Bạn có thể bấm trực tiếp vào ô trống trên lịch từng phòng bên dưới để chọn khung giờ gần nhất, hoặc đổi sang gói khác.'}
                </p>
                <div className="flex flex-col sm:flex-row sm:flex-wrap justify-center gap-2 pt-1.5">
                  {bookingMode === 'daily' ? (
                    <button
                      type="button"
                      onClick={() => setCalendarOpen(true)}
                      className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#171310] text-[#e6c88a] hover:bg-[#cba858] hover:text-[#171310] text-xs font-semibold rounded-xl active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
                    >
                      <CalendarRange size={14} />
                      <span>{isEn ? 'Open date calendar' : 'Mở lịch giá'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        handleSingleDateChange(
                          checkInDate === todayVN
                            ? tomorrowVN
                            : addDaysToDateStr(checkInDate, 1)
                        )
                      }
                      className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#171310] text-[#e6c88a] hover:bg-[#cba858] hover:text-[#171310] text-xs font-semibold rounded-xl active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
                    >
                      <span>
                        {checkInDate === todayVN
                          ? isEn
                            ? 'Check tomorrow →'
                            : 'Xem ngày mai →'
                          : isEn
                            ? 'Check next day →'
                            : 'Xem ngày kế tiếp →'}
                      </span>
                    </button>
                  )}
                  <a
                    href={buildRoomZaloHref()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 border border-[#0068FF]/30 text-[#0068FF] hover:bg-[#0068FF]/5 text-xs font-semibold rounded-xl active:scale-[0.98] transition-all touch-manipulation"
                  >
                    <MessageCircle size={14} />
                    <span>{isEn ? 'Ask via Zalo' : 'Nhắn Zalo'}</span>
                  </a>
                </div>
              </div>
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
                    const {
                      room,
                      highlights,
                      collision,
                      unavailableBadge,
                      miniDateDays,
                    } = card;
                    const roomName =
                      isEn && room.nameEn ? room.nameEn : room.name;
                    const propName =
                      isEn && room.property.nameEn
                        ? room.property.nameEn
                        : room.property.name;

                    return (
                      <article
                        key={room.id}
                        className="bg-[#faf7f2] border border-[#cba858]/20 rounded-2xl p-4 space-y-3"
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => setDrawerRoomId(room.id)}
                            className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-stone-200 border border-[#cba858]/20 cursor-pointer"
                            aria-label={
                              isEn
                                ? `View details of ${roomName}`
                                : `Xem chi tiết ${roomName}`
                            }
                          >
                            <Image
                              src={room.images[0] || '/images/hero-1.jpg'}
                              alt={roomName}
                              fill
                              sizes="64px"
                              className="object-cover opacity-85"
                            />
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="font-heading text-base font-bold text-[#2C261F] truncate">
                                  {roomName}
                                </h3>
                                <p className="text-[11px] text-[#7a6a58] truncate">
                                  {propName} • {room.capacity}{' '}
                                  {isEn ? 'guests' : 'khách'}
                                  {highlights.areaLabel
                                    ? ` • ${highlights.areaLabel}`
                                    : ''}
                                </p>
                              </div>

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

                        {bookingMode === 'daily' ? (
                          <MiniDateStrip
                            days={miniDateDays}
                            selectedCheckIn={checkInDate}
                            selectedCheckOut={checkOutDate}
                            onSelectDate={handleMiniDateStripSelect}
                          />
                        ) : (
                          renderHourlyMiniStrip(card, true)
                        )}

                        <div className="pt-2.5 border-t border-[#cba858]/15 flex flex-col sm:flex-row sm:items-center gap-2">
                          {bookingMode !== 'daily' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPickerRoomId((prev) =>
                                  prev === room.id ? null : room.id
                                )
                              }
                              className="w-full sm:w-auto sm:flex-1 min-h-[44px] sm:min-h-[40px] px-3 py-2 bg-white border border-[#cba858]/40 text-[#171310] hover:border-[#cba858] text-xs font-semibold rounded-xl active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
                            >
                              {expandedPickerRoomId === room.id
                                ? isEn
                                  ? 'Close timeline'
                                  : 'Đóng lịch giờ'
                                : isEn
                                  ? 'View other free hours'
                                  : 'Xem giờ trống khác'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setCalendarOpen(true)}
                              className="w-full sm:w-auto sm:flex-1 min-h-[44px] sm:min-h-[40px] px-3 py-2 bg-white border border-[#cba858]/40 text-[#171310] hover:border-[#cba858] text-xs font-semibold rounded-xl active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
                            >
                              {isEn ? 'Choose other dates' : 'Chọn ngày khác'}
                            </button>
                          )}

                          <div className="flex items-center gap-2 w-full sm:w-auto">
                            <button
                              type="button"
                              onClick={() => setDrawerRoomId(room.id)}
                              className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center px-3 py-2 border border-[#cba858]/30 text-[#5a4a37] hover:text-[#171310] hover:bg-white text-xs font-semibold rounded-xl active:scale-[0.98] transition-all cursor-pointer shrink-0 touch-manipulation"
                            >
                              {isEn ? 'Details' : 'Xem chi tiết'}
                            </button>

                            <a
                              href={buildRoomZaloHref(room)}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={
                                isEn
                                  ? `Message Zalo about ${roomName}`
                                  : `Nhắn Zalo hỏi về ${roomName}`
                              }
                              className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-0 border border-[#0068FF]/25 text-[#0068FF] hover:bg-[#0068FF]/5 text-xs font-semibold rounded-xl active:scale-[0.98] transition-all shrink-0 touch-manipulation"
                            >
                              <MessageCircle size={15} />
                              <span className="sm:hidden">Zalo</span>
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

      {/* === #2 + #3 TWO-MONTH PRICE CALENDAR SHEET (Lane A) === */}
      <DateRangePriceCalendar
        open={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        checkInDate={checkInDate}
        checkOutDate={checkOutDate}
        onSelectRange={handleSelectDateRange}
        dates={activeCalendarDates}
        weekendDays={weekendDays}
        losDiscount3NightsPct={losDiscount3NightsPct}
        losDiscount7NightsPct={losDiscount7NightsPct}
        loading={isCalendarLoading}
        onMonthChange={handleCalendarMonthChange}
        locale={isEn ? 'en' : 'vi'}
      />

      {/* === #12 ROOM DETAIL DRAWER (Lane B) === */}
      <RoomDetailDrawer
        open={drawerRoomId !== null}
        room={selectedDrawerRoom}
        onClose={() => setDrawerRoomId(null)}
        onBookNow={handleDrawerBookNow}
        selectedPrice={drawerCard?.quote?.totalPrice ?? null}
        selectedRangeLabel={drawerRangeLabel}
        holdMinutes={effectiveHoldMinutes}
        extraHourPrice={extraHourPrice}
        cancellationPolicy={effectiveCancellationPolicy}
        zaloPhone={settings.zaloPhone || settings.hotline}
        locale={isEn ? 'en' : 'vi'}
      />
    </div>
  );
}
