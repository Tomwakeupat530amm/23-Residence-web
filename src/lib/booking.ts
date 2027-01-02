export const BOOKING_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const VIETNAM_OFFSET = '+07:00';
export const PENDING_HOLD_MINUTES = 30;
export const DEFAULT_HOTLINE = '0363883051';

export type BookingType =
  | 'DAILY'
  | '2_HOURS'
  | '4_HOURS'
  | 'DAYTIME'
  | 'OVERNIGHT';

export interface RoomPricingFields {
  price: number;
  price2h?: number | null;
  price4h?: number | null;
  priceDaytime?: number | null;
  priceOvernight?: number | null;
  weekendMultiplier?: number | null;
}

export interface BookingWindowInput {
  checkIn: string;
  checkOut?: string;
  bookingType?: string;
  checkInTime?: string;
  now?: Date;
  allowPast?: boolean;
}

export interface BookingWindow {
  bookingType: BookingType;
  checkIn: Date;
  checkOut: Date;
  checkInDateStr: string;
  checkOutDateStr: string;
  checkInTimeStr: string;
  nights: number;
  isPackage: boolean;
  isWeekend: boolean;
  displayCheckIn: string;
  displayCheckOut: string;
}

export interface BookingPriceBreakdown {
  baseUnitPrice: number;
  subtotal: number;
  weekendMultiplier: number;
  weekendSurcharge: number;
  totalPrice: number;
}

const VALID_BOOKING_TYPES: BookingType[] = [
  'DAILY',
  '2_HOURS',
  '4_HOURS',
  'DAYTIME',
  'OVERNIGHT',
];

export function normalizeBookingType(raw?: string | null): BookingType {
  if (raw && VALID_BOOKING_TYPES.includes(raw as BookingType)) {
    return raw as BookingType;
  }
  return 'DAILY';
}

export function getVietnamDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dateStr: string;
  dayOfWeek: number;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: BOOKING_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));
  const weekdayStr = get('weekday');
  const dayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dateStr = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return {
    year,
    month,
    day,
    hour,
    minute,
    dateStr,
    dayOfWeek: dayMap[weekdayStr] ?? 0,
  };
}

export function getVietnamTodayStr(now: Date = new Date()): string {
  return getVietnamDateParts(now).dateStr;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return utc.toISOString().slice(0, 10);
}

function isValidDateStr(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function isValidTimeStr(value: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(value);
}

export function parseVietnamDateTime(dateStr: string, timeStr: string): Date {
  if (!isValidDateStr(dateStr) || !isValidTimeStr(timeStr)) {
    throw new Error('INVALID_DATE');
  }
  const dt = new Date(`${dateStr}T${timeStr}:00${VIETNAM_OFFSET}`);
  if (Number.isNaN(dt.getTime())) {
    throw new Error('INVALID_DATE');
  }
  return dt;
}

export function getVietnamMonthBounds(year: number, month: number): {
  start: Date;
  end: Date;
  daysInMonth: number;
  startStr: string;
  endStr: string;
} {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const yearStr = String(year).padStart(4, '0');
  const monthStr = String(month).padStart(2, '0');
  const startStr = `${yearStr}-${monthStr}-01`;
  const endStr = `${yearStr}-${monthStr}-${String(daysInMonth).padStart(2, '0')}`;
  const start = parseVietnamDateTime(startStr, '00:00');
  const end = new Date(
    parseVietnamDateTime(endStr, '23:59').getTime() + 59_999
  );
  return { start, end, daysInMonth, startStr, endStr };
}

export function isVietnamWeekend(date: Date): boolean {
  const dow = getVietnamDateParts(date).dayOfWeek;
  return dow === 0 || dow === 6;
}

export function formatVietnamDateTime(
  date: Date,
  locale: string = 'vi'
): string {
  const loc = locale === 'en' ? 'en-GB' : 'vi-VN';
  return new Intl.DateTimeFormat(loc, {
    timeZone: BOOKING_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatVietnamDate(date: Date, locale: string = 'vi'): string {
  const loc = locale === 'en' ? 'en-GB' : 'vi-VN';
  return new Intl.DateTimeFormat(loc, {
    timeZone: BOOKING_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function resolveBookingWindow(input: BookingWindowInput): BookingWindow {
  const bookingType = normalizeBookingType(input.bookingType);
  const now = input.now ?? new Date();
  const todayStr = getVietnamTodayStr(now);

  if (!input.checkIn || !isValidDateStr(input.checkIn)) {
    throw new Error('INVALID_DATE');
  }

  if (!input.allowPast && input.checkIn < todayStr) {
    throw new Error('PAST_DATE');
  }

  const timeStr =
    input.checkInTime && isValidTimeStr(input.checkInTime)
      ? input.checkInTime
      : '14:00';

  if (bookingType === '2_HOURS' || bookingType === '4_HOURS') {
    const durationHours = bookingType === '2_HOURS' ? 3 : 4; // 2h + 1h free = 3h
    const checkIn = parseVietnamDateTime(input.checkIn, timeStr);
    if (!input.allowPast && checkIn.getTime() < now.getTime() - 5 * 60 * 1000) {
      throw new Error('PAST_TIME');
    }
    const checkOut = new Date(checkIn.getTime() + durationHours * 3600 * 1000);
    const outParts = getVietnamDateParts(checkOut);
    const outTimeStr = `${String(outParts.hour).padStart(2, '0')}:${String(outParts.minute).padStart(2, '0')}`;
    return {
      bookingType,
      checkIn,
      checkOut,
      checkInDateStr: input.checkIn,
      checkOutDateStr: outParts.dateStr,
      checkInTimeStr: timeStr,
      nights: 1,
      isPackage: true,
      isWeekend: isVietnamWeekend(checkIn),
      displayCheckIn: `${input.checkIn} ${timeStr}`,
      displayCheckOut: `${outParts.dateStr} ${outTimeStr}`,
    };
  }

  if (bookingType === 'DAYTIME') {
    const checkIn = parseVietnamDateTime(input.checkIn, '11:00');
    const checkOut = parseVietnamDateTime(input.checkIn, '20:00');
    return {
      bookingType,
      checkIn,
      checkOut,
      checkInDateStr: input.checkIn,
      checkOutDateStr: input.checkIn,
      checkInTimeStr: '11:00',
      nights: 1,
      isPackage: true,
      isWeekend: isVietnamWeekend(checkIn),
      displayCheckIn: `${input.checkIn} 11:00`,
      displayCheckOut: `${input.checkIn} 20:00`,
    };
  }

  if (bookingType === 'OVERNIGHT') {
    const nextDateStr = addDaysToDateStr(input.checkIn, 1);
    const checkIn = parseVietnamDateTime(input.checkIn, '22:00');
    const checkOut = parseVietnamDateTime(nextDateStr, '10:00');
    return {
      bookingType,
      checkIn,
      checkOut,
      checkInDateStr: input.checkIn,
      checkOutDateStr: nextDateStr,
      checkInTimeStr: '22:00',
      nights: 1,
      isPackage: true,
      isWeekend: isVietnamWeekend(checkIn),
      displayCheckIn: `${input.checkIn} 22:00`,
      displayCheckOut: `${nextDateStr} 10:00`,
    };
  }

  // DAILY (14:00 -> 11:00)
  const checkOutDateStr =
    input.checkOut && isValidDateStr(input.checkOut)
      ? input.checkOut
      : addDaysToDateStr(input.checkIn, 1);

  if (checkOutDateStr <= input.checkIn) {
    throw new Error('INVALID_DATE_RANGE');
  }

  const checkIn = parseVietnamDateTime(input.checkIn, '14:00');
  const checkOut = parseVietnamDateTime(checkOutDateStr, '11:00');
  const inUtc = Date.parse(`${input.checkIn}T00:00:00Z`);
  const outUtc = Date.parse(`${checkOutDateStr}T00:00:00Z`);
  const nights = Math.max(1, Math.round((outUtc - inUtc) / (24 * 3600 * 1000)));

  return {
    bookingType: 'DAILY',
    checkIn,
    checkOut,
    checkInDateStr: input.checkIn,
    checkOutDateStr,
    checkInTimeStr: '14:00',
    nights,
    isPackage: false,
    isWeekend: isVietnamWeekend(checkIn),
    displayCheckIn: `${input.checkIn} 14:00`,
    displayCheckOut: `${checkOutDateStr} 11:00`,
  };
}

export function calculateBookingPrice(
  room: RoomPricingFields,
  window: BookingWindow
): BookingPriceBreakdown {
  let baseUnitPrice = room.price;
  if (window.bookingType === '2_HOURS') {
    baseUnitPrice = room.price2h ?? room.price * 0.4;
  } else if (window.bookingType === '4_HOURS') {
    baseUnitPrice = room.price4h ?? room.price * 0.6;
  } else if (window.bookingType === 'DAYTIME') {
    baseUnitPrice = room.priceDaytime ?? room.price * 0.7;
  } else if (window.bookingType === 'OVERNIGHT') {
    baseUnitPrice = room.priceOvernight ?? room.price * 0.8;
  }

  const subtotal = Math.round(
    window.isPackage ? baseUnitPrice : baseUnitPrice * window.nights
  );
  const rawMultiplier =
    room.weekendMultiplier && room.weekendMultiplier > 1
      ? room.weekendMultiplier
      : 1.0;
  const weekendMultiplier = window.isWeekend ? rawMultiplier : 1.0;
  const totalPrice = Math.round(subtotal * weekendMultiplier);
  const weekendSurcharge = Math.max(0, totalPrice - subtotal);

  return {
    baseUnitPrice: Math.round(baseUnitPrice),
    subtotal,
    weekendMultiplier,
    weekendSurcharge,
    totalPrice,
  };
}

export function getBookingHoldExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + PENDING_HOLD_MINUTES * 60 * 1000);
}

export function isHoldExpired(
  booking: { status: string; expiresAt?: Date | string | null },
  now: Date = new Date()
): boolean {
  if (booking.status !== 'PENDING' || !booking.expiresAt) return false;
  const exp =
    booking.expiresAt instanceof Date
      ? booking.expiresAt
      : new Date(booking.expiresAt);
  return exp.getTime() <= now.getTime();
}

export function buildActiveBookingOverlapWhere(
  checkIn: Date,
  checkOut: Date,
  now: Date = new Date()
) {
  return {
    checkIn: { lt: checkOut },
    checkOut: { gt: checkIn },
    OR: [
      { status: { in: ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT'] } },
      {
        status: 'PENDING',
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    ],
  };
}

export function maskPhone(phone: string): string {
  const cleaned = phone.replace(/\s+/g, '');
  if (cleaned.length <= 6) return '***';
  return `${cleaned.slice(0, 3)}***${cleaned.slice(-4)}`;
}

export function getPackageLabel(
  bookingType: string,
  locale: string = 'vi'
): string {
  const isEn = locale === 'en';
  switch (normalizeBookingType(bookingType)) {
    case '2_HOURS':
      return isEn ? '2 Hours (+1 Free)' : '2 giờ (Tặng 1 giờ)';
    case '4_HOURS':
      return isEn ? '4 Hours' : '4 giờ';
    case 'DAYTIME':
      return isEn ? 'Daytime (11:00 - 20:00)' : 'Trong ngày (11:00 - 20:00)';
    case 'OVERNIGHT':
      return isEn ? 'Overnight (22:00 - 10:00)' : 'Qua đêm (22:00 - 10:00)';
    default:
      return isEn ? 'Daily (14:00 - 11:00)' : 'Ngày đêm (14:00 - 11:00)';
  }
}

export function buildZaloUrl(phone?: string | null, message?: string): string {
  const digits = (phone || DEFAULT_HOTLINE).replace(/\D/g, '');
  const base = `https://zalo.me/${digits}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function buildVietQrUrl(params: {
  bankId?: string | null;
  accountNo?: string | null;
  accountName?: string | null;
  amount: number;
  addInfo: string;
}): string | null {
  const bankId = params.bankId?.trim();
  const accountNo = params.accountNo?.replace(/\s+/g, '').trim();
  if (!bankId || !accountNo) return null;
  const query = new URLSearchParams({
    amount: String(Math.max(0, Math.round(params.amount))),
    addInfo: params.addInfo,
  });
  if (params.accountName?.trim()) {
    query.set('accountName', params.accountName.trim());
  }
  return `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNo)}-compact2.png?${query.toString()}`;
}
