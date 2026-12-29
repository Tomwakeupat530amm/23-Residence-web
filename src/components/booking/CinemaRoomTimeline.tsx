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
  Sparkles,
  Tag,
  Users,
  Wrench,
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
  isWeekendDay,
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
      return isEn
        ? `${days} ${days > 1 ? 'days' : 'day'}`
        : `${days} ngày`;
    }
    return isEn
      ? `${days}d ${remHours}h`
      : `${days} ngày ${remHours} giờ`;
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

function formatCompactMoney(amount: number, isEn: boolean): string {
  const rounded = Math.round(amount);
  if (rounded >= 1000 && rounded % 1000 === 0) {
    return `${rounded / 1000}k${isEn ? '' : 'đ'}`;
  }
  return formatMoney(rounded, isEn);
}

function getEffectiveBufferMinutes(
  room: TimelineRoom,
  settings: SiteSettingsDTO
): number {
  if (typeof room.cleaningBufferMinutes === 'number' && room.cleaningBufferMinutes >= 0) {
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
    // For future days, default to 14:00 (or openHour if openHour > 14)
    const defaultHour = Math.max(openHour, 14);
    return parseVietnamDateTime(dateStr, `${pad2(defaultHour)}:00`);
  }
  const diff = nowMs - dayStart.getTime();
  const steps = Math.ceil(diff / stepMs);
  return new Date(dayStart.getTime() + steps * stepMs);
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
      tooltip: isEn ? 'Past time slot' : 'Khung giờ đã qua',
    };
  }

  // Check precomputed slots from /api/availability if present
  if (room.precomputedSlots && room.precomputedSlots.length > 0) {
    for (const ps of room.precomputedSlots) {
      const psStart = Date.parse(ps.startAt);
      const psEnd = Date.parse(ps.endAt);
      if (slot.startMs < psEnd && slot.endMs > psStart) {
        const st = ps.status.toUpperCase();
        if (st === 'BLOCK' || st === 'BLOCKED' || st === 'MAINTENANCE') {
          return {
            status: 'BLOCK',
            tooltip: ps.reason
              ? `${isEn ? 'Maintenance' : 'Bảo trì'}: ${ps.reason}`
              : isEn
                ? 'Maintenance block'
                : 'Bảo trì',
          };
        }
        if (st === 'BOOKED' || st === 'OCCUPIED') {
          return {
            status: 'BOOKED',
            tooltip: isEn
              ? `Booked (${formatVnHm(ps.startAt)}–${formatVnHm(ps.endAt)})`
              : `Đã kín (${formatVnHm(ps.startAt)}–${formatVnHm(ps.endAt)})`,
          };
        }
        if (st === 'HOLD' || st === 'PENDING') {
          return {
            status: 'HOLD',
            tooltip: isEn
              ? `On hold (${formatVnHm(ps.startAt)}–${formatVnHm(ps.endAt)})`
              : `Đang giữ chỗ (${formatVnHm(ps.startAt)}–${formatVnHm(ps.endAt)})`,
          };
        }
        if (st === 'BUFFER' || st === 'CLEANING') {
          return {
            status: 'BUFFER',
            tooltip: isEn ? 'Room cleaning buffer' : 'Dọn phòng',
          };
        }
      }
    }
  }

  // Check RoomBlock intervals
  for (const blk of room.blocks) {
    const bStart = Date.parse(blk.startAt);
    const bEnd = Date.parse(blk.endAt);
    if (slot.startMs < bEnd && slot.endMs > bStart) {
      return {
        status: 'BLOCK',
        tooltip: blk.reason
          ? `${isEn ? 'Maintenance' : 'Bảo trì'}: ${blk.reason}`
          : isEn
            ? 'Maintenance block'
            : 'Bảo trì',
      };
    }
  }

  // Check active bookings
  for (const bk of room.bookings) {
    const bStart = Date.parse(bk.checkIn);
    const bEnd = Date.parse(bk.checkOut);
    if (slot.startMs < bEnd && slot.endMs > bStart) {
      const isHold = bk.status.toUpperCase() === 'PENDING';
      return {
        status: isHold ? 'HOLD' : 'BOOKED',
        tooltip: isHold
          ? isEn
            ? `On hold (${formatVnHm(bk.checkIn)}–${formatVnHm(bk.checkOut)})`
            : `Đang giữ chỗ (${formatVnHm(bk.checkIn)}–${formatVnHm(bk.checkOut)})`
          : isEn
            ? `Booked (${formatVnHm(bk.checkIn)}–${formatVnHm(bk.checkOut)})`
            : `Đã kín (${formatVnHm(bk.checkIn)}–${formatVnHm(bk.checkOut)})`,
      };
    }
  }

  // Check trailing cleaning buffer
  const bufferMs = bufferMinutes * 60_000;
  if (bufferMs > 0) {
    for (const bk of room.bookings) {
      const bEnd = Date.parse(bk.checkOut);
      const bufEnd = bEnd + bufferMs;
      if (slot.startMs < bufEnd && slot.endMs > bEnd) {
        return {
          status: 'BUFFER',
          tooltip: isEn
            ? `Cleaning (${formatVnHm(bk.checkOut)}–${formatVnHm(new Date(bufEnd))})`
            : `Dọn phòng (${formatVnHm(bk.checkOut)}–${formatVnHm(new Date(bufEnd))})`,
        };
      }
    }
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
      detail: isEn
        ? 'Start time has already passed'
        : 'Giờ nhận phòng đã qua',
    };
  }

  // Check precomputed slots if present
  if (room.precomputedSlots && room.precomputedSlots.length > 0) {
    for (const ps of room.precomputedSlots) {
      const psStart = Date.parse(ps.startAt);
      const psEnd = Date.parse(ps.endAt);
      if (startMs < psEnd && endMs > psStart) {
        const st = ps.status.toUpperCase();
        if (st === 'BLOCK' || st === 'BLOCKED' || st === 'MAINTENANCE') {
          return {
            status: 'BLOCK',
            detail: ps.reason
              ? `${isEn ? 'Maintenance' : 'Bảo trì'}: ${ps.reason}`
              : isEn
                ? 'Blocked for maintenance'
                : 'Phòng đang khóa bảo trì',
          };
        }
        if (st === 'BOOKED' || st === 'OCCUPIED') {
          return {
            status: 'BOOKED',
            detail: isEn
              ? `Booked ${formatVnHm(ps.startAt)}–${formatVnHm(ps.endAt)}`
              : `Đã có khách ${formatVnHm(ps.startAt)}–${formatVnHm(ps.endAt)}`,
          };
        }
        if (st === 'HOLD' || st === 'PENDING') {
          return {
            status: 'HOLD',
            detail: isEn
              ? `On hold ${formatVnHm(ps.startAt)}–${formatVnHm(ps.endAt)}`
              : `Đang giữ chỗ ${formatVnHm(ps.startAt)}–${formatVnHm(ps.endAt)}`,
          };
        }
        if (st === 'BUFFER' || st === 'CLEANING') {
          return {
            status: 'BUFFER',
            detail: isEn
              ? 'Overlaps cleaning buffer'
              : 'Trùng khung giờ dọn phòng',
          };
        }
      }
    }
  }

  for (const blk of room.blocks) {
    const bStart = Date.parse(blk.startAt);
    const bEnd = Date.parse(blk.endAt);
    if (startMs < bEnd && endMs > bStart) {
      return {
        status: 'BLOCK',
        detail: blk.reason
          ? `${isEn ? 'Maintenance' : 'Bảo trì'}: ${blk.reason}`
          : isEn
            ? 'Blocked for maintenance'
            : 'Phòng đang khóa bảo trì',
      };
    }
  }

  const bufferMs = bufferMinutes * 60_000;
  for (const bk of room.bookings) {
    const bStart = Date.parse(bk.checkIn);
    const bEnd = Date.parse(bk.checkOut);
    if (startMs < bEnd && endMs > bStart) {
      const isHold = bk.status.toUpperCase() === 'PENDING';
      return {
        status: isHold ? 'HOLD' : 'BOOKED',
        detail: isHold
          ? isEn
            ? `On hold ${formatVnHm(bk.checkIn)}–${formatVnHm(bk.checkOut)}`
            : `Đang giữ chỗ ${formatVnHm(bk.checkIn)}–${formatVnHm(bk.checkOut)}`
          : isEn
            ? `Booked ${formatVnHm(bk.checkIn)}–${formatVnHm(bk.checkOut)}`
            : `Đã có khách ${formatVnHm(bk.checkIn)}–${formatVnHm(bk.checkOut)}`,
      };
    }
    if (bufferMs > 0) {
      const bufEnd = bEnd + bufferMs;
      if (startMs < bufEnd && endMs > bEnd) {
        return {
          status: 'BUFFER',
          detail: isEn
            ? `Cleaning buffer until ${formatVnHm(new Date(bufEnd))}`
            : `Đang dọn phòng đến ${formatVnHm(new Date(bufEnd))}`,
        };
      }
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

      const rawSlots = Array.isArray(r.slots) ? r.slots : [];
      const precomputedSlots: TimelineApiSlot[] = rawSlots
        .map((s): TimelineApiSlot | null => {
          if (!s || typeof s !== 'object') return null;
          const so = s as Record<string, unknown>;
          const sa = String(so.startAt ?? so.start ?? '');
          const ea = String(so.endAt ?? so.end ?? '');
          const st = String(so.status ?? 'FREE');
          if (!sa || !ea) return null;
          return {
            startAt: sa,
            endAt: ea,
            status: st,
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
        nameEn:
          typeof r.nameEn === 'string' ? r.nameEn : fb?.nameEn ?? null,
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
          slug: String(propRaw?.slug ?? r.propertySlug ?? fb?.property.slug ?? ''),
          name: String(propRaw?.name ?? r.propertyName ?? fb?.property.name ?? ''),
          nameEn:
            typeof propRaw?.nameEn === 'string'
              ? propRaw.nameEn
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
  const setStartAt = useCallback((next: Date) => {
    setRange((prev) => ({ ...prev, start: next }));
  }, []);
  const setEndAt = useCallback((next: Date) => {
    setRange((prev) => ({ ...prev, end: next }));
  }, []);
  const [activePresetCode, setActivePresetCode] = useState<string>(
    initialPresetCode || 'CUSTOM'
  );
  const [rooms, setRooms] = useState<TimelineRoom[]>(initialRooms);
  const [isLoadingRooms, setIsLoadingRooms] = useState<boolean>(false);
  const [fetchWarning, setFetchWarning] = useState<string | null>(null);

  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(() => {
    if (initialRoomId && initialRooms.some((r) => r.id === initialRoomId)) {
      return initialRoomId;
    }
    return initialRooms[0]?.id ?? null;
  });

  // Two-click cinema slot selection state
  const [clickPhase, setClickPhase] = useState<'idle' | 'picked_start'>('idle');
  const [hoverSlotMs, setHoverSlotMs] = useState<number | null>(null);
  const [inlineRoomHint, setInlineRoomHint] = useState<{
    roomId: string;
    message: string;
  } | null>(null);
  const [priceSheetOpen, setPriceSheetOpen] = useState<boolean>(false);
  const [mobileSummaryExpanded, setMobileSummaryExpanded] =
    useState<boolean>(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const didInitialFetchSkipRef = useRef<boolean>(false);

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
          setSelectedRoomId((prev) => {
            if (prev && normalized.some((r) => r.id === prev)) return prev;
            return normalized[0]?.id ?? null;
          });
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        // Graceful fallback: filter initialRooms client-side if API is unavailable
        const filtered = initialRooms.filter((r) => {
          const propMatch =
            selectedProperty === 'all' || r.property.slug === selectedProperty;
          const capMatch = r.capacity >= guests;
          return propMatch && capMatch;
        });
        setRooms(filtered);
        setFetchWarning(
          isEn
            ? 'Live availability refresh could not connect; showing cached schedule.'
            : 'Không thể tải lịch trống mới nhất; đang hiển thị dữ liệu gần nhất.'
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

  // Build 36h timeline columns
  const timeSlots = useMemo<TimeSlotColumn[]>(() => {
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

  // Group timeline columns by VN date for top day-group header
  const dayGroups = useMemo(() => {
    const groups: {
      dateStr: string;
      count: number;
      isWeekend: boolean;
      isNextDay: boolean;
    }[] = [];
    for (const col of timeSlots) {
      const last = groups[groups.length - 1];
      if (last && last.dateStr === col.dateStr) {
        last.count += 1;
      } else {
        groups.push({
          dateStr: col.dateStr,
          count: 1,
          isWeekend: col.isWeekend,
          isNextDay: col.dateStr > selectedDate,
        });
      }
    }
    return groups;
  }, [timeSlots, selectedDate]);

  // Auto-scroll timeline to active startAt or current hour on mount / date change
  const scrollToHour = useCallback(
    (targetHour: number, nextDay = false) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const targetDate = nextDay
        ? addDaysToDateStr(selectedDate, 1)
        : selectedDate;
      const targetStr = `${pad2(targetHour)}:00`;
      const idx = timeSlots.findIndex(
        (c) => c.dateStr === targetDate && c.timeStr === targetStr
      );
      if (idx < 0) return;
      const colWidth = stepMinutes === 30 ? 44 : 52;
      el.scrollTo({
        left: Math.max(0, (idx - 1) * colWidth),
        behavior: 'smooth',
      });
    },
    [selectedDate, timeSlots, stepMinutes]
  );

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const startParts = getVietnamDateParts(startAt);
    const colWidth = stepMinutes === 30 ? 44 : 52;
    const idx = timeSlots.findIndex(
      (c) =>
        c.dateStr === startParts.dateStr &&
        c.startMs >= startAt.getTime() - stepMs
    );
    if (idx > 1) {
      el.scrollLeft = Math.max(0, (idx - 2) * colWidth);
    }
  }, [selectedDate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Evaluate collisions for every room for current [startAt, endAt]
  const roomCollisions = useMemo(() => {
    const map = new Map<string, CollisionInfo | null>();
    for (const room of rooms) {
      const buf = getEffectiveBufferMinutes(room, settings);
      map.set(
        room.id,
        checkRangeCollision(room, startAt, endAt, nowMs, buf, isEn)
      );
    }
    return map;
  }, [rooms, startAt, endAt, nowMs, settings, isEn]);

  // Effective focused room
  const focusedRoom = useMemo(() => {
    if (selectedRoomId) {
      const found = rooms.find((r) => r.id === selectedRoomId);
      if (found) return found;
    }
    const firstFree = rooms.find((r) => roomCollisions.get(r.id) === null);
    return firstFree ?? rooms[0] ?? null;
  }, [rooms, selectedRoomId, roomCollisions]);

  // Client-side DP auto-combo quote for focusedRoom + [startAt, endAt]
  const activeQuote = useMemo<QuoteResult | null>(() => {
    if (!focusedRoom) return null;
    if (endAt.getTime() <= startAt.getTime()) return null;
    try {
      return calculateOptimalComboQuote({
        room: focusedRoom,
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
      return null;
    }
  }, [
    focusedRoom,
    startAt,
    endAt,
    activeCombos,
    overrides,
    specialDateRules,
    stepMinutes,
    weekendDays,
    settings.hourlyOvertimeRate,
  ]);

  // Compute lowest starting price per room (for Phòng 501 compact badge)
  const roomMinPrices = useMemo(() => {
    const map = new Map<string, number>();
    const isSelectedDateWeekend = isWeekendDay(
      parseVietnamDateTime(selectedDate, '12:00'),
      weekendDays
    );
    for (const room of rooms) {
      const candidates: number[] = [];
      for (const c of activeCombos) {
        const p = resolveComboBasePrice(
          c,
          room,
          isSelectedDateWeekend,
          overrides
        );
        if (p > 0) candidates.push(p);
      }
      const hr = getHourlyUnitPrice(room, isSelectedDateWeekend, {
        hourlyOvertimeRate: settings.hourlyOvertimeRate,
      });
      if (hr > 0 && candidates.length === 0) candidates.push(hr);
      map.set(
        room.id,
        candidates.length > 0 ? Math.min(...candidates) : Math.round(room.price)
      );
    }
    return map;
  }, [
    rooms,
    activeCombos,
    overrides,
    selectedDate,
    weekendDays,
    settings.hourlyOvertimeRate,
  ]);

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

  const selectedDateIsWeekend = useMemo(() => {
    try {
      return isWeekendDay(
        parseVietnamDateTime(selectedDate, '12:00'),
        weekendDays
      );
    } catch {
      return false;
    }
  }, [selectedDate, weekendDays]);

  // Handlers
  const handleDateChange = (newDate: string) => {
    if (!newDate || newDate < todayVN) return;
    setSelectedDate(newDate);
    setClickPhase('idle');
    setInlineRoomHint(null);

    // Shift startAt/endAt to the new date preserving active combo or time-of-day
    const preset = activeCombos.find((c) => c.code === activePresetCode);
    if (preset && preset.kind === 'FIXED_WINDOW' && preset.startTime && preset.endTime) {
      const s = parseVietnamDateTime(newDate, preset.startTime);
      const endDate = preset.crossDay ? addDaysToDateStr(newDate, 1) : newDate;
      const e = parseVietnamDateTime(endDate, preset.endTime);
      setStartAt(s);
      setEndAt(e);
      return;
    }

    const durationMs = Math.max(stepMs, endAt.getTime() - startAt.getTime());
    let nextStart = parseVietnamDateTime(newDate, fromTimeStr);
    if (nextStart.getTime() < nowMs) {
      nextStart = snapNextFutureSlot(newDate, nowMs, stepMinutes, openHour);
    }
    setStartAt(nextStart);
    setEndAt(new Date(nextStart.getTime() + durationMs));
  };

  const handleApplyPreset = (combo: ComboDefinition) => {
    setActivePresetCode(combo.code);
    setClickPhase('idle');
    setInlineRoomHint(null);

    if (combo.kind === 'FIXED_WINDOW' && combo.startTime && combo.endTime) {
      const s = parseVietnamDateTime(selectedDate, combo.startTime);
      const endDate = combo.crossDay
        ? addDaysToDateStr(selectedDate, 1)
        : selectedDate;
      const e = parseVietnamDateTime(endDate, combo.endTime);
      setStartAt(s);
      setEndAt(e);
      const hourNum = parseInt(combo.startTime.split(':')[0], 10);
      if (!Number.isNaN(hourNum)) scrollToHour(hourNum, false);
      return;
    }

    // FIXED_DURATION: use current startAt if valid on selectedDate and not past, else find first free slot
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
      // Try finding first collision-free slot for focusedRoom
      if (focusedRoom) {
        const buf = getEffectiveBufferMinutes(focusedRoom, settings);
        const freeCol = timeSlots.find((col) => {
          if (col.dateStr !== selectedDate || col.startMs < nowMs) return false;
          const testEnd = new Date(col.startMs + durationMs);
          return (
            checkRangeCollision(
              focusedRoom,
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
    setStartAt(candidateStart);
    setEndAt(new Date(candidateStart.getTime() + durationMs));
  };

  const handleCustomFromChange = (newDate: string, newTime: string) => {
    try {
      const nextStart = parseVietnamDateTime(newDate, newTime);
      const prevDur = Math.max(stepMs, endAt.getTime() - startAt.getTime());
      setStartAt(nextStart);
      if (endAt.getTime() <= nextStart.getTime()) {
        setEndAt(new Date(nextStart.getTime() + prevDur));
      }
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
      if (nextEnd.getTime() <= startAt.getTime()) {
        setEndAt(new Date(startAt.getTime() + stepMs));
      } else {
        setEndAt(nextEnd);
      }
      setActivePresetCode('CUSTOM');
      setClickPhase('idle');
      setInlineRoomHint(null);
    } catch {
      // ignore invalid partial input
    }
  };

  const handleSlotClick = (
    room: TimelineRoom,
    slot: TimeSlotColumn,
    evalResult: SlotEvaluation
  ) => {
    if (evalResult.status !== 'FREE') return;
    setInlineRoomHint(null);

    const buf = getEffectiveBufferMinutes(room, settings);

    // If continuing range selection on the same room and clicked slot > startAt
    if (
      clickPhase === 'picked_start' &&
      selectedRoomId === room.id &&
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
            : `Không thể chọn xuyên qua khung giờ bận (${collision.detail}).`,
        });
        return;
      }
      setEndAt(candidateEnd);
      setClickPhase('idle');
      setHoverSlotMs(null);
      setActivePresetCode('CUSTOM');
      return;
    }

    // Start new selection on this room
    setSelectedRoomId(room.id);
    setStartAt(slot.start);
    setEndAt(slot.end);
    setClickPhase('picked_start');
    setActivePresetCode('CUSTOM');
  };

  const focusedCollision = focusedRoom
    ? roomCollisions.get(focusedRoom.id) ?? null
    : null;
  const canProceedToCheckout = Boolean(
    focusedRoom &&
      activeQuote &&
      !focusedCollision &&
      endAt.getTime() > startAt.getTime()
  );

  const availableRoomsCount = useMemo(
    () => rooms.filter((r) => roomCollisions.get(r.id) === null).length,
    [rooms, roomCollisions]
  );

  const checkoutHref = useMemo(() => {
    if (!focusedRoom) return '/search';
    const sp = new URLSearchParams({
      roomId: focusedRoom.id,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      adults: String(guests),
      location: selectedProperty,
    });
    return `/checkout?${sp.toString()}`;
  }, [focusedRoom, startAt, endAt, guests, selectedProperty]);

  const zaloHref = useMemo(() => {
    const phone = settings.zaloPhone || settings.hotline;
    if (!focusedRoom) {
      return buildZaloUrl(
        phone,
        isEn
          ? `Hi 23 Residence, I'd like to ask about available rooms on ${selectedDate} for ${guests} guest(s).`
          : `Xin chào 23 Residence, mình muốn hỏi phòng trống ngày ${selectedDate} cho ${guests} khách.`
      );
    }
    const rName =
      isEn && focusedRoom.nameEn ? focusedRoom.nameEn : focusedRoom.name;
    const pName =
      isEn && focusedRoom.property.nameEn
        ? focusedRoom.property.nameEn
        : focusedRoom.property.name;
    const msg = isEn
      ? `Hi 23 Residence, I'd like to ask about ${rName} (${pName}) from ${formatVietnamDateTime(startAt, 'en')} to ${formatVietnamDateTime(endAt, 'en')} (${guests} guests).`
      : `Xin chào 23 Residence, mình muốn hỏi về phòng ${rName} (${pName}) khung giờ ${formatVietnamDateTime(startAt, 'vi')} → ${formatVietnamDateTime(endAt, 'vi')} (${guests} khách).`;
    return buildZaloUrl(phone, msg);
  }, [
    settings.zaloPhone,
    settings.hotline,
    focusedRoom,
    selectedDate,
    guests,
    startAt,
    endAt,
    isEn,
  ]);

  const startAtInPast = startAt.getTime() < nowMs - 5 * 60_000;
  const colWidthPx = stepMinutes === 30 ? 44 : 52;

  return (
    <div className="space-y-6 pb-28 lg:pb-10 font-sans">
      {/* === TOP CONTROLS BAR (Warm Luxury Card) === */}
      <div className="bg-white border border-[#cba858]/30 rounded-sm shadow-sm overflow-hidden">
        {/* Row 1: Property Tabs + Guest Count */}
        <div className="bg-[#171310] text-[#FDFBF7] px-4 py-3.5 md:px-6 flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-[#cba858]/30">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] uppercase tracking-[0.18em] text-[#e6c88a] font-semibold mr-1 hidden sm:inline">
              ◆ {isEn ? 'Branch' : 'Cơ sở'}
            </span>
            <button
              type="button"
              onClick={() => setSelectedProperty('all')}
              className={`px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider rounded-sm border transition-all cursor-pointer ${
                selectedProperty === 'all'
                  ? 'bg-[#cba858] text-[#171310] border-[#cba858] shadow-sm'
                  : 'bg-transparent text-[#FDFBF7]/80 border-[#cba858]/30 hover:border-[#e6c88a] hover:text-[#e6c88a]'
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
                  className={`px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider rounded-sm border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#cba858] text-[#171310] border-[#cba858] shadow-sm'
                      : 'bg-transparent text-[#FDFBF7]/80 border-[#cba858]/30 hover:border-[#e6c88a] hover:text-[#e6c88a]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Guests Selector */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Users size={15} className="text-[#cba858]" />
            <label
              htmlFor="timeline-guests"
              className="text-xs uppercase tracking-wider text-[#e6c88a]/90 font-semibold"
            >
              {isEn ? 'Guests' : 'Số khách'}
            </label>
            <select
              id="timeline-guests"
              value={guests}
              onChange={(e) => setGuests(Math.max(1, Number(e.target.value)))}
              className="bg-[#231d18] text-[#FDFBF7] border border-[#cba858]/40 rounded-sm px-3 py-1.5 text-xs font-semibold focus:outline-none focus:border-[#e6c88a] cursor-pointer"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n === 6
                    ? isEn
                      ? '6+ Guests'
                      : '6+ khách'
                    : isEn
                      ? `${n} ${n > 1 ? 'Guests' : 'Guest'}`
                      : `${n} khách`}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Date Picker + Quick Combo Presets + Explicit Từ -> Đến */}
        <div className="p-4 md:p-5 space-y-4 bg-[#FDFBF7]/70">
          {/* Date Navigation Row */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={selectedDate <= todayVN}
                onClick={() =>
                  handleDateChange(addDaysToDateStr(selectedDate, -1))
                }
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-sm border border-[#cba858]/35 bg-white text-[#2C261F] hover:border-[#cba858] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronLeft size={14} />
                <span>{isEn ? 'Prev' : 'Ngày trước'}</span>
              </button>

              <div className="relative flex items-center bg-white border border-[#cba858]/50 rounded-sm px-2.5 py-1.5">
                <Calendar size={14} className="text-[#cba858] mr-2 shrink-0" />
                <input
                  type="date"
                  value={selectedDate}
                  min={todayVN}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="text-xs sm:text-sm font-semibold text-[#171310] bg-transparent focus:outline-none cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={() => handleDateChange(todayVN)}
                className={`px-3 py-2 text-xs font-semibold rounded-sm border transition-colors cursor-pointer ${
                  selectedDate === todayVN
                    ? 'bg-[#171310] text-[#e6c88a] border-[#171310]'
                    : 'bg-white text-[#2C261F] border-[#cba858]/35 hover:border-[#cba858]'
                }`}
              >
                {isEn ? 'Today' : 'Hôm nay'}
              </button>

              <button
                type="button"
                onClick={() =>
                  handleDateChange(addDaysToDateStr(selectedDate, 1))
                }
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-sm border border-[#cba858]/35 bg-white text-[#2C261F] hover:border-[#cba858] cursor-pointer transition-colors"
              >
                <span>{isEn ? 'Next' : 'Ngày sau'}</span>
                <ChevronRight size={14} />
              </button>

              <span
                className={`ml-1 inline-flex items-center px-2.5 py-1 rounded-sm text-[11px] font-semibold uppercase tracking-wider border ${
                  selectedDateIsWeekend
                    ? 'bg-amber-900/10 text-amber-900 border-amber-600/35'
                    : 'bg-[#cba858]/10 text-[#6e5621] border-[#cba858]/35'
                }`}
              >
                {selectedDateIsWeekend
                  ? isEn
                    ? 'Fri–Sun (Weekend Rate)'
                    : 'Thứ 6 – Chủ Nhật'
                  : isEn
                    ? 'Mon–Thu (Weekday Rate)'
                    : 'Thứ 2 – Thứ 5'}
              </span>
            </div>

            {/* Availability counter */}
            <div className="flex items-center gap-2 text-xs text-[#594d40]">
              {isLoadingRooms ? (
                <span className="inline-flex items-center gap-1.5 text-[#8a6d29] font-medium">
                  <Loader2 size={14} className="animate-spin" />
                  {isEn ? 'Updating schedule...' : 'Đang cập nhật lịch phòng...'}
                </span>
              ) : (
                <span>
                  <strong className="text-[#171310]">{availableRoomsCount}</strong>
                  /{rooms.length}{' '}
                  {isEn
                    ? 'rooms available for selected time'
                    : 'phòng trống trọn khung giờ đã chọn'}
                </span>
              )}
            </div>
          </div>

          {/* Quick Combo Preset Pills */}
          <div className="pt-2 border-t border-[#cba858]/20">
            <div className="flex items-center gap-2 mb-2">
              <Tag size={13} className="text-[#cba858]" />
              <span className="text-[11px] uppercase tracking-[0.15em] font-bold text-[#6e5621]">
                {isEn ? 'Quick Combo Presets' : 'Chọn nhanh gói Combo'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {activeCombos.map((combo) => {
                const active = activePresetCode === combo.code;
                const label = isEn && combo.nameEn ? combo.nameEn : combo.name;
                const sub =
                  combo.kind === 'FIXED_WINDOW' &&
                  combo.startTime &&
                  combo.endTime
                    ? `${combo.startTime}–${combo.endTime}${combo.crossDay ? '+1' : ''}`
                    : combo.durationMinutes
                      ? formatDurationHuman(combo.durationMinutes, isEn)
                      : '';
                return (
                  <button
                    key={combo.id}
                    type="button"
                    onClick={() => handleApplyPreset(combo)}
                    className={`px-3 py-1.5 rounded-sm border text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                      active
                        ? 'bg-[#171310] text-[#e6c88a] border-[#cba858] shadow-sm'
                        : 'bg-white text-[#2C261F] border-[#cba858]/30 hover:border-[#cba858] hover:bg-[#cba858]/5'
                    }`}
                  >
                    <span>{label}</span>
                    {sub && (
                      <span
                        className={`text-[10px] font-medium ${
                          active ? 'text-[#e6c88a]/80' : 'text-[#8a7965]'
                        }`}
                      >
                        • {sub}
                      </span>
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setActivePresetCode('CUSTOM');
                  setClickPhase('idle');
                }}
                className={`px-3 py-1.5 rounded-sm border text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  activePresetCode === 'CUSTOM'
                    ? 'bg-[#cba858] text-[#171310] border-[#cba858] shadow-sm'
                    : 'bg-white text-[#2C261F] border-[#cba858]/30 hover:border-[#cba858]'
                }`}
              >
                <Clock size={12} />
                <span>{isEn ? 'Custom Hours' : 'Tùy chọn giờ'}</span>
              </button>
            </div>
          </div>

          {/* Explicit Từ -> Đến Selectors */}
          <div className="pt-3 border-t border-[#cba858]/20 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5 bg-white border border-[#cba858]/30 rounded-sm p-2.5">
              <label className="block text-[10px] uppercase tracking-widest font-bold text-[#8a6d29] mb-1.5">
                {isEn ? 'From (Check-in)' : 'Từ (Giờ nhận phòng)'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={fromDateStr}
                  min={todayVN}
                  onChange={(e) =>
                    handleCustomFromChange(e.target.value, fromTimeStr)
                  }
                  className="flex-1 text-xs sm:text-sm font-semibold text-[#171310] bg-transparent border-b border-gray-200 focus:border-[#cba858] focus:outline-none pb-1"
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
                  className="w-24 text-xs sm:text-sm font-semibold text-[#171310] bg-transparent border-b border-gray-200 focus:border-[#cba858] focus:outline-none pb-1 cursor-pointer"
                >
                  {timeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="hidden md:flex md:col-span-1 items-center justify-center pb-3 text-[#cba858]">
              <ArrowRight size={18} />
            </div>

            <div className="md:col-span-5 bg-white border border-[#cba858]/30 rounded-sm p-2.5">
              <label className="block text-[10px] uppercase tracking-widest font-bold text-[#8a6d29] mb-1.5">
                {isEn ? 'To (Check-out)' : 'Đến (Giờ trả phòng)'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={toDateStr}
                  min={fromDateStr}
                  onChange={(e) =>
                    handleCustomToChange(e.target.value, toTimeStr)
                  }
                  className="flex-1 text-xs sm:text-sm font-semibold text-[#171310] bg-transparent border-b border-gray-200 focus:border-[#cba858] focus:outline-none pb-1"
                />
                <select
                  value={
                    timeOptions.includes(toTimeStr) ? toTimeStr : timeOptions[0]
                  }
                  onChange={(e) =>
                    handleCustomToChange(toDateStr, e.target.value)
                  }
                  className="w-24 text-xs sm:text-sm font-semibold text-[#171310] bg-transparent border-b border-gray-200 focus:border-[#cba858] focus:outline-none pb-1 cursor-pointer"
                >
                  {timeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="md:col-span-1 flex md:flex-col items-center justify-between md:justify-center bg-[#171310] text-[#e6c88a] rounded-sm px-3 py-2.5 border border-[#cba858]/30">
              <span className="text-[10px] uppercase tracking-wider text-[#e6c88a]/70">
                {isEn ? 'Stay' : 'Tổng'}
              </span>
              <span className="text-xs font-bold whitespace-nowrap">
                {formatDurationHuman(
                  Math.max(
                    0,
                    Math.round((endAt.getTime() - startAt.getTime()) / 60_000)
                  ),
                  isEn
                )}
              </span>
            </div>
          </div>

          {startAtInPast && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-300/80 text-amber-900 px-3.5 py-2 rounded-sm text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <AlertTriangle size={14} className="text-amber-600 shrink-0" />
                {isEn
                  ? 'The selected start time has already passed today. Choose a later hour or jump to tomorrow.'
                  : 'Khung giờ nhận phòng bạn chọn hôm nay đã qua. Hãy chọn giờ muộn hơn hoặc chuyển sang ngày mai.'}
              </span>
              <button
                type="button"
                onClick={() =>
                  handleDateChange(addDaysToDateStr(todayVN, 1))
                }
                className="px-2.5 py-1 bg-[#171310] text-[#e6c88a] rounded-sm font-semibold uppercase tracking-wider text-[11px] hover:bg-[#cba858] hover:text-[#171310] transition-colors cursor-pointer"
              >
                {isEn ? 'Jump to Tomorrow' : 'Chuyển sang ngày mai'}
              </button>
            </div>
          )}

          {fetchWarning && (
            <div className="flex items-center gap-2 bg-amber-50/80 border border-amber-200 text-amber-900 px-3 py-2 rounded-sm text-xs">
              <Info size={14} className="shrink-0" />
              <span>{fetchWarning}</span>
            </div>
          )}
        </div>
      </div>

      {/* === LEGEND & QUICK TIMELINE JUMP BAR === */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-white px-4 py-3 border border-[#cba858]/25 rounded-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] font-medium text-[#4a4035]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-[2px] bg-[#FDFBF7] border border-[#cba858]/40 inline-block" />
            {isEn ? 'Available' : 'Trống'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-[2px] bg-[#cba858] border border-[#b08f42] inline-block" />
            {isEn ? 'Selected' : 'Đang chọn'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-4 h-4 rounded-[2px] border border-[#2c2520] inline-block"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(-45deg, #27221e, #27221e 3px, #3f3730 3px, #3f3730 6px)',
              }}
            />
            {isEn ? 'Booked / Hold' : 'Đã kín / Giữ chỗ'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-4 h-4 rounded-[2px] border border-amber-300 inline-block"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(-45deg, #fef3c7, #fef3c7 3px, #fde68a 3px, #fde68a 6px)',
              }}
            />
            {isEn ? 'Cleaning' : 'Dọn phòng'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-[2px] bg-slate-200 border border-slate-300 inline-block" />
            {isEn ? 'Maintenance' : 'Bảo trì'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-[2px] bg-stone-100 border border-stone-200 inline-block" />
            {isEn ? 'Past' : 'Đã qua'}
          </span>
        </div>

        {/* Quick Scroll Buttons */}
        <div className="flex items-center gap-1.5 text-[11px]">
          <span className="text-[#8a7965] font-semibold mr-1 hidden sm:inline">
            {isEn ? 'Jump:' : 'Tới khung:'}
          </span>
          {[
            { label: isEn ? '08:00' : 'Sáng 08h', hour: 8, next: false },
            { label: isEn ? '11:00' : 'Trưa 11h', hour: 11, next: false },
            { label: isEn ? '14:00' : 'Chiều 14h', hour: 14, next: false },
            { label: isEn ? '22:00' : 'Đêm 22h', hour: 22, next: false },
            { label: isEn ? '+1 08:00' : 'Sáng mai', hour: 8, next: true },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={() => scrollToHour(btn.hour, btn.next)}
              className="px-2 py-1 rounded-sm border border-[#cba858]/30 text-[#5a4a37] hover:bg-[#171310] hover:text-[#e6c88a] hover:border-[#171310] transition-colors font-semibold cursor-pointer"
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive click helper banner when user picked start slot */}
      {clickPhase === 'picked_start' && focusedRoom && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#171310] text-[#e6c88a] px-4 py-2.5 rounded-sm border border-[#cba858]/50 text-xs">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-[#cba858] shrink-0" />
            <span>
              {isEn ? (
                <>
                  Check-in set at <strong>{formatVnDateHm(startAt)}</strong> on{' '}
                  <strong>{focusedRoom.nameEn || focusedRoom.name}</strong> —
                  click a later free slot on the same row to set check-out!
                </>
              ) : (
                <>
                  Đã chọn giờ vào <strong>{formatVnDateHm(startAt)}</strong> tại{' '}
                  <strong>{focusedRoom.name}</strong> — bấm thêm một ô trống
                  muộn hơn trên cùng hàng để chọn giờ ra!
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setClickPhase('idle');
              setHoverSlotMs(null);
            }}
            className="text-[11px] underline text-[#FDFBF7]/80 hover:text-white cursor-pointer"
          >
            {isEn ? 'Done' : 'Xong'}
          </button>
        </div>
      )}

      {/* === MOVIE-SEAT INTERACTIVE TIMELINE GRID === */}
      {rooms.length === 0 ? (
        <div className="bg-white border border-[#cba858]/30 rounded-sm p-12 text-center space-y-4">
          <p className="font-heading text-xl text-[#171310]">
            {isEn
              ? 'No rooms match your filter'
              : 'Chưa tìm thấy phòng phù hợp'}
          </p>
          <p className="text-sm text-[#6b5e50] max-w-md mx-auto">
            {isEn
              ? 'Try selecting all branches or reducing the guest count, or message us on Zalo for immediate assistance.'
              : 'Thử chọn "Tất cả" cơ sở hoặc điều chỉnh số khách, hoặc nhắn Zalo để nhân viên hỗ trợ tìm phòng trống nhanh nhất.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {selectedProperty !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedProperty('all')}
                className="px-5 py-2.5 bg-[#171310] text-[#e6c88a] text-xs uppercase tracking-widest font-semibold rounded-sm hover:bg-[#cba858] hover:text-[#171310] transition-colors cursor-pointer"
              >
                {isEn ? 'Show All Branches' : 'Xem tất cả cơ sở'}
              </button>
            )}
            <a
              href={zaloHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0068FF] text-white text-xs uppercase tracking-widest font-semibold rounded-sm hover:opacity-90 transition-opacity"
            >
              <MessageCircle size={14} />
              <span>{isEn ? 'Ask via Zalo' : 'Hỏi qua Zalo'}</span>
            </a>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#cba858]/35 rounded-sm shadow-sm overflow-hidden">
          <div
            ref={scrollContainerRef}
            className="overflow-x-auto relative"
            onMouseLeave={() => setHoverSlotMs(null)}
          >
            <div
              style={{
                minWidth: `${250 + timeSlots.length * colWidthPx}px`,
              }}
            >
              {/* Header Row 1: Day Groups (Day 1 vs Next Day +1) */}
              <div className="flex bg-[#171310] text-[#FDFBF7] border-b border-[#cba858]/30">
                <div className="sticky left-0 z-30 w-[210px] sm:w-[250px] md:w-[270px] shrink-0 bg-[#171310] px-4 py-2.5 border-r border-[#cba858]/30 flex items-center justify-between">
                  <span className="font-heading text-xs uppercase tracking-[0.16em] text-[#e6c88a]">
                    {isEn ? 'Rooms & Suites' : 'Phòng & Hạng phòng'}
                  </span>
                  <span className="text-[10px] text-[#FDFBF7]/60 uppercase">
                    GMT+7
                  </span>
                </div>
                <div className="flex">
                  {dayGroups.map((grp) => (
                    <div
                      key={grp.dateStr}
                      style={{ width: `${grp.count * colWidthPx}px` }}
                      className={`px-3 py-2 text-xs font-semibold border-r border-[#cba858]/25 flex items-center justify-between ${
                        grp.isNextDay
                          ? 'bg-[#221c17] text-[#e6c88a]'
                          : 'bg-[#171310] text-[#FDFBF7]'
                      }`}
                    >
                      <span className="uppercase tracking-wider truncate">
                        {formatDateWithWeekday(grp.dateStr, isEn)}
                        {grp.isNextDay && (
                          <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-sm bg-[#cba858]/20 text-[#e6c88a]">
                            {isEn ? 'Next day' : 'Hôm sau (+1)'}
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] font-medium text-[#e6c88a]/80 shrink-0 ml-2">
                        {grp.isWeekend
                          ? isEn
                            ? 'Fri–Sun'
                            : 'T6–CN'
                          : isEn
                            ? 'Mon–Thu'
                            : 'T2–T5'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Header Row 2: Hour Labels */}
              <div className="flex bg-[#f8f4ec] border-b border-[#cba858]/30">
                <div className="sticky left-0 z-30 w-[210px] sm:w-[250px] md:w-[270px] shrink-0 bg-[#f8f4ec] px-4 py-2 border-r border-[#cba858]/30 text-[10px] uppercase tracking-wider text-[#7c6a52] font-semibold flex items-center justify-between">
                  <span>{isEn ? 'Click slot to pick' : 'Bấm ô trống để chọn giờ'}</span>
                  <span>36h</span>
                </div>
                <div className="flex">
                  {timeSlots.map((slot) => {
                    const isCurrentHour =
                      nowMs >= slot.startMs && nowMs < slot.endMs;
                    const isMidnight = slot.timeStr === '00:00';
                    const isInSelectedTime =
                      slot.startMs < endAt.getTime() &&
                      slot.endMs > startAt.getTime();
                    return (
                      <div
                        key={slot.index}
                        style={{ width: `${colWidthPx}px` }}
                        className={`shrink-0 py-2 text-center text-[11px] font-semibold border-r relative select-none ${
                          isMidnight
                            ? 'border-l-2 border-l-[#cba858] border-r-[#cba858]/20'
                            : 'border-r-[#cba858]/15'
                        } ${
                          isInSelectedTime
                            ? 'bg-[#cba858]/20 text-[#171310]'
                            : slot.dateStr > selectedDate
                              ? 'bg-[#f2ebe0] text-[#5e4f3e]'
                              : 'text-[#4a3e31]'
                        }`}
                      >
                        {slot.timeStr}
                        {isCurrentHour && (
                          <span
                            title={isEn ? 'Current time (VN)' : 'Giờ hiện tại (VN)'}
                            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-2 h-1 rounded-t-full bg-[#cba858]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Room Rows */}
              <div className="divide-y divide-[#cba858]/20">
                {rooms.map((room) => {
                  const isFocused = focusedRoom?.id === room.id;
                  const collision = roomCollisions.get(room.id) ?? null;
                  const isFreeForWholeRange = collision === null;
                  const bufMin = getEffectiveBufferMinutes(room, settings);
                  const minPrice = roomMinPrices.get(room.id) ?? room.price;
                  const roomName =
                    isEn && room.nameEn ? room.nameEn : room.name;
                  const propName =
                    isEn && room.property.nameEn
                      ? room.property.nameEn
                      : room.property.name;
                  const roomHint =
                    inlineRoomHint?.roomId === room.id
                      ? inlineRoomHint.message
                      : null;

                  return (
                    <div
                      key={room.id}
                      className={`flex transition-colors ${
                        isFocused
                          ? 'bg-[#cba858]/[0.06]'
                          : 'bg-white hover:bg-[#FDFBF7]'
                      }`}
                    >
                      {/* Sticky Left Room Column */}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRoomId(room.id);
                          setClickPhase('idle');
                          setInlineRoomHint(null);
                        }}
                        className={`sticky left-0 z-20 w-[210px] sm:w-[250px] md:w-[270px] shrink-0 text-left px-3 py-3 border-r transition-colors cursor-pointer flex items-start gap-2.5 ${
                          isFocused
                            ? 'bg-[#fcf6e8] border-r-[#cba858] shadow-[2px_0_8px_rgba(23,19,16,0.06)]'
                            : 'bg-white border-r-[#cba858]/25 hover:bg-[#FDFBF7] shadow-[2px_0_6px_rgba(23,19,16,0.03)]'
                        }`}
                      >
                        <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-sm overflow-hidden shrink-0 border border-[#cba858]/30 bg-stone-100">
                          <Image
                            src={room.images[0] || '/images/hero-1.jpg'}
                            alt={roomName}
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <h3 className="font-heading text-xs sm:text-sm font-bold text-[#171310] truncate">
                              {roomName}
                            </h3>
                            {isFocused && (
                              <span className="w-2 h-2 rounded-full bg-[#cba858] shrink-0" />
                            )}
                          </div>
                          <p className="text-[10px] text-[#7a6a58] truncate">
                            {propName} • {room.capacity}{' '}
                            {isEn ? 'guests' : 'khách'}
                            {room.area ? ` • ${room.area}` : ''}
                          </p>

                          {/* Phòng 501 compact price badge + status pill */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-[2px] bg-[#171310] text-[#e6c88a] border border-[#cba858]/40 text-[10px] font-semibold tracking-wide">
                              {isEn ? 'From ' : 'Từ '}
                              {formatCompactMoney(minPrice, isEn)}
                            </span>

                            {isFreeForWholeRange ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-[2px]">
                                <Check size={10} />
                                {isEn ? 'Free' : 'Trống khung này'}
                              </span>
                            ) : (
                              <span
                                title={collision.detail}
                                className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-[2px] truncate max-w-[125px]"
                              >
                                {collision.status === 'BLOCK' ? (
                                  <Wrench size={10} className="shrink-0" />
                                ) : (
                                  <AlertTriangle
                                    size={10}
                                    className="shrink-0"
                                  />
                                )}
                                <span className="truncate">
                                  {collision.status === 'BUFFER'
                                    ? isEn
                                      ? 'Cleaning'
                                      : 'Vướng dọn phòng'
                                    : collision.status === 'BLOCK'
                                      ? isEn
                                        ? 'Blocked'
                                        : 'Bảo trì'
                                      : collision.status === 'PAST'
                                        ? isEn
                                          ? 'Past'
                                          : 'Giờ đã qua'
                                        : isEn
                                          ? 'Busy'
                                          : 'Đã kín'}
                                </span>
                              </span>
                            )}
                          </div>

                          {roomHint && (
                            <p className="mt-1 text-[10px] text-red-700 font-medium leading-tight">
                              {roomHint}
                            </p>
                          )}
                        </div>
                      </button>

                      {/* Slot Cells */}
                      <div className="flex items-stretch">
                        {timeSlots.map((slot) => {
                          const evalRes = evaluateSlotStatus(
                            room,
                            slot,
                            nowMs,
                            bufMin,
                            isEn
                          );
                          const isOverlapSelected =
                            slot.startMs < endAt.getTime() &&
                            slot.endMs > startAt.getTime();
                          const isSolidGold =
                            evalRes.status === 'FREE' &&
                            isFocused &&
                            isFreeForWholeRange &&
                            isOverlapSelected;
                          const isSoftGold =
                            evalRes.status === 'FREE' &&
                            !isFocused &&
                            isFreeForWholeRange &&
                            isOverlapSelected;
                          const isHoverPreview =
                            clickPhase === 'picked_start' &&
                            isFocused &&
                            hoverSlotMs !== null &&
                            evalRes.status === 'FREE' &&
                            slot.startMs >= startAt.getTime() &&
                            slot.startMs <= hoverSlotMs;
                          const isCollisionOverlap =
                            isFocused &&
                            !isFreeForWholeRange &&
                            isOverlapSelected &&
                            evalRes.status === 'FREE';
                          const isMidnight = slot.timeStr === '00:00';

                          let cellClass =
                            'shrink-0 h-full min-h-[76px] border-r transition-all flex items-center justify-center relative select-none ';
                          let cellStyle: React.CSSProperties | undefined;

                          if (isMidnight) {
                            cellClass +=
                              'border-l-2 border-l-[#cba858]/60 border-r-[#cba858]/15 ';
                          } else {
                            cellClass += 'border-r-[#cba858]/15 ';
                          }

                          if (evalRes.status === 'PAST') {
                            cellClass +=
                              'bg-stone-100/90 text-stone-300 cursor-not-allowed';
                          } else if (evalRes.status === 'BLOCK') {
                            cellClass +=
                              'bg-slate-200/90 text-slate-500 cursor-not-allowed';
                          } else if (
                            evalRes.status === 'BOOKED' ||
                            evalRes.status === 'HOLD'
                          ) {
                            cellClass +=
                              'text-[#e6c88a]/80 cursor-not-allowed';
                            cellStyle = {
                              backgroundImage:
                                'repeating-linear-gradient(-45deg, #241f1b, #241f1b 4px, #352e28 4px, #352e28 8px)',
                            };
                          } else if (evalRes.status === 'BUFFER') {
                            cellClass +=
                              'text-amber-800/70 cursor-not-allowed';
                            cellStyle = {
                              backgroundImage:
                                'repeating-linear-gradient(-45deg, #fef3c7, #fef3c7 4px, #fde68a 4px, #fde68a 8px)',
                            };
                          } else if (isSolidGold) {
                            cellClass +=
                              'bg-[#cba858] text-[#171310] font-bold shadow-inner cursor-pointer hover:bg-[#be9b4c]';
                          } else if (isHoverPreview) {
                            cellClass +=
                              'bg-[#cba858]/45 text-[#171310] cursor-pointer';
                          } else if (isSoftGold) {
                            cellClass +=
                              'bg-[#cba858]/22 text-[#6e5621] cursor-pointer hover:bg-[#cba858]/40';
                          } else if (isCollisionOverlap) {
                            cellClass +=
                              'bg-red-50/80 text-red-400 cursor-pointer hover:bg-[#cba858]/20';
                          } else {
                            cellClass +=
                              'bg-[#FDFBF7]/75 text-transparent hover:bg-[#cba858]/20 hover:text-[#6e5621] cursor-pointer';
                          }

                          const slotTooltip =
                            evalRes.status === 'FREE' &&
                            clickPhase === 'picked_start' &&
                            isFocused &&
                            slot.startMs > startAt.getTime()
                              ? isEn
                                ? `Click to set check-out at ${slot.endTimeStr}`
                                : `Bấm để chọn giờ ra ${slot.endTimeStr}`
                              : evalRes.tooltip;

                          return (
                            <button
                              key={slot.index}
                              type="button"
                              disabled={evalRes.status !== 'FREE'}
                              title={slotTooltip}
                              onClick={() =>
                                handleSlotClick(room, slot, evalRes)
                              }
                              onMouseEnter={() => {
                                if (
                                  clickPhase === 'picked_start' &&
                                  isFocused &&
                                  evalRes.status === 'FREE'
                                ) {
                                  setHoverSlotMs(slot.startMs);
                                }
                              }}
                              style={{ width: `${colWidthPx}px`, ...cellStyle }}
                              className={cellClass}
                              aria-label={`${roomName} ${slot.timeStr} ${evalRes.tooltip}`}
                            >
                              {isSolidGold && <Check size={14} strokeWidth={2.6} />}
                              {isSoftGold && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#cba858]" />
                              )}
                              {evalRes.status === 'BUFFER' && (
                                <span className="text-[9px] font-bold uppercase tracking-tighter">
                                  {isEn ? 'CLN' : 'Dọn'}
                                </span>
                              )}
                              {evalRes.status === 'HOLD' && (
                                <span className="text-[9px] font-bold uppercase">
                                  {isEn ? 'Hold' : 'Giữ'}
                                </span>
                              )}
                              {evalRes.status === 'BLOCK' && (
                                <Wrench size={12} />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === LIVE AUTO-COMBO PRICE CARD + PHÒNG 501 COLLAPSIBLE PRICE SHEET === */}
      {focusedRoom && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LIVE AUTO-COMBO PRICE CARD (Desktop panel + Mobile sticky bottom bar) */}
          <div className="lg:col-span-7 fixed bottom-0 left-0 right-0 z-40 lg:static bg-[#171310] text-[#FDFBF7] border-t-2 lg:border border-[#cba858]/45 lg:rounded-sm shadow-[0_-8px_30px_rgba(23,19,16,0.35)] lg:shadow-xl">
            {/* Mobile compact toggle header */}
            <div className="lg:hidden flex items-center justify-between px-4 py-2.5 border-b border-[#cba858]/25 bg-[#1d1814]">
              <button
                type="button"
                onClick={() => setMobileSummaryExpanded((v) => !v)}
                className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
              >
                <span className="font-heading text-sm font-semibold text-[#e6c88a] truncate">
                  {isEn && focusedRoom.nameEn
                    ? focusedRoom.nameEn
                    : focusedRoom.name}
                </span>
                <span className="text-[11px] text-[#FDFBF7]/70 shrink-0">
                  • {formatVnHm(startAt)}–{formatVnHm(endAt)}
                </span>
                {mobileSummaryExpanded ? (
                  <ChevronDown size={15} className="text-[#cba858] shrink-0" />
                ) : (
                  <ChevronUp size={15} className="text-[#cba858] shrink-0" />
                )}
              </button>
              <span className="font-heading text-base font-bold text-[#e6c88a] shrink-0 ml-2">
                {activeQuote ? formatMoney(activeQuote.totalPrice, isEn) : '--'}
              </span>
            </div>

            {/* Expandable Details (always visible on lg+, toggled on mobile) */}
            <div
              className={`${
                mobileSummaryExpanded ? 'block max-h-[60vh] overflow-y-auto' : 'hidden'
              } lg:block p-4 md:p-6 space-y-4`}
            >
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#cba858]/25 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-[#cba858] font-semibold mb-1">
                    <span>◆</span>
                    <span>
                      {isEn
                        ? 'Auto-Optimal Combo Quote'
                        : 'Báo giá tự động tối ưu Combo'}
                    </span>
                  </div>
                  <h2 className="font-heading text-xl md:text-2xl text-[#FDFBF7]">
                    {isEn && focusedRoom.nameEn
                      ? focusedRoom.nameEn
                      : focusedRoom.name}
                  </h2>
                  <p className="text-xs text-[#FDFBF7]/70 mt-0.5">
                    {isEn && focusedRoom.property.nameEn
                      ? focusedRoom.property.nameEn
                      : focusedRoom.property.name}{' '}
                    • {formatVietnamDateTime(startAt, locale)} →{' '}
                    {formatVietnamDateTime(endAt, locale)} (
                    {formatDurationHuman(
                      activeQuote?.durationMinutes ??
                        Math.max(
                          0,
                          Math.round(
                            (endAt.getTime() - startAt.getTime()) / 60_000
                          )
                        ),
                      isEn
                    )}
                    )
                  </p>
                </div>

                {/* Weekday / Weekend Badge */}
                <div className="flex flex-wrap gap-1.5">
                  {activeQuote &&
                    (() => {
                      const hasWd = activeQuote.segments.some(
                        (s) => !s.isWeekend
                      );
                      const hasWe = activeQuote.segments.some(
                        (s) => s.isWeekend
                      );
                      return (
                        <>
                          {hasWd && (
                            <span className="px-2.5 py-1 rounded-sm text-[10px] font-semibold uppercase tracking-wider bg-[#26201b] text-[#e6c88a] border border-[#cba858]/35">
                              {isEn ? 'Mon–Thu' : 'Thứ 2–Thứ 5'}
                            </span>
                          )}
                          {hasWe && (
                            <span className="px-2.5 py-1 rounded-sm text-[10px] font-semibold uppercase tracking-wider bg-[#cba858]/20 text-[#f3d89b] border border-[#cba858]/60">
                              {isEn ? 'Fri–Sun (Weekend)' : 'Thứ 6–Chủ Nhật'}
                            </span>
                          )}
                        </>
                      );
                    })()}
                </div>
              </div>

              {/* Collision Warning */}
              {focusedCollision && (
                <div className="bg-red-950/60 border border-red-400/50 text-red-100 rounded-sm px-3.5 py-2.5 text-xs flex items-start gap-2">
                  <AlertTriangle
                    size={15}
                    className="text-red-300 shrink-0 mt-0.5"
                  />
                  <div>
                    <p className="font-semibold">
                      {isEn
                        ? 'This room is unavailable for the selected time range'
                        : 'Phòng này không trống trọn khung giờ bạn chọn'}
                    </p>
                    <p className="text-red-200/90 mt-0.5">
                      {focusedCollision.detail}.{' '}
                      {isEn
                        ? 'Pick another room highlighted in gold or adjust your hours.'
                        : 'Hãy chọn phòng khác đang sáng màu vàng hoặc điều chỉnh lại khung giờ.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Matched Combo Segments */}
              {activeQuote && (
                <div className="space-y-2">
                  <p className="text-[11px] uppercase tracking-wider text-[#e6c88a]/80 font-semibold">
                    {isEn ? 'Matched Pricing Breakdown' : 'Chi tiết gói áp dụng'}
                  </p>
                  <div className="divide-y divide-[#cba858]/15 border border-[#cba858]/25 rounded-sm bg-[#1e1915]">
                    {activeQuote.segments.map((seg, idx) => (
                      <div
                        key={`${seg.startAt}-${idx}`}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#FDFBF7]">
                              {isEn ? seg.labelEn : seg.label}
                            </span>
                            {seg.specialRuleName && (
                              <span className="px-1.5 py-0.5 text-[10px] rounded-[2px] bg-amber-500/20 text-amber-200 border border-amber-400/40 font-semibold">
                                {seg.specialRuleName} ×{seg.specialMultiplier}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#FDFBF7]/65 mt-0.5">
                            {formatVnHm(seg.startAt)}–{formatVnHm(seg.endAt)}
                            {' • '}
                            {seg.isWeekend
                              ? isEn
                                ? 'Fri–Sun'
                                : 'Thứ 6–CN'
                              : isEn
                                ? 'Mon–Thu'
                                : 'Thứ 2–T5'}
                          </p>
                        </div>
                        <span className="font-semibold text-[#e6c88a] whitespace-nowrap">
                          {formatMoney(seg.price, isEn)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Savings Badge */}
                  {activeQuote.savingsVsHourly > 0 && (
                    <div className="flex items-center justify-between gap-2 bg-emerald-950/45 border border-emerald-500/35 rounded-sm px-3.5 py-2 text-xs text-emerald-200">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Sparkles size={13} className="text-emerald-300" />
                        {isEn
                          ? `You save ${formatMoney(activeQuote.savingsVsHourly, true)} vs hourly rate`
                          : `Tiết kiệm ${formatMoney(activeQuote.savingsVsHourly, false)} so với thuê lẻ`}
                      </span>
                      <span className="line-through text-emerald-200/60 text-[11px]">
                        {formatMoney(activeQuote.hourlyBaselinePrice, isEn)}
                      </span>
                    </div>
                  )}

                  {/* Smart Tips from DP Engine */}
                  {activeQuote.smartTips.length > 0 && (
                    <div className="space-y-1.5">
                      {activeQuote.smartTips.map((tip, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-2 bg-[#cba858]/12 border border-[#cba858]/40 rounded-sm px-3.5 py-2.5 text-xs text-[#f5dfa9]"
                        >
                          <Sparkles
                            size={14}
                            className="text-[#cba858] shrink-0 mt-0.5"
                          />
                          <span>{isEn ? tip.messageEn : tip.message}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Total Line */}
                  <div className="pt-3 border-t border-[#cba858]/30 flex items-baseline justify-between">
                    <span className="text-xs uppercase tracking-[0.16em] text-[#FDFBF7]/75 font-semibold">
                      {isEn ? 'Estimated Total' : 'Tổng thanh toán'}
                    </span>
                    <span className="font-heading text-2xl md:text-3xl font-bold text-[#e6c88a]">
                      {formatMoney(activeQuote.totalPrice, isEn)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons Footer (always visible on mobile & desktop) */}
            <div className="px-4 py-3 md:px-6 md:pb-6 lg:pt-0 flex flex-col sm:flex-row gap-2.5">
              {canProceedToCheckout ? (
                <Link
                  href={checkoutHref}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[#cba858] hover:bg-[#d9b86c] text-[#171310] text-xs md:text-sm font-bold uppercase tracking-[0.14em] rounded-sm shadow-md transition-colors"
                >
                  <span>
                    {isEn ? 'BOOK THIS TIME SLOT' : 'ĐẶT KHUNG GIỜ NÀY'}
                  </span>
                  <ArrowRight size={16} />
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[#3a322a] text-[#9b8f82] text-xs md:text-sm font-bold uppercase tracking-[0.14em] rounded-sm cursor-not-allowed"
                >
                  <span>
                    {isEn ? 'SELECT AN AVAILABLE SLOT' : 'CHỌN KHUNG GIỜ TRỐNG'}
                  </span>
                </button>
              )}

              <a
                href={zaloHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-3.5 border border-[#cba858]/45 text-[#e6c88a] hover:bg-[#cba858]/15 text-xs font-semibold uppercase tracking-wider rounded-sm transition-colors whitespace-nowrap"
              >
                <MessageCircle size={15} />
                <span>{isEn ? 'Ask Zalo' : 'Hỏi Zalo phòng này'}</span>
              </a>
            </div>
          </div>

          {/* === COLLAPSIBLE "BẢNG GIÁ CHUẨN" CARD (Phòng 501 Dark-Gold Style) === */}
          <div className="lg:col-span-5 bg-[#171310] text-[#FDFBF7] border border-[#cba858]/40 rounded-sm shadow-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setPriceSheetOpen((o) => !o)}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#1f1a15] transition-colors cursor-pointer"
            >
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] text-[#cba858] font-semibold">
                  ◆ 23 RESIDENCE • {isEn ? 'PRICE SHEET' : 'BẢNG GIÁ CHUẨN'}
                </p>
                <h3 className="font-heading text-lg text-[#e6c88a] mt-0.5">
                  {isEn && focusedRoom.nameEn
                    ? focusedRoom.nameEn
                    : focusedRoom.name}
                </h3>
                <p className="text-[11px] text-[#FDFBF7]/65">
                  {isEn && focusedRoom.property.nameEn
                    ? focusedRoom.property.nameEn
                    : focusedRoom.property.name}
                  {focusedRoom.area ? ` • ${focusedRoom.area}` : ''}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#cba858]/40 text-[11px] font-semibold text-[#e6c88a] shrink-0">
                {priceSheetOpen
                  ? isEn
                    ? 'Hide'
                    : 'Thu gọn'
                  : isEn
                    ? 'View Sheet'
                    : 'Xem bảng giá'}
                {priceSheetOpen ? (
                  <ChevronUp size={14} />
                ) : (
                  <ChevronDown size={14} />
                )}
              </span>
            </button>

            {priceSheetOpen && (
              <div className="px-5 pb-5 border-t border-[#cba858]/25">
                <div className="mt-4 border border-[#cba858]/35 rounded-sm overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[#231d17] text-[#e6c88a] border-b border-[#cba858]/35">
                        <th className="text-left px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px]">
                          {isEn ? 'Service' : 'Dịch vụ'}
                        </th>
                        <th className="text-right px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px]">
                          {isEn ? 'Mon – Thu' : 'Thứ 2 – Thứ 5'}
                        </th>
                        <th className="text-right px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px]">
                          {isEn ? 'Fri – Sun' : 'Thứ 6 – CN'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#cba858]/20">
                      {activeCombos.map((combo) => {
                        const wdPrice = resolveComboBasePrice(
                          combo,
                          focusedRoom,
                          false,
                          overrides
                        );
                        const wePrice = resolveComboBasePrice(
                          combo,
                          focusedRoom,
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
                            onClick={() => handleApplyPreset(combo)}
                            className="hover:bg-[#cba858]/10 transition-colors cursor-pointer"
                            title={
                              isEn
                                ? 'Click to apply this package'
                                : 'Bấm để áp dụng gói này'
                            }
                          >
                            <td className="px-3 py-2.5">
                              <span className="font-semibold text-[#FDFBF7] block">
                                {label}
                              </span>
                              {sub && (
                                <span className="text-[10px] text-[#FDFBF7]/55">
                                  {sub}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-[#e6c88a] whitespace-nowrap">
                              {formatMoney(wdPrice, isEn)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-[#f3d89b] whitespace-nowrap">
                              {formatMoney(wePrice, isEn)}
                            </td>
                          </tr>
                        );
                      })}

                      {/* Extra hourly rate row */}
                      <tr className="bg-[#1d1813]">
                        <td className="px-3 py-2.5">
                          <span className="font-medium text-[#FDFBF7]/85 block">
                            {isEn ? 'Extra Hour' : 'Giờ lẻ / Phụ trội'}
                          </span>
                          <span className="text-[10px] text-[#FDFBF7]/50">
                            {isEn ? 'Per hour' : 'Mỗi giờ thêm'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-[#e6c88a]/90 whitespace-nowrap">
                          {formatMoney(
                            getHourlyUnitPrice(focusedRoom, false, {
                              hourlyOvertimeRate: settings.hourlyOvertimeRate,
                            }),
                            isEn
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-[#f3d89b]/90 whitespace-nowrap">
                          {formatMoney(
                            getHourlyUnitPrice(focusedRoom, true, {
                              hourlyOvertimeRate: settings.hourlyOvertimeRate,
                            }),
                            isEn
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Room specs footnote */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#FDFBF7]/60">
                  <span className="inline-flex items-center gap-1">
                    <Users size={12} className="text-[#cba858]" />
                    {isEn ? 'Max' : 'Tối đa'} {focusedRoom.capacity}{' '}
                    {isEn ? 'guests' : 'khách'}
                  </span>
                  {focusedRoom.area && (
                    <span className="inline-flex items-center gap-1">
                      <Maximize size={12} className="text-[#cba858]" />
                      {focusedRoom.area}
                    </span>
                  )}
                  <span>
                    {isEn
                      ? 'Click any row to apply combo'
                      : 'Bấm vào dòng để chọn nhanh gói'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
