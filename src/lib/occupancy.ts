import { addDaysToDateStr, getVietnamDateParts } from '@/lib/booking';

const OCCUPIED_BOOKING_STATUSES = new Set([
  'CONFIRMED',
  'CHECKED_IN',
  'CHECKED_OUT',
]);

export interface MonthlyOccupancyBookingInput {
  roomId: string;
  checkIn: Date;
  checkOut: Date;
  status: string;
}

export interface MonthlyOccupancyResult {
  year: number;
  month: number; // 1..12
  daysInMonth: number;
  activeRooms: number;
  occupiedRoomNights: number;
  totalRoomNights: number; // activeRooms * daysInMonth
  occupancyRate: number; // 0..100 rounded integer
}

export function computeMonthlyOccupancy(params: {
  year: number;
  month: number;
  activeRoomIds: string[];
  bookings: MonthlyOccupancyBookingInput[];
}): MonthlyOccupancyResult {
  const { year, month, activeRoomIds, bookings } = params;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const activeRoomSet = new Set(activeRoomIds);
  const activeRooms = activeRoomSet.size;
  const totalRoomNights = activeRooms * daysInMonth;

  if (totalRoomNights <= 0 || bookings.length === 0) {
    return {
      year,
      month,
      daysInMonth,
      activeRooms,
      occupiedRoomNights: 0,
      totalRoomNights,
      occupancyRate: 0,
    };
  }

  const yearStr = String(year).padStart(4, '0');
  const monthStr = String(month).padStart(2, '0');
  const monthStartStr = `${yearStr}-${monthStr}-01`;
  const monthEndStr = `${yearStr}-${monthStr}-${String(daysInMonth).padStart(2, '0')}`;
  const nextMonthStartStr = addDaysToDateStr(monthEndStr, 1);

  const occupiedPairs = new Set<string>();

  for (const booking of bookings) {
    if (!OCCUPIED_BOOKING_STATUSES.has(booking.status)) continue;
    if (!activeRoomSet.has(booking.roomId)) continue;

    const checkInTime = booking.checkIn.getTime();
    const checkOutTime = booking.checkOut.getTime();
    if (
      Number.isNaN(checkInTime) ||
      Number.isNaN(checkOutTime) ||
      checkOutTime <= checkInTime
    ) {
      continue;
    }

    const checkInStr = getVietnamDateParts(booking.checkIn).dateStr;
    const checkOutStr = getVietnamDateParts(booking.checkOut).dateStr;

    if (checkInStr === checkOutStr) {
      // Same-day stay (hourly / daytime package): counts as 1 occupied room-day
      if (checkInStr >= monthStartStr && checkInStr <= monthEndStr) {
        occupiedPairs.add(`${booking.roomId}:${checkInStr}`);
      }
      continue;
    }

    // Overnight / multi-night stay: count every night d where checkInStr <= d < checkOutStr
    const startDate = checkInStr > monthStartStr ? checkInStr : monthStartStr;
    const endExclusiveDate =
      checkOutStr < nextMonthStartStr ? checkOutStr : nextMonthStartStr;

    for (
      let currentDate = startDate;
      currentDate < endExclusiveDate;
      currentDate = addDaysToDateStr(currentDate, 1)
    ) {
      occupiedPairs.add(`${booking.roomId}:${currentDate}`);
    }
  }

  const occupiedRoomNights = occupiedPairs.size;
  const occupancyRate = Math.min(
    100,
    Math.round((occupiedRoomNights / totalRoomNights) * 100)
  );

  return {
    year,
    month,
    daysInMonth,
    activeRooms,
    occupiedRoomNights,
    totalRoomNights,
    occupancyRate,
  };
}
