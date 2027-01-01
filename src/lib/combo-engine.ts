import {
  addDaysToDateStr,
  getVietnamDateParts,
  parseVietnamDateTime,
} from './booking';

export interface ComboDefinition {
  id: string;
  code: string;
  name: string;
  nameEn?: string | null;
  kind: string; // 'FIXED_DURATION' | 'FIXED_WINDOW'
  durationMinutes?: number | null;
  startTime?: string | null; // "11:00"
  endTime?: string | null; // "20:00"
  crossDay?: boolean;
  weekdayMultiplier?: number | null;
  weekendMultiplier?: number | null;
  defaultWeekdayPrice?: number | null;
  defaultWeekendPrice?: number | null;
  propertyId?: string | null;
  roomType?: string | null;
  roomId?: string | null;
  dayMask?: number[]; // empty = all days
  allowCombine?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

export interface RoomComboOverride {
  roomId: string;
  comboId: string;
  weekdayPrice: number;
  weekendPrice: number;
}

export interface SpecialDateRuleInput {
  id: string;
  name: string;
  startDate: Date | string;
  endDate: Date | string;
  multiplier: number;
  fixedOverridePrice?: number | null;
  propertyId?: string | null;
  roomType?: string | null;
  roomId?: string | null;
  isActive?: boolean;
}

export interface RoomForQuote {
  id: string;
  propertyId: string;
  roomType: string;
  price: number;
  price2h?: number | null;
  price4h?: number | null;
  priceDaytime?: number | null;
  priceOvernight?: number | null;
  weekendMultiplier?: number | null;
  hourlyRate?: number | null;
  weekendHourlyRate?: number | null;
}

export const DEFAULT_EXTRA_HOUR_PRICE = 80000;

export interface QuoteSettings {
  slotStepMinutes?: number;
  weekendDays?: number[]; // default [5, 6, 0] (Fri-Sun)
  hourlyOvertimeRate?: number; // legacy fallback (unused when extraHourPrice is set)
  extraHourPrice?: number; // fixed price per extra hour (default 80,000 VND)
  losDiscount3NightsPct?: number; // 0..50, default 0
  losDiscount7NightsPct?: number; // 0..50, default 0
}

export interface LosDiscountResult {
  minNights: number; // 0 | 3 | 7
  pct: number; // 0..50
  /** Exact rounded VND integer: Math.round((subtotal * pct) / 100), clamped to [0, subtotal]. */
  amount: number;
  label: string | null; // e.g. "Ở từ 3 đêm (-5%)" or "Ở từ 7 đêm (-10%)"
}

export interface NightlyBreakdownItem {
  dateStr: string; // "YYYY-MM-DD" (check-in date of that night, VN time)
  isWeekend: boolean;
  price: number;
  comboName: string;
}

export interface NightlyBreakdownSummary {
  totalNights: number;
  weekdayCount: number;
  weekendCount: number;
  weekdayTotal: number;
  weekendTotal: number;
  total: number;
  avgPerNight: number;
  summaryText: string;
  summaryTextEn: string;
}

export interface ComboSegment {
  type: 'COMBO' | 'HOURLY';
  comboId?: string;
  comboCode?: string;
  label: string;
  labelEn: string;
  startAt: string; // ISO
  endAt: string; // ISO
  displayStart: string;
  displayEnd: string;
  anchorDateStr?: string; // "YYYY-MM-DD" VN check-in date for fixed-window combos
  isWeekend: boolean;
  basePrice: number;
  specialMultiplier: number;
  specialRuleName?: string;
  price: number;
}

export interface QuoteResult {
  roomId: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  segments: ComboSegment[];
  subtotal: number;
  specialSurcharge: number;
  subtotalBeforeDiscount?: number;
  losDiscount?: LosDiscountResult;
  nightlyBreakdown?: NightlyBreakdownItem[];
  nightCount?: number;
  totalPrice: number;
  hourlyBaselinePrice: number;
  savingsVsHourly: number;
  primaryLabel: string;
  primaryComboCode: string;
  smartTips: {
    message: string;
    messageEn: string;
    saving: number;
  }[];
}

export type StayQuote = QuoteResult;

export const DEFAULT_WEEKEND_DAYS = [5, 6, 0]; // Thứ 6, Thứ 7, Chủ Nhật

function clampLosPct(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(50, Math.max(0, value));
}

function formatPctNumber(pct: number): string {
  return Number.isInteger(pct) ? String(pct) : String(Number(pct.toFixed(2)));
}

/**
 * Compute Length-of-Stay (LOS) discount for multi-night stays.
 * Formula: amount = Math.min(subtotal, Math.round((subtotal * pct) / 100)).
 * Always picks the highest active eligible discount % so guests are never penalized for staying longer.
 */
export function computeLosDiscount(input: {
  nights: number;
  subtotal: number;
  losDiscount3NightsPct?: number;
  losDiscount7NightsPct?: number;
}): LosDiscountResult {
  const nights = Number.isFinite(input.nights)
    ? Math.max(0, Math.floor(input.nights))
    : 0;
  const subtotal = Number.isFinite(input.subtotal)
    ? Math.max(0, Math.round(input.subtotal))
    : 0;

  if (subtotal <= 0 || nights < 3) {
    return { minNights: 0, pct: 0, amount: 0, label: null };
  }

  const pct3 = clampLosPct(input.losDiscount3NightsPct);
  const pct7 = clampLosPct(input.losDiscount7NightsPct);

  let minNights = 0;
  let pct = 0;

  if (nights >= 7 && pct7 > 0 && pct7 >= pct3) {
    minNights = 7;
    pct = pct7;
  } else if (nights >= 3 && pct3 > 0) {
    minNights = 3;
    pct = pct3;
  } else if (nights >= 7 && pct7 > 0) {
    minNights = 7;
    pct = pct7;
  }

  if (pct <= 0 || minNights === 0) {
    return { minNights: 0, pct: 0, amount: 0, label: null };
  }

  const amount = Math.min(subtotal, Math.max(0, Math.round((subtotal * pct) / 100)));
  return {
    minNights,
    pct,
    amount,
    label: `Ở từ ${minNights} đêm (-${formatPctNumber(pct)}%)`,
  };
}

function formatVndCompact(amount: number, locale: 'vi' | 'en' = 'vi'): string {
  const rounded = Math.round(amount);
  return `${rounded.toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN')}₫`;
}

/**
 * Group a list of per-night items into weekday (Mon-Thu) and weekend (Fri-Sun) totals
 * with human-friendly Vietnamese & English summary strings.
 */
export function summarizeNightlyBreakdown(
  items: NightlyBreakdownItem[]
): NightlyBreakdownSummary {
  if (!items || items.length === 0) {
    return {
      totalNights: 0,
      weekdayCount: 0,
      weekendCount: 0,
      weekdayTotal: 0,
      weekendTotal: 0,
      total: 0,
      avgPerNight: 0,
      summaryText: '',
      summaryTextEn: '',
    };
  }

  let weekdayCount = 0;
  let weekendCount = 0;
  let weekdayTotal = 0;
  let weekendTotal = 0;

  for (const item of items) {
    const price = Number.isFinite(item.price) ? Math.round(item.price) : 0;
    if (item.isWeekend) {
      weekendCount += 1;
      weekendTotal += price;
    } else {
      weekdayCount += 1;
      weekdayTotal += price;
    }
  }

  const totalNights = weekdayCount + weekendCount;
  const total = weekdayTotal + weekendTotal;
  const avgPerNight = totalNights > 0 ? Math.round(total / totalNights) : 0;

  const viParts: string[] = [];
  const enParts: string[] = [];

  if (weekdayCount > 0) {
    const unitWeekday = Math.round(weekdayTotal / weekdayCount);
    viParts.push(
      `${weekdayCount} đêm T2–T5 (${formatVndCompact(unitWeekday, 'vi')})`
    );
    enParts.push(
      `${weekdayCount} weekday ${weekdayCount > 1 ? 'nights' : 'night'} (${formatVndCompact(unitWeekday, 'en')})`
    );
  }

  if (weekendCount > 0) {
    const unitWeekend = Math.round(weekendTotal / weekendCount);
    viParts.push(
      `${weekendCount} đêm T6–CN (${formatVndCompact(unitWeekend, 'vi')})`
    );
    enParts.push(
      `${weekendCount} weekend ${weekendCount > 1 ? 'nights' : 'night'} (${formatVndCompact(unitWeekend, 'en')})`
    );
  }

  return {
    totalNights,
    weekdayCount,
    weekendCount,
    weekdayTotal,
    weekendTotal,
    total,
    avgPerNight,
    summaryText: viParts.join(' + '),
    summaryTextEn: enParts.join(' + '),
  };
}

function fmtParts(date: Date): { dateStr: string; timeStr: string; dayOfWeek: number } {
  const p = getVietnamDateParts(date);
  return {
    dateStr: p.dateStr,
    timeStr: `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`,
    dayOfWeek: p.dayOfWeek,
  };
}

function comboAppliesToRoom(combo: ComboDefinition, room: RoomForQuote): boolean {
  if (combo.isActive === false) return false;
  if (combo.roomId && combo.roomId !== room.id) return false;
  if (combo.propertyId && combo.propertyId !== room.propertyId) return false;
  if (combo.roomType && combo.roomType !== room.roomType) return false;
  return true;
}

function comboAppliesToDay(combo: ComboDefinition, dayOfWeek: number): boolean {
  if (!combo.dayMask || combo.dayMask.length === 0) return true;
  return combo.dayMask.includes(dayOfWeek);
}

export function isWeekendDay(
  date: Date,
  weekendDays: number[] = DEFAULT_WEEKEND_DAYS
): boolean {
  const dow = getVietnamDateParts(date).dayOfWeek;
  return weekendDays.includes(dow);
}

function getSpecialRule(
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
    const s = r.startDate instanceof Date ? r.startDate.getTime() : new Date(r.startDate).getTime();
    const e = r.endDate instanceof Date ? r.endDate.getTime() : new Date(r.endDate).getTime();
    if (ts >= s && ts <= e) return r;
  }
  return null;
}

export function resolveComboBasePrice(
  combo: ComboDefinition,
  room: RoomForQuote,
  isWeekend: boolean,
  overrides: RoomComboOverride[]
): number {
  const override = overrides.find(
    (o) => o.roomId === room.id && o.comboId === combo.id
  );
  if (override) {
    return Math.round(isWeekend ? override.weekendPrice : override.weekdayPrice);
  }

  // Legacy room price fields fallback
  const wkMult = room.weekendMultiplier && room.weekendMultiplier > 1 ? room.weekendMultiplier : 1.0;
  if (combo.code === '2_HOURS' && room.price2h) {
    return Math.round(isWeekend ? room.price2h * wkMult : room.price2h);
  }
  if (combo.code === '4_HOURS' && room.price4h) {
    return Math.round(isWeekend ? room.price4h * wkMult : room.price4h);
  }
  if (combo.code === 'DAYTIME' && room.priceDaytime) {
    return Math.round(isWeekend ? room.priceDaytime * wkMult : room.priceDaytime);
  }
  if (combo.code === 'OVERNIGHT' && room.priceOvernight) {
    return Math.round(isWeekend ? room.priceOvernight * wkMult : room.priceOvernight);
  }

  const def = isWeekend ? combo.defaultWeekendPrice : combo.defaultWeekdayPrice;
  if (def && def > 0) return Math.round(def);

  const mult = isWeekend ? combo.weekendMultiplier : combo.weekdayMultiplier;
  if (mult && mult > 0) return Math.round(room.price * mult);

  return Math.round(isWeekend ? room.price * wkMult : room.price);
}

export function getHourlyUnitPrice(
  room: RoomForQuote,
  isWeekend: boolean,
  settings?: QuoteSettings
): number {
  if (isWeekend && room.weekendHourlyRate && room.weekendHourlyRate > 0) {
    return Math.round(room.weekendHourlyRate);
  }
  if (!isWeekend && room.hourlyRate && room.hourlyRate > 0) {
    return Math.round(room.hourlyRate);
  }
  if (room.hourlyRate && room.hourlyRate > 0) {
    const wkMult = room.weekendMultiplier && room.weekendMultiplier > 1 ? room.weekendMultiplier : 1.15;
    return Math.round(isWeekend ? room.hourlyRate * wkMult : room.hourlyRate);
  }
  // Fixed rule from meeting 30/12: default 80,000 VND per extra hour (no percentage math)
  const fixedPrice =
    typeof settings?.extraHourPrice === 'number' && settings.extraHourPrice > 0
      ? settings.extraHourPrice
      : DEFAULT_EXTRA_HOUR_PRICE;
  return Math.round(fixedPrice);
}

export function calculateOptimalComboQuote(params: {
  room: RoomForQuote;
  startAt: Date;
  endAt: Date;
  combos: ComboDefinition[];
  overrides?: RoomComboOverride[];
  specialDateRules?: SpecialDateRuleInput[];
  settings?: QuoteSettings;
  losDiscount3NightsPct?: number;
  losDiscount7NightsPct?: number;
}): QuoteResult {
  const {
    room,
    startAt,
    endAt,
    combos,
    overrides = [],
    specialDateRules = [],
    settings,
  } = params;

  const losDiscount3NightsPct =
    params.losDiscount3NightsPct ?? settings?.losDiscount3NightsPct ?? 0;
  const losDiscount7NightsPct =
    params.losDiscount7NightsPct ?? settings?.losDiscount7NightsPct ?? 0;

  const stepMinutes =
    settings?.slotStepMinutes === 30 ? 30 : 60;
  const stepMs = stepMinutes * 60 * 1000;
  const weekendDays =
    settings?.weekendDays && settings.weekendDays.length > 0
      ? settings.weekendDays
      : DEFAULT_WEEKEND_DAYS;

  const durationMs = endAt.getTime() - startAt.getTime();
  if (durationMs <= 0) {
    throw new Error('INVALID_TIME_RANGE');
  }

  const totalSteps = Math.max(1, Math.ceil(durationMs / stepMs));
  const times: Date[] = [];
  for (let i = 0; i <= totalSteps; i++) {
    times.push(new Date(startAt.getTime() + i * stepMs));
  }

  const eligibleCombos = combos.filter((c) => comboAppliesToRoom(c, room));

  // DP: dp[i] = min cost to cover [0..i]
  const INF = Number.MAX_SAFE_INTEGER;
  const dp = new Array<number>(totalSteps + 1).fill(INF);
  const parent = new Array<{ prev: number; seg: ComboSegment } | null>(
    totalSteps + 1
  ).fill(null);
  dp[0] = 0;

  let hourlyBaselinePrice = 0;
  for (let i = 0; i < totalSteps; i++) {
    const tStart = times[i];
    const tEnd = times[i + 1];
    const isWk = isWeekendDay(tStart, weekendDays);
    const rule = getSpecialRule(tStart, room, specialDateRules);
    const hourPrice = getHourlyUnitPrice(room, isWk, settings);
    const stepPrice = Math.round(
      ((hourPrice * stepMinutes) / 60) * (rule ? rule.multiplier : 1.0)
    );
    hourlyBaselinePrice += stepPrice;
  }

  for (let i = 0; i < totalSteps; i++) {
    if (dp[i] === INF) continue;
    const tStart = times[i];
    const startParts = fmtParts(tStart);
    const isWk = isWeekendDay(tStart, weekendDays);
    const rule = getSpecialRule(tStart, room, specialDateRules);
    const mult = rule ? rule.multiplier : 1.0;

    // 1. Hourly fallback step
    const nextHourEnd = times[i + 1];
    const nextEndParts = fmtParts(nextHourEnd);
    const unitHour = getHourlyUnitPrice(room, isWk, settings);
    const stepBase = Math.round((unitHour * stepMinutes) / 60);
    const stepFinal = Math.round(stepBase * mult);
    if (dp[i] + stepFinal < dp[i + 1]) {
      dp[i + 1] = dp[i] + stepFinal;
      parent[i + 1] = {
        prev: i,
        seg: {
          type: 'HOURLY',
          label: stepMinutes === 30 ? 'Phụ trội 30 phút' : 'Giờ lẻ phát sinh',
          labelEn: stepMinutes === 30 ? 'Extra 30 min' : 'Extra hour',
          startAt: tStart.toISOString(),
          endAt: nextHourEnd.toISOString(),
          displayStart: `${startParts.dateStr} ${startParts.timeStr}`,
          displayEnd: `${nextEndParts.dateStr} ${nextEndParts.timeStr}`,
          isWeekend: isWk,
          basePrice: stepBase,
          specialMultiplier: mult,
          specialRuleName: rule?.name,
          price: stepFinal,
        },
      };
    }

    // 2. Try every eligible combo starting at/covering i
    for (const combo of eligibleCombos) {
      if (!comboAppliesToDay(combo, startParts.dayOfWeek)) continue;

      if (combo.kind === 'FIXED_DURATION' && combo.durationMinutes && combo.durationMinutes > 0) {
        const durSteps = Math.ceil(combo.durationMinutes / stepMinutes);
        const endIdx = Math.min(totalSteps, i + durSteps);
        if (endIdx <= i) continue;
        // Allow using combo if remaining duration fits inside it (e.g. staying 2h using 2h+1h combo)
        // or chaining with later combos.
        const segEnd = times[endIdx];
        const segEndParts = fmtParts(segEnd);
        const basePrice = resolveComboBasePrice(combo, room, isWk, overrides);
        const finalPrice = Math.round(basePrice * mult);
        if (dp[i] + finalPrice < dp[endIdx]) {
          dp[endIdx] = dp[i] + finalPrice;
          parent[endIdx] = {
            prev: i,
            seg: {
              type: 'COMBO',
              comboId: combo.id,
              comboCode: combo.code,
              label: combo.name,
              labelEn: combo.nameEn || combo.name,
              startAt: tStart.toISOString(),
              endAt: segEnd.toISOString(),
              displayStart: `${startParts.dateStr} ${startParts.timeStr}`,
              displayEnd: `${segEndParts.dateStr} ${segEndParts.timeStr}`,
              isWeekend: isWk,
              basePrice,
              specialMultiplier: mult,
              specialRuleName: rule?.name,
              price: finalPrice,
            },
          };
        }
      } else if (combo.kind === 'FIXED_WINDOW' && combo.startTime && combo.endTime) {
        // Compute window on the day of tStart (and also check previous day if crossDay)
        const candidateDates = combo.crossDay
          ? [addDaysToDateStr(startParts.dateStr, -1), startParts.dateStr]
          : [startParts.dateStr];

        for (const baseDateStr of candidateDates) {
          const wStart = parseVietnamDateTime(baseDateStr, combo.startTime);
          const endDateStr = combo.crossDay
            ? addDaysToDateStr(baseDateStr, 1)
            : baseDateStr;
          const wEnd = parseVietnamDateTime(endDateStr, combo.endTime);

          // Window can cover [tStart, min(endAt, wEnd)] as long as tStart is inside [wStart, wEnd)
          if (tStart.getTime() >= wStart.getTime() && tStart.getTime() < wEnd.getTime()) {
            const coverUntilMs = Math.min(endAt.getTime(), wEnd.getTime());
            const endIdx = Math.min(
              totalSteps,
              Math.floor((coverUntilMs - startAt.getTime()) / stepMs)
            );
            if (endIdx <= i) continue;

            // Pricing weekend status follows the combo's anchor day (wStart) in VN time!
            const wIsWk = isWeekendDay(wStart, weekendDays);
            const wRule = getSpecialRule(wStart, room, specialDateRules);
            const wMult = wRule ? wRule.multiplier : 1.0;
            const basePrice = resolveComboBasePrice(combo, room, wIsWk, overrides);
            const finalPrice = Math.round(basePrice * wMult);
            const segEnd = times[endIdx];
            const segEndParts = fmtParts(segEnd);

            if (dp[i] + finalPrice < dp[endIdx]) {
              dp[endIdx] = dp[i] + finalPrice;
              parent[endIdx] = {
                prev: i,
                seg: {
                  type: 'COMBO',
                  comboId: combo.id,
                  comboCode: combo.code,
                  label: combo.name,
                  labelEn: combo.nameEn || combo.name,
                  startAt: tStart.toISOString(),
                  endAt: segEnd.toISOString(),
                  displayStart: `${startParts.dateStr} ${startParts.timeStr}`,
                  displayEnd: `${segEndParts.dateStr} ${segEndParts.timeStr}`,
                  anchorDateStr: baseDateStr,
                  isWeekend: wIsWk,
                  basePrice,
                  specialMultiplier: wMult,
                  specialRuleName: wRule?.name,
                  price: finalPrice,
                },
              };
            }

            // Consecutive-night bridge for cross-day DAILY stays (e.g. 1/1 14:00 -> 3/1 11:00):
            // Bridge the daytime turnover gap (11:00 -> 14:00) at 0đ when staying into the next night.
            if (combo.crossDay && combo.code === 'DAILY' && wEnd.getTime() < endAt.getTime()) {
              const nextNightStart = parseVietnamDateTime(endDateStr, combo.startTime);
              if (
                nextNightStart.getTime() > wEnd.getTime() &&
                nextNightStart.getTime() < endAt.getTime()
              ) {
                const bridgeIdx = Math.min(
                  totalSteps,
                  Math.floor((nextNightStart.getTime() - startAt.getTime()) / stepMs)
                );
                if (bridgeIdx > endIdx && dp[i] + finalPrice < dp[bridgeIdx]) {
                  const bridgeEnd = times[bridgeIdx];
                  const bridgeEndParts = fmtParts(bridgeEnd);
                  dp[bridgeIdx] = dp[i] + finalPrice;
                  parent[bridgeIdx] = {
                    prev: i,
                    seg: {
                      type: 'COMBO',
                      comboId: combo.id,
                      comboCode: combo.code,
                      label: combo.name,
                      labelEn: combo.nameEn || combo.name,
                      startAt: tStart.toISOString(),
                      endAt: bridgeEnd.toISOString(),
                      displayStart: `${startParts.dateStr} ${startParts.timeStr}`,
                      displayEnd: `${bridgeEndParts.dateStr} ${bridgeEndParts.timeStr}`,
                      anchorDateStr: baseDateStr,
                      isWeekend: wIsWk,
                      basePrice,
                      specialMultiplier: wMult,
                      specialRuleName: wRule?.name,
                      price: finalPrice,
                    },
                  };
                }
              }
            }
          }
        }
      }
    }
  }

  // Reconstruct segments
  const rawSegments: ComboSegment[] = [];
  let cur = totalSteps;
  while (cur > 0 && parent[cur]) {
    rawSegments.push(parent[cur]!.seg);
    cur = parent[cur]!.prev;
  }
  rawSegments.reverse();

  // Merge adjacent HOURLY segments for cleaner display
  const segments: ComboSegment[] = [];
  for (const seg of rawSegments) {
    const last = segments[segments.length - 1];
    if (
      last &&
      last.type === 'HOURLY' &&
      seg.type === 'HOURLY' &&
      last.isWeekend === seg.isWeekend &&
      last.specialMultiplier === seg.specialMultiplier
    ) {
      last.endAt = seg.endAt;
      last.displayEnd = seg.displayEnd;
      last.basePrice += seg.basePrice;
      last.price += seg.price;
      const mins = Math.round(
        (new Date(last.endAt).getTime() - new Date(last.startAt).getTime()) / 60000
      );
      const hrs = mins / 60;
      const labelNum = Number.isInteger(hrs) ? `${hrs}` : hrs.toFixed(1);
      last.label = `${labelNum} giờ lẻ phát sinh`;
      last.labelEn = `${labelNum} extra hour(s)`;
    } else {
      segments.push({ ...seg });
    }
  }

  const subtotal = segments.reduce((sum, s) => sum + s.basePrice, 0);
  const subtotalBeforeDiscount = segments.reduce((sum, s) => sum + s.price, 0);
  const specialSurcharge = Math.max(0, subtotalBeforeDiscount - subtotal);

  const nightlyBreakdown: NightlyBreakdownItem[] = segments
    .filter(
      (s) =>
        s.type === 'COMBO' &&
        (s.comboCode === 'DAILY' || s.comboCode === 'OVERNIGHT')
    )
    .map((s) => ({
      dateStr: s.anchorDateStr || fmtParts(new Date(s.startAt)).dateStr,
      isWeekend: s.isWeekend,
      price: s.price,
      comboName: s.label,
    }));

  const hasDailySegment = segments.some(
    (s) => s.type === 'COMBO' && s.comboCode === 'DAILY'
  );
  const nightCount = nightlyBreakdown.length;
  const losDiscount: LosDiscountResult =
    hasDailySegment && nightCount >= 3
      ? computeLosDiscount({
          nights: nightCount,
          subtotal: subtotalBeforeDiscount,
          losDiscount3NightsPct,
          losDiscount7NightsPct,
        })
      : { minNights: 0, pct: 0, amount: 0, label: null };

  const totalPrice = Math.max(0, subtotalBeforeDiscount - losDiscount.amount);
  const savingsVsHourly = Math.max(0, hourlyBaselinePrice - totalPrice);

  // Build smart tips (e.g., if staying right before a FIXED_WINDOW end)
  const smartTips: QuoteResult['smartTips'] = [];
  if (segments.length > 1) {
    const singleComboCandidates = eligibleCombos.filter(
      (c) => c.kind === 'FIXED_WINDOW' && c.startTime && c.endTime
    );
    for (const c of singleComboCandidates) {
      const startParts = fmtParts(startAt);
      const wStart = parseVietnamDateTime(startParts.dateStr, c.startTime!);
      const endDateStr = c.crossDay
        ? addDaysToDateStr(startParts.dateStr, 1)
        : startParts.dateStr;
      const wEnd = parseVietnamDateTime(endDateStr, c.endTime!);
      const wIsWk = isWeekendDay(wStart, weekendDays);
      const wPrice = resolveComboBasePrice(c, room, wIsWk, overrides);
      // If customer starts slightly earlier than wStart and ends inside wEnd, and combo is cheaper
      const diffStartMin = (wStart.getTime() - startAt.getTime()) / 60000;
      if (
        diffStartMin > 0 &&
        diffStartMin <= 120 &&
        endAt.getTime() <= wEnd.getTime() &&
        wPrice < totalPrice
      ) {
        smartTips.push({
          message: `Lùi giờ nhận đến ${c.startTime} để lọt gói "${c.name}" (${wPrice.toLocaleString('vi-VN')}₫), tiết kiệm ${(totalPrice - wPrice).toLocaleString('vi-VN')}₫!`,
          messageEn: `Shift check-in to ${c.startTime} to fit "${c.nameEn || c.name}" (${wPrice.toLocaleString('en-US')} VND) and save ${(totalPrice - wPrice).toLocaleString('en-US')} VND!`,
          saving: totalPrice - wPrice,
        });
      }
    }
  }

  const primaryLabel =
    segments.length === 1
      ? segments[0].label
      : segments.map((s) => s.label).join(' + ');
  const primaryComboCode =
    segments.length === 1 && segments[0].comboCode
      ? segments[0].comboCode
      : 'AUTO_COMBO';

  return {
    roomId: room.id,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    durationMinutes: Math.round(durationMs / 60000),
    segments,
    subtotal,
    specialSurcharge,
    subtotalBeforeDiscount,
    losDiscount,
    nightlyBreakdown,
    nightCount,
    totalPrice,
    hourlyBaselinePrice,
    savingsVsHourly,
    primaryLabel,
    primaryComboCode,
    smartTips,
  };
}
