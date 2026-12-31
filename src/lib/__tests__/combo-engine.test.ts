import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOptimalComboQuote,
  DEFAULT_EXTRA_HOUR_PRICE,
  getHourlyUnitPrice,
  isWeekendDay,
  type ComboDefinition,
  type RoomComboOverride,
  type RoomForQuote,
} from '../combo-engine';
import { parseVietnamDateTime } from '../booking';

const room501: RoomForQuote = {
  id: 'room_501',
  propertyId: 'prop_dt',
  roomType: 'STUDIO',
  price: 770000,
  hourlyRate: 140000,
  weekendHourlyRate: 160000,
};

const combos: ComboDefinition[] = [
  { id: 'c2h', code: '2_HOURS', name: '2 giờ tặng 1 giờ', nameEn: '2 Hours (+1 Free)', kind: 'FIXED_DURATION', durationMinutes: 180, defaultWeekdayPrice: 340000, defaultWeekendPrice: 390000 },
  { id: 'c4h', code: '4_HOURS', name: 'Combo 4 giờ', nameEn: '4 Hours Combo', kind: 'FIXED_DURATION', durationMinutes: 240, defaultWeekdayPrice: 400000, defaultWeekendPrice: 440000 },
  { id: 'cday', code: 'DAYTIME', name: 'Trong ngày (11h-20h)', nameEn: 'Daytime (11:00-20:00)', kind: 'FIXED_WINDOW', startTime: '11:00', endTime: '20:00', crossDay: false, defaultWeekdayPrice: 600000, defaultWeekendPrice: 700000 },
  { id: 'cni', code: 'OVERNIGHT', name: 'Qua đêm (22h-10h)', nameEn: 'Overnight (22:00-10:00)', kind: 'FIXED_WINDOW', startTime: '22:00', endTime: '10:00', crossDay: true, defaultWeekdayPrice: 580000, defaultWeekendPrice: 680000 },
  { id: 'cfull', code: 'DAILY', name: 'Ngày đêm (14h-11h)', nameEn: 'Daily (14:00-11:00)', kind: 'FIXED_WINDOW', startTime: '14:00', endTime: '11:00', crossDay: true, defaultWeekdayPrice: 770000, defaultWeekendPrice: 820000 },
];

const overrides501: RoomComboOverride[] = [
  { roomId: 'room_501', comboId: 'c2h', weekdayPrice: 340000, weekendPrice: 390000 },
  { roomId: 'room_501', comboId: 'c4h', weekdayPrice: 400000, weekendPrice: 440000 },
  { roomId: 'room_501', comboId: 'cday', weekdayPrice: 600000, weekendPrice: 700000 },
  { roomId: 'room_501', comboId: 'cni', weekdayPrice: 580000, weekendPrice: 680000 },
  { roomId: 'room_501', comboId: 'cfull', weekdayPrice: 770000, weekendPrice: 820000 },
];

describe('combo-engine (real Phòng 501 sheet)', () => {
  it('treats Friday-Sunday as weekend (Mon-Thu weekday)', () => {
    assert.equal(isWeekendDay(parseVietnamDateTime('2026-12-31', '14:00')), false); // Thu
    assert.equal(isWeekendDay(parseVietnamDateTime('2027-01-01', '14:00')), true);  // Fri
    assert.equal(isWeekendDay(parseVietnamDateTime('2027-01-02', '14:00')), true);  // Sat
    assert.equal(isWeekendDay(parseVietnamDateTime('2027-01-03', '14:00')), true);  // Sun
  });

  it('matches exact Phòng 501 weekday and weekend prices for 2h+1 and 4h', () => {
    const qWd3 = calculateOptimalComboQuote({
      room: room501,
      startAt: parseVietnamDateTime('2026-12-29', '10:00'), // Tue
      endAt: parseVietnamDateTime('2026-12-29', '13:00'),
      combos,
      overrides: overrides501,
    });
    assert.equal(qWd3.totalPrice, 340000);
    assert.equal(qWd3.segments[0].comboCode, '2_HOURS');

    const qWe4 = calculateOptimalComboQuote({
      room: room501,
      startAt: parseVietnamDateTime('2027-01-01', '14:00'), // Fri = weekend!
      endAt: parseVietnamDateTime('2027-01-01', '18:00'),
      combos,
      overrides: overrides501,
    });
    assert.equal(qWe4.totalPrice, 440000);
    assert.equal(qWe4.segments[0].comboCode, '4_HOURS');
  });

  it('picks Daytime (11h-20h) over chaining 2h+4h when cheaper', () => {
    const q = calculateOptimalComboQuote({
      room: room501,
      startAt: parseVietnamDateTime('2026-12-29', '11:00'),
      endAt: parseVietnamDateTime('2026-12-29', '20:00'),
      combos,
      overrides: overrides501,
    });
    assert.equal(q.totalPrice, 600000);
    assert.equal(q.segments.length, 1);
    assert.equal(q.segments[0].comboCode, 'DAYTIME');
  });

  it('picks Overnight (22h-10h) and anchors weekend pricing to check-in night', () => {
    const q = calculateOptimalComboQuote({
      room: room501,
      startAt: parseVietnamDateTime('2027-01-01', '22:00'), // Fri night
      endAt: parseVietnamDateTime('2027-01-02', '10:00'),   // Sat morning
      combos,
      overrides: overrides501,
    });
    assert.equal(q.totalPrice, 680000);
    assert.equal(q.segments[0].comboCode, 'OVERNIGHT');
  });

  it('emits smart tip when shifting check-in 1 hour saves money', () => {
    const q = calculateOptimalComboQuote({
      room: room501,
      startAt: parseVietnamDateTime('2026-12-29', '10:00'),
      endAt: parseVietnamDateTime('2026-12-29', '20:00'),
      combos,
      overrides: overrides501,
    });
    assert.ok(q.totalPrice <= 740000);
    assert.ok(q.smartTips.length >= 1);
    assert.ok(q.smartTips[0].saving > 0);
  });

  it('applies special holiday multiplier properly', () => {
    const q = calculateOptimalComboQuote({
      room: room501,
      startAt: parseVietnamDateTime('2027-04-30', '14:00'), // Fri
      endAt: parseVietnamDateTime('2027-05-01', '11:00'),
      combos,
      overrides: overrides501,
      specialDateRules: [
        {
          id: 'hol_30_4',
          name: 'Lễ 30/4',
          startDate: parseVietnamDateTime('2027-04-30', '00:00'),
          endDate: parseVietnamDateTime('2027-05-02', '23:59'),
          multiplier: 1.25,
        },
      ],
    });
    assert.equal(q.totalPrice, Math.round(820000 * 1.25));
    assert.equal(q.segments[0].specialRuleName, 'Lễ 30/4');
  });

  it('uses flat 80,000 VND per extra hour by default (no percentage math)', () => {
    const roomNoHourly: RoomForQuote = {
      id: 'room_plain',
      propertyId: 'prop_dt',
      roomType: 'STUDIO',
      price: 729000,
    };
    assert.equal(DEFAULT_EXTRA_HOUR_PRICE, 80000);
    assert.equal(getHourlyUnitPrice(roomNoHourly, false), 80000);
    assert.equal(getHourlyUnitPrice(roomNoHourly, true), 80000);
    assert.equal(getHourlyUnitPrice(roomNoHourly, false, { extraHourPrice: 90000 }), 90000);
  });

  it('prices multi-day Daily stays cleanly (1/1 14:00 -> 3/1 11:00 = 2 nights)', () => {
    const roomNoHourly: RoomForQuote = {
      id: 'room_501',
      propertyId: 'prop_dt',
      roomType: 'STUDIO',
      price: 770000,
    };
    const q = calculateOptimalComboQuote({
      room: roomNoHourly,
      startAt: parseVietnamDateTime('2027-01-01', '14:00'), // Fri (weekend)
      endAt: parseVietnamDateTime('2027-01-03', '11:00'),   // Sun (2 nights: Fri + Sat)
      combos,
      overrides: overrides501,
    });
    assert.equal(q.totalPrice, 820000 * 2);
  });
});
