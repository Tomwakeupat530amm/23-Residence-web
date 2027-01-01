import {
  addDaysToDateStr,
  isHoldExpired,
  parseVietnamDateTime,
} from './booking';
import {
  DEFAULT_WEEKEND_DAYS,
  isWeekendDay,
  resolveComboBasePrice,
  type ComboDefinition,
  type RoomComboOverride,
  type RoomForQuote,
  type SpecialDateRuleInput,
} from './combo-engine';
import type {
  CalendarBranchCount,
  CalendarDaySummary,
} from './search-ui-types';

export const MONTH_PARAM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const DEFAULT_DAILY_COMBO: ComboDefinition = {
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
};

export interface CalendarRoomBookingInput {
  checkIn: Date | string;
  checkOut: Date | string;
  status?: string;
  expiresAt?: Date | string | null;
}

export interface CalendarRoomBlockInput {
  startAt: Date | string;
  endAt: Date | string;
}

export interface CalendarRoomInput extends RoomForQuote {
  propertyName: string;
  cleaningBufferMinutes?: number | null;
  overrides?: RoomComboOverride[];
  bookings?: CalendarRoomBookingInput[];
  blocks?: CalendarRoomBlockInput[];
}

export interface CalendarWindowRange {
  firstDateStr: string;
  endExclusiveDateStr: string;
  dates: string[];
}

export interface NearestAvailableRange {
  checkIn: string; // "YYYY-MM-DD"
  checkOut: string; // "YYYY-MM-DD"
  nights: number;
  freeRoomIds: string[];
  estimatedTotal: number | null;
  offsetDays: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toTimestampMs(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/**
 * Build all calendar date strings ("YYYY-MM-DD") spanning `months` (clamped 1..3)
 * starting from `startMonth` ("YYYY-MM").
 */
export function buildCalendarMonthDates(
  startMonth: string,
  months: number
): CalendarWindowRange {
  if (!MONTH_PARAM_REGEX.test(startMonth)) {
    throw new Error('INVALID_MONTH');
  }
  const clampedMonths = Math.min(3, Math.max(1, Math.round(months)));
  const [year, month] = startMonth.split('-').map(Number);

  const firstDateStr = `${year}-${pad2(month)}-01`;
  const endExclusiveDateStr = new Date(
    Date.UTC(year, month - 1 + clampedMonths, 1)
  )
    .toISOString()
    .slice(0, 10);

  const dates: string[] = [];
  let cursor = firstDateStr;
  while (cursor < endExclusiveDateStr) {
    dates.push(cursor);
    cursor = addDaysToDateStr(cursor, 1);
  }

  return { firstDateStr, endExclusiveDateStr, dates };
}

function getApplicableSpecialRule(
  date: Date,
  room: RoomForQuote,
  rules: SpecialDateRuleInput[]
): SpecialDateRuleInput | null {
  const ts = date.getTime();
  for (const r of rules) {
    if (r.isActive === false) continue;
    if (r.roomId && r.roomId !== room.id) continue;
    if (r.propertyId && r.propertyId !== room.propertyId) continue;
    if (r.roomType && r.roomType !== room.roomType) continue;
    const startMs = toTimestampMs(r.startDate);
    const endMs = toTimestampMs(r.endDate);
    if (ts >= startMs && ts <= endMs) {
      return r;
    }
  }
  return null;
}

function isBlockingBooking(
  booking: CalendarRoomBookingInput,
  now: Date
): boolean {
  if (booking.status === 'CANCELLED' || booking.status === 'NO_SHOW') {
    return false;
  }
  if (
    booking.status === 'PENDING' &&
    isHoldExpired({ status: booking.status, expiresAt: booking.expiresAt }, now)
  ) {
    return false;
  }
  return true;
}

/**
 * Pure computation of per-date DAILY availability & lowest daily price across rooms.
 * Uses Vietnam timezone (14:00 check-in -> next day 11:00 check-out) and respects
 * cleaning buffer, active bookings, unexpired PENDING holds, RoomBlock, RoomPricingOverride,
 * weekendDays, and SpecialDateRule.
 */
export function computeCalendarAvailability(params: {
  startMonth: string;
  months: number;
  todayStr: string;
  now?: Date;
  weekendDays?: number[];
  defaultCleaningBufferMinutes?: number;
  dailyCombo?: ComboDefinition | null;
  specialDateRules?: SpecialDateRuleInput[];
  rooms: CalendarRoomInput[];
}): {
  dates: Record<string, CalendarDaySummary>;
  branchCounts: Record<string, CalendarBranchCount>;
} {
  const {
    startMonth,
    months,
    todayStr,
    now = new Date(),
    weekendDays = DEFAULT_WEEKEND_DAYS,
    defaultCleaningBufferMinutes = 60,
    specialDateRules = [],
    rooms,
  } = params;

  const activeWeekendDays =
    weekendDays.length > 0 ? weekendDays : DEFAULT_WEEKEND_DAYS;
  const dailyCombo = params.dailyCombo ?? DEFAULT_DAILY_COMBO;
  const { dates: dateList } = buildCalendarMonthDates(startMonth, months);

  const branchCounts: Record<string, CalendarBranchCount> = {};
  const preparedRooms = rooms.map((room) => {
    if (!branchCounts[room.propertyId]) {
      branchCounts[room.propertyId] = {
        name: room.propertyName,
        totalRooms: 0,
      };
    }
    branchCounts[room.propertyId].totalRooms += 1;

    const bufferMinutes = Math.max(
      0,
      room.cleaningBufferMinutes ?? defaultCleaningBufferMinutes
    );
    const bufferMs = bufferMinutes * 60_000;

    const busyIntervals: { startMs: number; endMs: number }[] = [];
    for (const b of room.bookings ?? []) {
      if (!isBlockingBooking(b, now)) continue;
      busyIntervals.push({
        startMs: toTimestampMs(b.checkIn),
        endMs: toTimestampMs(b.checkOut),
      });
    }
    for (const blk of room.blocks ?? []) {
      busyIntervals.push({
        startMs: toTimestampMs(blk.startAt),
        endMs: toTimestampMs(blk.endAt),
      });
    }

    return {
      room,
      bufferMs,
      overrides: room.overrides ?? [],
      busyIntervals,
    };
  });

  const totalRooms = preparedRooms.length;
  const dates: Record<string, CalendarDaySummary> = {};

  for (const dateStr of dateList) {
    const isPast = dateStr < todayStr;
    const checkIn = parseVietnamDateTime(dateStr, '14:00');
    const nextDateStr = addDaysToDateStr(dateStr, 1);
    const checkOut = parseVietnamDateTime(nextDateStr, '11:00');
    const checkInMs = checkIn.getTime();
    const checkOutMs = checkOut.getTime();
    const isWeekend = isWeekendDay(checkIn, activeWeekendDays);

    if (isPast) {
      dates[dateStr] = {
        availableRoomCount: 0,
        totalRooms,
        minDailyPrice: null,
        isWeekend,
        isPast: true,
        freeRoomIds: [],
      };
      continue;
    }

    const freeRoomIds: string[] = [];
    let minDailyPrice: number | null = null;

    for (const entry of preparedRooms) {
      const bufferedStartMs = checkInMs - entry.bufferMs;
      const bufferedEndMs = checkOutMs + entry.bufferMs;

      const hasConflict = entry.busyIntervals.some(
        (interval) =>
          interval.startMs < bufferedEndMs && interval.endMs > bufferedStartMs
      );
      if (hasConflict) continue;

      freeRoomIds.push(entry.room.id);

      const basePrice = resolveComboBasePrice(
        dailyCombo,
        entry.room,
        isWeekend,
        entry.overrides
      );
      const rule = getApplicableSpecialRule(
        checkIn,
        entry.room,
        specialDateRules
      );
      const effectivePrice = Math.round(
        basePrice * (rule ? rule.multiplier : 1.0)
      );

      if (minDailyPrice === null || effectivePrice < minDailyPrice) {
        minDailyPrice = effectivePrice;
      }
    }

    dates[dateStr] = {
      availableRoomCount: freeRoomIds.length,
      totalRooms,
      minDailyPrice,
      isWeekend,
      isPast: false,
      freeRoomIds,
    };
  }

  return { dates, branchCounts };
}

/**
 * Find the nearest date range of `nights` consecutive nights where at least one room
 * is continuously available across every night (without changing rooms).
 */
export function findNearestAvailableRange(params: {
  dates: Record<string, CalendarDaySummary>;
  desiredCheckIn: string;
  nights: number;
  maxSearchDays?: number;
}): NearestAvailableRange | null {
  const { dates, desiredCheckIn, maxSearchDays = 30 } = params;
  const nights = Math.max(1, Math.floor(params.nights));

  const evaluateStart = (
    startStr: string,
    offsetDays: number
  ): NearestAvailableRange | null => {
    let commonRoomIds: Set<string> | null = null;
    let estimatedTotal = 0;
    let hasAllPrices = true;

    for (let i = 0; i < nights; i++) {
      const dayStr = i === 0 ? startStr : addDaysToDateStr(startStr, i);
      const summary = dates[dayStr];
      if (!summary || summary.isPast || summary.freeRoomIds.length === 0) {
        return null;
      }

      if (commonRoomIds === null) {
        commonRoomIds = new Set(summary.freeRoomIds);
      } else {
        const nextSet = new Set<string>();
        for (const id of summary.freeRoomIds) {
          if (commonRoomIds.has(id)) nextSet.add(id);
        }
        commonRoomIds = nextSet;
        if (commonRoomIds.size === 0) return null;
      }

      if (typeof summary.minDailyPrice === 'number') {
        estimatedTotal += summary.minDailyPrice;
      } else {
        hasAllPrices = false;
      }
    }

    if (!commonRoomIds || commonRoomIds.size === 0) {
      return null;
    }

    return {
      checkIn: startStr,
      checkOut: addDaysToDateStr(startStr, nights),
      nights,
      freeRoomIds: Array.from(commonRoomIds),
      estimatedTotal: hasAllPrices ? estimatedTotal : null,
      offsetDays,
    };
  };

  const direct = evaluateStart(desiredCheckIn, 0);
  if (direct) return direct;

  const limit = Math.max(1, Math.floor(maxSearchDays));
  for (let delta = 1; delta <= limit; delta++) {
    const forward = evaluateStart(
      addDaysToDateStr(desiredCheckIn, delta),
      delta
    );
    if (forward) return forward;

    const backward = evaluateStart(
      addDaysToDateStr(desiredCheckIn, -delta),
      -delta
    );
    if (backward) return backward;
  }

  return null;
}
