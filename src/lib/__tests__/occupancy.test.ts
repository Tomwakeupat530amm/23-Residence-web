import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeMonthlyOccupancy } from '../occupancy';
import { parseVietnamDateTime } from '../booking';

const EIGHT_ROOMS = [
  'room-1',
  'room-2',
  'room-3',
  'room-4',
  'room-5',
  'room-6',
  'room-7',
  'room-8',
];

describe('computeMonthlyOccupancy', () => {
  it('returns 0% and 0 / (8 * 31) for an empty 31-day month', () => {
    const result = computeMonthlyOccupancy({
      year: 2027,
      month: 1,
      activeRoomIds: EIGHT_ROOMS,
      bookings: [],
    });

    assert.deepEqual(result, {
      year: 2027,
      month: 1,
      daysInMonth: 31,
      activeRooms: 8,
      occupiedRoomNights: 0,
      totalRoomNights: 248,
      occupancyRate: 0,
    });
  });

  it('counts multi-night stay 2027-01-01 14:00 -> 2027-01-03 11:00 as 2 nights (not check-out morning)', () => {
    const result = computeMonthlyOccupancy({
      year: 2027,
      month: 1,
      activeRoomIds: EIGHT_ROOMS,
      bookings: [
        {
          roomId: 'room-1',
          checkIn: parseVietnamDateTime('2027-01-01', '14:00'),
          checkOut: parseVietnamDateTime('2027-01-03', '11:00'),
          status: 'CONFIRMED',
        },
      ],
    });

    assert.equal(result.occupiedRoomNights, 2);
    assert.equal(result.totalRoomNights, 248);
    assert.equal(result.occupancyRate, 1);
  });

  it('clips cross-month stay starting in previous month (2026-12-30 -> 2027-01-03) to 2 nights in Jan 2027', () => {
    const result = computeMonthlyOccupancy({
      year: 2027,
      month: 1,
      activeRoomIds: EIGHT_ROOMS,
      bookings: [
        {
          roomId: 'room-2',
          checkIn: parseVietnamDateTime('2026-12-30', '14:00'),
          checkOut: parseVietnamDateTime('2027-01-03', '11:00'),
          status: 'CHECKED_IN',
        },
      ],
    });

    assert.equal(result.occupiedRoomNights, 2);
  });

  it('clips cross-month stay extending into next month (2027-01-30 -> 2027-02-02) to 2 nights in Jan 2027', () => {
    const result = computeMonthlyOccupancy({
      year: 2027,
      month: 1,
      activeRoomIds: EIGHT_ROOMS,
      bookings: [
        {
          roomId: 'room-3',
          checkIn: parseVietnamDateTime('2027-01-30', '14:00'),
          checkOut: parseVietnamDateTime('2027-02-02', '11:00'),
          status: 'CONFIRMED',
        },
      ],
    });

    assert.equal(result.occupiedRoomNights, 2);
  });

  it('counts 0 nights in Jan when a Dec stay checks out on Jan 1 morning', () => {
    const result = computeMonthlyOccupancy({
      year: 2027,
      month: 1,
      activeRoomIds: EIGHT_ROOMS,
      bookings: [
        {
          roomId: 'room-1',
          checkIn: parseVietnamDateTime('2026-12-30', '14:00'),
          checkOut: parseVietnamDateTime('2027-01-01', '11:00'),
          status: 'CHECKED_OUT',
        },
      ],
    });

    assert.equal(result.occupiedRoomNights, 0);
    assert.equal(result.occupancyRate, 0);
  });

  it('deduplicates two same-day hourly bookings on the same room on 2027-01-05 to 1 room-night', () => {
    const result = computeMonthlyOccupancy({
      year: 2027,
      month: 1,
      activeRoomIds: EIGHT_ROOMS,
      bookings: [
        {
          roomId: 'room-4',
          checkIn: parseVietnamDateTime('2027-01-05', '09:00'),
          checkOut: parseVietnamDateTime('2027-01-05', '12:00'),
          status: 'CHECKED_OUT',
        },
        {
          roomId: 'room-4',
          checkIn: parseVietnamDateTime('2027-01-05', '14:00'),
          checkOut: parseVietnamDateTime('2027-01-05', '18:00'),
          status: 'CHECKED_IN',
        },
      ],
    });

    assert.equal(result.occupiedRoomNights, 1);
  });

  it('ignores PENDING, CANCELLED, NO_SHOW, and rooms not in activeRoomIds (MAINTENANCE)', () => {
    const result = computeMonthlyOccupancy({
      year: 2027,
      month: 1,
      activeRoomIds: EIGHT_ROOMS,
      bookings: [
        {
          roomId: 'room-1',
          checkIn: parseVietnamDateTime('2027-01-02', '14:00'),
          checkOut: parseVietnamDateTime('2027-01-04', '11:00'),
          status: 'PENDING',
        },
        {
          roomId: 'room-2',
          checkIn: parseVietnamDateTime('2027-01-02', '14:00'),
          checkOut: parseVietnamDateTime('2027-01-04', '11:00'),
          status: 'CANCELLED',
        },
        {
          roomId: 'room-3',
          checkIn: parseVietnamDateTime('2027-01-02', '14:00'),
          checkOut: parseVietnamDateTime('2027-01-04', '11:00'),
          status: 'NO_SHOW',
        },
        {
          roomId: 'room-maintenance',
          checkIn: parseVietnamDateTime('2027-01-02', '14:00'),
          checkOut: parseVietnamDateTime('2027-01-05', '11:00'),
          status: 'CONFIRMED',
        },
        {
          roomId: 'room-5',
          checkIn: parseVietnamDateTime('2027-01-06', '14:00'),
          checkOut: parseVietnamDateTime('2027-01-07', '11:00'),
          status: 'CHECKED_OUT',
        },
      ],
    });

    assert.equal(result.occupiedRoomNights, 1);
  });

  it('counts overnight stay 2027-01-10 22:00 -> 2027-01-11 10:00 as 1 night (01/10)', () => {
    const result = computeMonthlyOccupancy({
      year: 2027,
      month: 1,
      activeRoomIds: EIGHT_ROOMS,
      bookings: [
        {
          roomId: 'room-6',
          checkIn: parseVietnamDateTime('2027-01-10', '22:00'),
          checkOut: parseVietnamDateTime('2027-01-11', '10:00'),
          status: 'CONFIRMED',
        },
      ],
    });

    assert.equal(result.occupiedRoomNights, 1);
  });

  it('handles activeRoomIds = [] safely without NaN', () => {
    const result = computeMonthlyOccupancy({
      year: 2027,
      month: 1,
      activeRoomIds: [],
      bookings: [
        {
          roomId: 'room-1',
          checkIn: parseVietnamDateTime('2027-01-10', '14:00'),
          checkOut: parseVietnamDateTime('2027-01-12', '11:00'),
          status: 'CONFIRMED',
        },
      ],
    });

    assert.deepEqual(result, {
      year: 2027,
      month: 1,
      daysInMonth: 31,
      activeRooms: 0,
      occupiedRoomNights: 0,
      totalRoomNights: 0,
      occupancyRate: 0,
    });
    assert.equal(Number.isNaN(result.occupancyRate), false);
  });

  it('caps occupancyRate at 100% and handles February day count accurately', () => {
    const nonLeap = computeMonthlyOccupancy({
      year: 2027,
      month: 2,
      activeRoomIds: ['room-1'],
      bookings: [
        {
          roomId: 'room-1',
          checkIn: parseVietnamDateTime('2027-02-01', '14:00'),
          checkOut: parseVietnamDateTime('2027-03-01', '11:00'),
          status: 'CONFIRMED',
        },
      ],
    });

    assert.equal(nonLeap.daysInMonth, 28);
    assert.equal(nonLeap.occupiedRoomNights, 28);
    assert.equal(nonLeap.totalRoomNights, 28);
    assert.equal(nonLeap.occupancyRate, 100);

    const leap = computeMonthlyOccupancy({
      year: 2028,
      month: 2,
      activeRoomIds: ['room-1'],
      bookings: [],
    });
    assert.equal(leap.daysInMonth, 29);
    assert.equal(leap.totalRoomNights, 29);
  });
});
