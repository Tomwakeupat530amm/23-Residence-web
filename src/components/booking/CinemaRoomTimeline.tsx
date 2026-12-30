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
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Info,
  Loader2,
  Maximize,
  MessageCircle,
  SlidersHorizontal,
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

function formatActiveRangeSummary(
  startAt: Date,
  endAt: Date,
  todayVN: string,
  isEn: boolean
): string {
  const fromP = getVietnamDateParts(startAt);
  const toP = getVietnamDateParts(endAt);
  const tomorrowVN = addDaysToDateStr(todayVN, 1);

  let dayPrefix: string;
  if (fromP.dateStr === todayVN) {
    dayPrefix = isEn ? 'Today' : 'Hôm nay';
  } else if (fromP.dateStr === tomorrowVN) {
    dayPrefix = isEn ? 'Tomorrow' : 'Ngày mai';
  } else {
    dayPrefix = formatDateWithWeekday(fromP.dateStr, isEn);
  }

  const fromHm = `${pad2(fromP.hour)}:${pad2(fromP.minute)}`;
  const toHm = `${pad2(toP.hour)}:${pad2(toP.minute)}`;
  const endPart =
    toP.dateStr !== fromP.dateStr
      ? `${toHm} (${formatShortDate(toP.dateStr)})`
      : toHm;

  const durationMin = Math.max(
    0,
    Math.round((endAt.getTime() - startAt.getTime()) / 60_000)
  );
  return `${dayPrefix} ${fromHm} → ${endPart} • ${formatDurationHuman(durationMin, isEn)}`;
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

  const [selectedProperty, setSelectedProperty] = useState<string>(
    initialLocation || 'all'
  );
  const [selectedDate, setSelectedDate] = useState<string>(
    initialDate >= todayVN ? initialDate : todayVN
  );
  const [guests, setGuests] = useState<number>(Math.max(1, initialGuests || 2));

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
  const [customTimeOpen, setCustomTimeOpen] = useState<boolean>(false);

  const [rooms, setRooms] = useState<TimelineRoom[]>(initialRooms);
  const [isLoadingRooms, setIsLoadingRooms] = useState<boolean>(false);
  const [fetchWarning, setFetchWarning] = useState<string | null>(null);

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

  // Fetch /api/availability whenever selectedDate, selectedProperty, or guests changes
  useEffect(() => {
    const matchesInitial =
      selectedDate === initialDate &&
      selectedProperty === (initialLocation || 'all') &&
      guests === Math.max(1, initialGuests || 2);

    if (!didInitialFetchSkipRef.current) {
      didInitialFetchSkipRef.current = true;
      if (matchesInitial) return;
    }

    const controller = new AbortController();
    const query = new URLSearchParams({
      date: selectedDate,
      hours: '36',
      property: selectedProperty,
      guests: String(guests),
    });

    const loadAvailability = async () => {
      setIsLoadingRooms(true);
      setFetchWarning(null);
      try {
        const res = await fetch(`/api/availability?${query.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!res.ok) {
          throw new Error(`HTTP_${res.status}`);
        }
        const json: unknown = await res.json();
        const normalized = normalizeApiRooms(json, initialRooms);
        if (normalized) {
          setRooms(normalized);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const filtered = initialRooms.filter((r) => {
          const propMatch =
            selectedProperty === 'all' || r.property.slug === selectedProperty;
          const capMatch = r.capacity >= guests;
          return propMatch && capMatch;
        });
        setRooms(filtered);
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
    selectedProperty,
    guests,
    initialDate,
    initialLocation,
    initialGuests,
    initialRooms,
    isEn,
  ]);

  // 24h hourly columns for mini availability strip on every room card
  const miniDayColumns = useMemo<TimeSlotColumn[]>(() => {
    const origin = parseVietnamDateTime(selectedDate, '00:00');
    const hourMs = 60 * 60_000;
    const cols: TimeSlotColumn[] = [];
    for (let i = 0; i < 24; i++) {
      const s = new Date(origin.getTime() + i * hourMs);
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
    return cols;
  }, [selectedDate, weekendDays]);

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

  // Compute DP quote + collision + mini strip for EVERY room
  const roomCards = useMemo<RoomCardData[]>(() => {
    const validWindow = endAt.getTime() > startAt.getTime();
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
            },
          });
        } catch {
          quote = null;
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
    overrides,
    specialDateRules,
    stepMinutes,
    weekendDays,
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

  const fromParts = useMemo(() => getVietnamDateParts(startAt), [startAt]);
  const toParts = useMemo(() => getVietnamDateParts(endAt), [endAt]);
  const fromDateStr = fromParts.dateStr;
  const fromTimeStr = `${pad2(fromParts.hour)}:${pad2(fromParts.minute)}`;
  const toDateStr = toParts.dateStr;
  const toTimeStr = `${pad2(toParts.hour)}:${pad2(toParts.minute)}`;

  const activeRangeSummary = useMemo(
    () => formatActiveRangeSummary(startAt, endAt, todayVN, isEn),
    [startAt, endAt, todayVN, isEn]
  );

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
        const endDate = preset.crossDay
          ? addDaysToDateStr(newDate, 1)
          : newDate;
        const e = parseVietnamDateTime(endDate, preset.endTime);
        setRange({ start: s, end: e });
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
      stepMs,
      endAt,
      startAt,
      fromTimeStr,
      nowMs,
      stepMinutes,
      openHour,
    ]
  );

  const handleApplyPreset = useCallback(
    (combo: ComboDefinition, preferredRoom?: TimelineRoom) => {
      setActivePresetCode(combo.code);
      setCustomTimeOpen(false);
      setClickPhase('idle');
      setInlineRoomHint(null);

      if (combo.kind === 'FIXED_WINDOW' && combo.startTime && combo.endTime) {
        const s = parseVietnamDateTime(selectedDate, combo.startTime);
        const endDate = combo.crossDay
          ? addDaysToDateStr(selectedDate, 1)
          : selectedDate;
        const e = parseVietnamDateTime(endDate, combo.endTime);
        setRange({ start: s, end: e });
        return;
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
      startAt,
      nowMs,
      stepMinutes,
      openHour,
      rooms,
      settings,
      isEn,
      detailedSlots,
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
    if (evalResult.status !== 'FREE') return;
    setInlineRoomHint(null);

    const buf = getEffectiveBufferMinutes(room, settings);

    if (
      clickPhase === 'picked_start' &&
      pickingRoomId === room.id &&
      slot.startMs > startAt.getTime()
    ) {
      const candidateEnd = slot.end;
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

  // Render inline expandable 36h cinema-slot picker inside a room card
  const renderInlineCinemaPicker = (card: RoomCardData) => {
    const { room, bufferMinutes } = card;
    const isPickingThisRoom =
      clickPhase === 'picked_start' && pickingRoomId === room.id;
    const roomHint =
      inlineRoomHint?.roomId === room.id ? inlineRoomHint.message : null;
    const isRoomFreeForRange = card.collision === null;

    return (
      <div className="mt-3 pt-3 border-t border-[#cba858]/20 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-medium text-[#5a4a37]">
            {isPickingThisRoom ? (
              <span className="text-[#8a6d29] font-semibold">
                {isEn
                  ? `Check-in ${formatVnDateHm(startAt)} — tap check-out slot`
                  : `Giờ vào ${formatVnDateHm(startAt)} — bấm chọn giờ ra`}
              </span>
            ) : isEn ? (
              'Tap start hour, then tap end hour'
            ) : (
              'Bấm giờ nhận phòng, rồi bấm giờ trả phòng'
            )}
          </span>
          {isPickingThisRoom && (
            <button
              type="button"
              onClick={() => {
                setClickPhase('idle');
                setHoverSlotMs(null);
              }}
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

        <div
          className="overflow-x-auto pb-1.5 -mx-1 px-1"
          onMouseLeave={() => setHoverSlotMs(null)}
        >
          <div className="inline-flex gap-1 min-w-max">
            {detailedSlots.map((slot) => {
              const evalRes = evaluateSlotStatus(
                room,
                slot,
                nowMs,
                bufferMinutes,
                isEn
              );
              const isSelected =
                evalRes.status === 'FREE' &&
                isRoomFreeForRange &&
                slot.startMs < endAt.getTime() &&
                slot.endMs > startAt.getTime();
              const isHoverPreview =
                isPickingThisRoom &&
                hoverSlotMs !== null &&
                evalRes.status === 'FREE' &&
                slot.startMs >= startAt.getTime() &&
                slot.startMs <= hoverSlotMs;
              const isMidnight = slot.timeStr === '00:00';
              const isNextDay = slot.dateStr > selectedDate;

              let btnClass =
                'w-11 h-12 rounded-md border flex flex-col items-center justify-center text-[10px] font-semibold transition-all select-none shrink-0 ';
              if (isMidnight && isNextDay) {
                btnClass += 'ml-1.5 ';
              }

              if (evalRes.status === 'PAST') {
                btnClass +=
                  'bg-stone-100 border-stone-200 text-stone-300 cursor-not-allowed';
              } else if (evalRes.status === 'BLOCK') {
                btnClass +=
                  'bg-slate-200 border-slate-300 text-slate-500 cursor-not-allowed';
              } else if (
                evalRes.status === 'BOOKED' ||
                evalRes.status === 'HOLD'
              ) {
                btnClass +=
                  'bg-[#25201b] border-[#25201b] text-[#e6c88a]/75 cursor-not-allowed';
              } else if (evalRes.status === 'BUFFER') {
                btnClass +=
                  'bg-amber-100 border-amber-300 text-amber-800 cursor-not-allowed';
              } else if (isSelected) {
                btnClass +=
                  'bg-[#cba858] border-[#b08f42] text-[#171310] shadow-sm cursor-pointer';
              } else if (isHoverPreview) {
                btnClass +=
                  'bg-[#cba858]/40 border-[#cba858] text-[#171310] cursor-pointer';
              } else {
                btnClass +=
                  'bg-[#FDFBF7] border-[#cba858]/35 text-[#2C261F] hover:bg-[#cba858]/20 hover:border-[#cba858] cursor-pointer';
              }

              return (
                <button
                  key={slot.index}
                  type="button"
                  disabled={evalRes.status !== 'FREE'}
                  title={evalRes.tooltip}
                  onClick={() => handleDetailedSlotClick(room, slot, evalRes)}
                  onMouseEnter={() => {
                    if (isPickingThisRoom && evalRes.status === 'FREE') {
                      setHoverSlotMs(slot.startMs);
                    }
                  }}
                  className={btnClass}
                >
                  <span className="leading-none">{slot.timeStr}</span>
                  <span className="mt-1 leading-none text-[9px] font-medium opacity-80">
                    {isSelected ? (
                      <Check size={11} strokeWidth={2.8} />
                    ) : evalRes.status === 'BUFFER' ? (
                      isEn ? 'Clean' : 'Dọn'
                    ) : evalRes.status === 'HOLD' ? (
                      isEn ? 'Hold' : 'Giữ'
                    ) : evalRes.status === 'BOOKED' ? (
                      isEn ? 'Full' : 'Kín'
                    ) : evalRes.status === 'BLOCK' ? (
                      <Wrench size={10} />
                    ) : isNextDay ? (
                      '+1'
                    ) : (
                      ''
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // Render mini 24h availability strip for a room card
  const renderMiniStrip = (card: RoomCardData, isUnavailable: boolean) => {
    const { room, miniSlots } = card;
    const isExpanded = expandedPickerRoomId === room.id;

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-[#7a6a58] font-medium">
            {isEn
              ? `24h schedule (${formatShortDate(selectedDate)})`
              : `Lịch trống ngày ${formatShortDate(selectedDate)}`}
          </span>
          <button
            type="button"
            onClick={() =>
              setExpandedPickerRoomId((prev) =>
                prev === room.id ? null : room.id
              )
            }
            className="inline-flex items-center gap-1 font-semibold text-[#8a6d29] hover:text-[#171310] transition-colors cursor-pointer"
          >
            <span>
              {isExpanded
                ? isEn
                  ? 'Hide picker'
                  : 'Thu gọn'
                : isUnavailable
                  ? isEn
                    ? 'Other free hours'
                    : 'Xem giờ trống khác'
                  : isEn
                    ? 'Pick exact hours'
                    : 'Chọn giờ chi tiết'}
            </span>
            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>

        {/* 24 compact hourly ticks */}
        <div className="flex gap-[2px] h-6 w-full">
          {miniSlots.map(({ slot, evalResult }) => {
            const overlapsRange =
              slot.startMs < endAt.getTime() && slot.endMs > startAt.getTime();
            const isSelected =
              !isUnavailable && evalResult.status === 'FREE' && overlapsRange;

            let tickClass =
              'flex-1 h-full rounded-[3px] transition-all border ';
            if (evalResult.status === 'PAST') {
              tickClass +=
                'bg-stone-200/75 border-stone-200 cursor-not-allowed';
            } else if (evalResult.status === 'BLOCK') {
              tickClass +=
                'bg-slate-300 border-slate-300 cursor-not-allowed';
            } else if (
              evalResult.status === 'BOOKED' ||
              evalResult.status === 'HOLD'
            ) {
              tickClass +=
                'bg-[#2a231e] border-[#2a231e] cursor-not-allowed';
            } else if (evalResult.status === 'BUFFER') {
              tickClass +=
                'bg-amber-300 border-amber-300 cursor-not-allowed';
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

        {/* Clean hour axis labels */}
        <div className="flex justify-between text-[10px] text-[#9a8b79] font-medium px-0.5 select-none">
          <span>00h</span>
          <span>06h</span>
          <span>12h</span>
          <span>18h</span>
          <span>24h</span>
        </div>

        {isExpanded && renderInlineCinemaPicker(card)}
      </div>
    );
  };

  return (
    <div className="space-y-5 font-sans">
      {/* === SINGLE COMPACT CONTROL BAR === */}
      <div className="bg-white border border-[#cba858]/30 rounded-xl shadow-sm p-3.5 sm:p-4 space-y-3">
        {/* Row 1: Property Pills + Date Picker + Guests */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Property Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedProperty('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full border transition-all cursor-pointer ${
                selectedProperty === 'all'
                  ? 'bg-[#171310] text-[#e6c88a] border-[#171310] shadow-xs'
                  : 'bg-[#FDFBF7] text-[#4a3e31] border-[#cba858]/35 hover:border-[#cba858]'
              }`}
            >
              {isEn ? 'All' : 'Tất cả'}
            </button>
            {properties.map((prop) => {
              const active = selectedProperty === prop.slug;
              const label = isEn && prop.nameEn ? prop.nameEn : prop.name;
              return (
                <button
                  key={prop.id}
                  type="button"
                  onClick={() => setSelectedProperty(prop.slug)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-full border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#171310] text-[#e6c88a] border-[#171310] shadow-xs'
                      : 'bg-[#FDFBF7] text-[#4a3e31] border-[#cba858]/35 hover:border-[#cba858]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Date Picker + Guests */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Compact Date Control */}
            <div className="inline-flex items-center bg-[#FDFBF7] border border-[#cba858]/40 rounded-lg overflow-hidden">
              <button
                type="button"
                disabled={selectedDate <= todayVN}
                onClick={() =>
                  handleDateChange(addDaysToDateStr(selectedDate, -1))
                }
                aria-label={isEn ? 'Previous day' : 'Ngày trước'}
                className="p-2 text-[#4a3e31] hover:bg-[#cba858]/15 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronLeft size={15} />
              </button>

              <label className="inline-flex items-center gap-1.5 px-2 py-1.5 cursor-pointer">
                <Calendar size={14} className="text-[#cba858] shrink-0" />
                <input
                  type="date"
                  value={selectedDate}
                  min={todayVN}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="text-xs sm:text-sm font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer w-[118px]"
                />
              </label>

              <button
                type="button"
                onClick={() =>
                  handleDateChange(addDaysToDateStr(selectedDate, 1))
                }
                aria-label={isEn ? 'Next day' : 'Ngày sau'}
                className="p-2 text-[#4a3e31] hover:bg-[#cba858]/15 cursor-pointer transition-colors"
              >
                <ChevronRight size={15} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleDateChange(todayVN)}
              className={`px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                selectedDate === todayVN
                  ? 'bg-[#cba858]/20 text-[#171310] border-[#cba858]'
                  : 'bg-[#FDFBF7] text-[#5a4a37] border-[#cba858]/35 hover:border-[#cba858]'
              }`}
            >
              {isEn ? 'Today' : 'Hôm nay'}
            </button>

            {/* Guests Single Dropdown */}
            <div className="inline-flex items-center gap-1.5 bg-[#FDFBF7] border border-[#cba858]/40 rounded-lg px-2.5 py-1.5">
              <Users size={14} className="text-[#cba858] shrink-0" />
              <select
                aria-label={isEn ? 'Guests' : 'Số khách'}
                value={guests}
                onChange={(e) => setGuests(Math.max(1, Number(e.target.value)))}
                className="text-xs sm:text-sm font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer pr-1"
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

        {/* Row 2: Quick Package Chips + Active Range Summary Chip */}
        <div className="pt-2.5 border-t border-[#cba858]/15 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {activeCombos.map((combo) => {
              const active =
                activePresetCode === combo.code && !customTimeOpen;
              const chipLabel = getShortComboChipLabel(combo, isEn);
              const titleHint =
                combo.kind === 'FIXED_WINDOW' &&
                combo.startTime &&
                combo.endTime
                  ? `${combo.startTime}–${combo.endTime}${combo.crossDay ? ' (+1)' : ''}`
                  : combo.durationMinutes
                    ? formatDurationHuman(combo.durationMinutes, isEn)
                    : undefined;
              return (
                <button
                  key={combo.id}
                  type="button"
                  title={titleHint}
                  onClick={() => handleApplyPreset(combo)}
                  className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#cba858] text-[#171310] border-[#cba858] shadow-xs'
                      : 'bg-white text-[#3c3227] border-[#cba858]/30 hover:border-[#cba858] hover:bg-[#FDFBF7]'
                  }`}
                >
                  {chipLabel}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setActivePresetCode('CUSTOM');
                setCustomTimeOpen((prev) => !prev);
              }}
              className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                customTimeOpen || activePresetCode === 'CUSTOM'
                  ? 'bg-[#171310] text-[#e6c88a] border-[#171310]'
                  : 'bg-white text-[#3c3227] border-[#cba858]/30 hover:border-[#cba858]'
              }`}
            >
              <SlidersHorizontal size={12} />
              <span>{isEn ? 'Custom hours' : 'Tự chọn giờ'}</span>
            </button>
          </div>

          {/* Active Range Human Summary Chip */}
          <button
            type="button"
            onClick={() => setCustomTimeOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FDFBF7] border border-[#cba858]/40 text-xs font-semibold text-[#171310] hover:border-[#cba858] transition-colors cursor-pointer self-start sm:self-auto shrink-0"
          >
            <Clock size={13} className="text-[#cba858] shrink-0" />
            <span>{activeRangeSummary}</span>
            {customTimeOpen ? (
              <ChevronUp size={13} className="text-[#8a6d29]" />
            ) : (
              <ChevronDown size={13} className="text-[#8a6d29]" />
            )}
          </button>
        </div>

        {/* Collapsible Custom Từ -> Đến Pickers (ONLY when user opens Tự chọn giờ) */}
        {customTimeOpen && (
          <div className="pt-3 border-t border-[#cba858]/20 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5 bg-[#FDFBF7] border border-[#cba858]/35 rounded-lg px-3 py-2">
              <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#8a6d29] mb-1">
                {isEn ? 'Check-in' : 'Từ ngày / giờ'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={fromDateStr}
                  min={todayVN}
                  onChange={(e) =>
                    handleCustomFromChange(e.target.value, fromTimeStr)
                  }
                  className="flex-1 text-xs sm:text-sm font-semibold text-[#171310] bg-transparent focus:outline-none"
                />
                <select
                  value={
                    timeOptions.includes(fromTimeStr)
                      ? fromTimeStr
                      : timeOptions[0]
                  }
                  onChange={(e) =>
                    handleCustomFromChange(fromDateStr, e.target.value)
                  }
                  className="w-20 text-xs sm:text-sm font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer"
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
                <input
                  type="date"
                  value={toDateStr}
                  min={fromDateStr}
                  onChange={(e) =>
                    handleCustomToChange(e.target.value, toTimeStr)
                  }
                  className="flex-1 text-xs sm:text-sm font-semibold text-[#171310] bg-transparent focus:outline-none"
                />
                <select
                  value={
                    timeOptions.includes(toTimeStr) ? toTimeStr : timeOptions[0]
                  }
                  onChange={(e) =>
                    handleCustomToChange(toDateStr, e.target.value)
                  }
                  className="w-20 text-xs sm:text-sm font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer"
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
                className="w-full sm:w-auto px-3 py-2.5 bg-[#171310] text-[#e6c88a] hover:bg-[#cba858] hover:text-[#171310] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                {isEn ? 'OK' : 'Xong'}
              </button>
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
      </div>

      {/* === SUBTLE STATUS & MINI LEGEND ROW === */}
      {rooms.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#6b5e50]">
          <div className="flex items-center gap-2">
            {isLoadingRooms ? (
              <span className="inline-flex items-center gap-1.5 text-[#8a6d29] font-semibold">
                <Loader2 size={14} className="animate-spin" />
                {isEn ? 'Updating rooms...' : 'Đang cập nhật phòng trống...'}
              </span>
            ) : (
              <span>
                <strong className="text-[#171310]">
                  {availableRooms.length}
                </strong>{' '}
                {isEn
                  ? availableRooms.length === 1
                    ? 'room available'
                    : 'rooms available'
                  : 'phòng đang trống'}
              </span>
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
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-amber-300 inline-block" />
              {isEn ? 'Cleaning' : 'Dọn'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-slate-300 inline-block" />
              {isEn ? 'Maintenance' : 'Bảo trì'}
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
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {availableRooms.map((card) => {
                const { room, quote } = card;
                const roomName =
                  isEn && room.nameEn ? room.nameEn : room.name;
                const propName =
                  isEn && room.property.nameEn
                    ? room.property.nameEn
                    : room.property.name;
                const packageLabel = getFriendlyPackageLabel(quote, isEn);
                const rateBadge = getApplicableRateBadge(quote, isEn);
                const savings = quote?.savingsVsHourly ?? 0;
                const topTip = quote?.smartTips?.[0] ?? null;
                const isHighlighted = initialRoomId === room.id;

                return (
                  <article
                    key={room.id}
                    className={`bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col border ${
                      isHighlighted
                        ? 'border-[#cba858] ring-1 ring-[#cba858]/40'
                        : 'border-[#cba858]/25 hover:border-[#cba858]/55'
                    }`}
                  >
                    {/* Room Photo Header */}
                    <div className="relative h-48 sm:h-52 w-full bg-stone-100 overflow-hidden">
                      <Image
                        src={room.images[0] || '/images/hero-1.jpg'}
                        alt={roomName}
                        fill
                        sizes="(max-width: 1024px) 100vw, 50vw"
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
                    <div className="p-4 sm:p-5 flex-1 flex flex-col gap-3.5">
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
                          {savings > 0 && (
                            <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] font-semibold">
                              {isEn
                                ? `Save ${formatMoney(savings, true)}`
                                : `Tiết kiệm ${formatMoney(savings, false)}`}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Smart Saving Tip (inline, sleek, only when relevant) */}
                      {topTip && (
                        <div className="flex items-start gap-1.5 bg-[#cba858]/10 border border-[#cba858]/25 rounded-lg px-2.5 py-2 text-[11px] text-[#6e541b]">
                          <Sparkles
                            size={13}
                            className="text-[#b08a32] shrink-0 mt-0.5"
                          />
                          <span>{isEn ? topTip.messageEn : topTip.message}</span>
                        </div>
                      )}

                      {/* Mini Interactive 24h Availability Strip */}
                      {renderMiniStrip(card, false)}

                      {/* Card Actions Footer */}
                      <div className="mt-auto pt-3 border-t border-[#cba858]/15 flex items-center gap-2">
                        <Link
                          href={buildCheckoutHref(room)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#171310] hover:bg-[#cba858] text-[#e6c88a] hover:text-[#171310] text-xs sm:text-sm font-semibold rounded-lg transition-colors"
                        >
                          <span>{isEn ? 'Book now' : 'Đặt ngay'}</span>
                          <ArrowRight size={15} />
                        </Link>

                        <button
                          type="button"
                          onClick={() => setPriceSheetRoom(room)}
                          className="px-3 py-2.5 border border-[#cba858]/40 text-[#5a4a37] hover:border-[#cba858] hover:text-[#171310] hover:bg-[#FDFBF7] text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
                        >
                          {isEn ? 'Price list' : 'Xem bảng giá'}
                        </button>

                        <a
                          href={buildRoomZaloHref(room)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={isEn ? 'Ask via Zalo' : 'Hỏi nhanh qua Zalo'}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-2.5 border border-[#0068FF]/25 text-[#0068FF] hover:bg-[#0068FF]/5 text-xs font-semibold rounded-lg transition-colors shrink-0"
                        >
                          <MessageCircle size={14} />
                          <span className="hidden sm:inline">Zalo</span>
                        </a>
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
                  className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-[#f7f2e8] hover:bg-[#f1e9da] border border-[#cba858]/25 rounded-xl text-xs sm:text-sm font-semibold text-[#5a4a37] transition-colors cursor-pointer"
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
                        <div className="pt-2.5 border-t border-[#cba858]/15 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPickerRoomId((prev) =>
                                prev === room.id ? null : room.id
                              )
                            }
                            className="flex-1 px-3 py-2 bg-white border border-[#cba858]/40 text-[#171310] hover:border-[#cba858] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                          >
                            {expandedPickerRoomId === room.id
                              ? isEn
                                ? 'Close timeline'
                                : 'Đóng lịch giờ'
                              : isEn
                                ? 'View other free hours'
                                : 'Xem giờ trống khác'}
                          </button>

                          <button
                            type="button"
                            onClick={() => setPriceSheetRoom(room)}
                            className="px-3 py-2 border border-[#cba858]/30 text-[#5a4a37] hover:text-[#171310] hover:bg-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                          >
                            {isEn ? 'Price list' : 'Xem bảng giá'}
                          </button>

                          <a
                            href={buildRoomZaloHref(room)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-2 border border-[#0068FF]/25 text-[#0068FF] hover:bg-[#0068FF]/5 text-xs font-semibold rounded-lg transition-colors"
                          >
                            <MessageCircle size={13} />
                            <span>Zalo</span>
                          </a>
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171310]/70 backdrop-blur-xs"
          onClick={() => setPriceSheetRoom(null)}
        >
          <div
            className="w-full max-w-lg bg-[#171310] text-[#FDFBF7] border border-[#cba858]/50 rounded-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-[#cba858]/25 flex items-start justify-between gap-3">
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
                className="p-1.5 rounded-lg text-[#e6c88a]/80 hover:text-[#171310] hover:bg-[#cba858] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Dark-Gold Price Table */}
            <div className="p-5">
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
                          }),
                          isEn
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold text-[#f3d89b]/90 whitespace-nowrap">
                        {formatMoney(
                          getHourlyUnitPrice(priceSheetRoom, true, {
                            hourlyOvertimeRate: settings.hourlyOvertimeRate,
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
