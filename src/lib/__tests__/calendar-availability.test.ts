import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarMonthDates,
  computeCalendarAvailability,
  findNearestAvailableRange,
  type CalendarRoomInput,
} from '../calendar-availability';
import { parseVietnamDateTime } from '../booking';
import type { ComboDefinition } from '../combo-engine';

const dailyCombo: ComboDefinition = {
  id: 'c_daily',
  code: 'DAILY',
  name: 'Ngày đêm (14h-11h)',
  kind: 'FIXED_WINDOW',
  startTime: '14:00',
  endTime: '11:00',
  crossDay: true,
  defaultWeekdayPrice: 770000,
  defaultWeekendPrice: 820000,
  isActive: true,
};

describe('calendar-availability', () => {
  it('builds exact calendar dates across year rollover and February', () => {
    const decJan = buildCalendarMonthDates('2026-12', 2);
    assert.equal(decJan.firstDateStr, '2026-12-01');
    assert.equal(decJan.endExclusiveDateStr, '2027-02-01');
    assert.equal(decJan.dates.length, 31 + 31);
    assert.equal(decJan.dates[0], '2026-12-01');
    assert.equal(decJan.dates[decJan.dates.length - 1], '2027-01-31');

    const janFeb = buildCalendarMonthDates('2027-01', 2);
    assert.equal(janFeb.dates.length, 31 + 28);
  });

  it('computes per-day availability, overrides, buffers, blocks, and special rules', () => {
    const rooms: CalendarRoomInput[] = [
      {
        id: 'r_101',
        propertyId: 'p_dt',
        propertyName: 'Đào Tấn',
        roomType: 'STUDIO',
        price: 720000,
        cleaningBufferMinutes: 60,
        overrides: [
          {
            roomId: 'r_101',
            comboId: 'c_daily',
            weekdayPrice: 700000,
            weekendPrice: 750000,
          },
        ],
        bookings: [
          // Confirmed booking occupying night of 2027-01-02 (14:00 -> 2027-01-03 11:00)
          {
            checkIn: parseVietnamDateTime('2027-01-02', '14:00'),
            checkOut: parseVietnamDateTime('2027-01-03', '11:00'),
            status: 'CONFIRMED',
          },
          // Cancelled booking on 2027-01-04 must be ignored
          {
            checkIn: parseVietnamDateTime('2027-01-04', '14:00'),
            checkOut: parseVietnamDateTime('2027-01-05', '11:00'),
            status: 'CANCELLED',
          },
        ],
        blocks: [
          // Block on 2027-01-03 afternoon -> blocks night of 2027-01-03
          {
            startAt: parseVietnamDateTime('2027-01-03', '13:30'),
            endAt: parseVietnamDateTime('2027-01-03', '15:00'),
          },
        ],
      },
      {
        id: 'r_601',
        propertyId: 'p_dt',
        propertyName: 'Đào Tấn',
        roomType: 'STUDIO',
        price: 850000,
        cleaningBufferMinutes: 60,
        overrides: [
          {
            roomId: 'r_601',
            comboId: 'c_daily',
            weekdayPrice: 850000,
            weekendPrice: 920000,
          },
        ],
        bookings: [
          // 12:30 -> 13:30 on 2027-01-05: clears Jan 4's 11:00+60m buffer (12:00),
          // but its own +60m buffer ends at 14:30, overlapping Jan 5 14:00 check-in!
          {
            checkIn: parseVietnamDateTime('2027-01-05', '12:30'),
            checkOut: parseVietnamDateTime('2027-01-05', '13:30'),
            status: 'CONFIRMED',
          },
        ],
      },
    ];

    const { dates, branchCounts } = computeCalendarAvailability({
      startMonth: '2027-01',
      months: 1,
      todayStr: '2027-01-02',
      now: parseVietnamDateTime('2027-01-02', '09:00'),
      dailyCombo,
      specialDateRules: [
        {
          id: 'holiday_jan4',
          name: 'Special Jan 4',
          startDate: parseVietnamDateTime('2027-01-04', '00:00'),
          endDate: parseVietnamDateTime('2027-01-04', '23:59'),
          multiplier: 1.2,
        },
      ],
      rooms,
    });

    assert.deepEqual(branchCounts, {
      p_dt: { name: 'Đào Tấn', totalRooms: 2 },
    });

    // 2027-01-01 is past relative to todayStr 2027-01-02
    assert.equal(dates['2027-01-01'].isPast, true);
    assert.equal(dates['2027-01-01'].availableRoomCount, 0);
    assert.equal(dates['2027-01-01'].minDailyPrice, null);

    // 2027-01-02 (Sat = weekend): r_101 booked, only r_601 free (920k)
    assert.equal(dates['2027-01-02'].isPast, false);
    assert.equal(dates['2027-01-02'].isWeekend, true);
    assert.deepEqual(dates['2027-01-02'].freeRoomIds, ['r_601']);
    assert.equal(dates['2027-01-02'].minDailyPrice, 920000);

    // 2027-01-03 (Sun = weekend): r_101 blocked, only r_601 free
    assert.deepEqual(dates['2027-01-03'].freeRoomIds, ['r_601']);

    // 2027-01-04 (Mon = weekday): both free, special rule 1.2x -> min is r_101 (700k * 1.2 = 840k)
    assert.equal(dates['2027-01-04'].isWeekend, false);
    assert.deepEqual(dates['2027-01-04'].freeRoomIds, ['r_101', 'r_601']);
    assert.equal(dates['2027-01-04'].minDailyPrice, 840000);

    // 2027-01-05 (Tue = weekday): r_601 hits 60m buffer overlap, only r_101 free (700k)
    assert.deepEqual(dates['2027-01-05'].freeRoomIds, ['r_101']);
    assert.equal(dates['2027-01-05'].minDailyPrice, 700000);
  });

  it('finds nearest continuous multi-night available range without room switches', () => {
    const dates = {
      '2027-01-01': {
        availableRoomCount: 1,
        totalRooms: 2,
        minDailyPrice: 700000,
        isWeekend: true,
        isPast: false,
        freeRoomIds: ['r_101'],
      },
      '2027-01-02': {
        availableRoomCount: 1,
        totalRooms: 2,
        minDailyPrice: 850000,
        isWeekend: true,
        isPast: false,
        freeRoomIds: ['r_601'], // Different room! No continuous room for 01-01..01-03
      },
      '2027-01-03': {
        availableRoomCount: 2,
        totalRooms: 2,
        minDailyPrice: 700000,
        isWeekend: true,
        isPast: false,
        freeRoomIds: ['r_101', 'r_601'],
      },
      '2027-01-04': {
        availableRoomCount: 1,
        totalRooms: 2,
        minDailyPrice: 700000,
        isWeekend: false,
        isPast: false,
        freeRoomIds: ['r_101'],
      },
    };

    // Request 2 nights starting 2027-01-01 -> cannot stay in one room (r_101 then r_601)
    // Nearest 2-night continuous range is 2027-01-02 -> 2027-01-04 in r_601!
    const nearest = findNearestAvailableRange({
      dates,
      desiredCheckIn: '2027-01-01',
      nights: 2,
    });
    assert.deepEqual(nearest, {
      checkIn: '2027-01-02',
      checkOut: '2027-01-04',
      nights: 2,
      freeRoomIds: ['r_601'],
      estimatedTotal: 1550000,
      offsetDays: 1,
    });
  });
});
