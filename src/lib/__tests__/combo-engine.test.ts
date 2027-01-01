import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOptimalComboQuote,
  computeLosDiscount,
  DEFAULT_EXTRA_HOUR_PRICE,
  getHourlyUnitPrice,
  isWeekendDay,
  summarizeNightlyBreakdown,
  type ComboDefinition,
  type NightlyBreakdownItem,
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

  describe('computeLosDiscount', () => {
    it('returns zero discount for fewer than 3 nights or 0% settings', () => {
      assert.deepEqual(
        computeLosDiscount({
          nights: 2,
          subtotal: 1640000,
          losDiscount3NightsPct: 5,
          losDiscount7NightsPct: 10,
        }),
        { minNights: 0, pct: 0, amount: 0, label: null }
      );

      assert.deepEqual(
        computeLosDiscount({
          nights: 5,
          subtotal: 3850000,
          losDiscount3NightsPct: 0,
          losDiscount7NightsPct: 0,
        }),
        { minNights: 0, pct: 0, amount: 0, label: null }
      );
    });

    it('applies 3-night tier for 3..6 nights and 7-night tier for >= 7 nights', () => {
      const d3 = computeLosDiscount({
        nights: 3,
        subtotal: 2460000,
        losDiscount3NightsPct: 5,
        losDiscount7NightsPct: 10,
      });
      assert.deepEqual(d3, {
        minNights: 3,
        pct: 5,
        amount: 123000,
        label: 'Ở từ 3 đêm (-5%)',
      });

      const d7 = computeLosDiscount({
        nights: 7,
        subtotal: 5540000,
        losDiscount3NightsPct: 5,
        losDiscount7NightsPct: 10,
      });
      assert.deepEqual(d7, {
        minNights: 7,
        pct: 10,
        amount: 554000,
        label: 'Ở từ 7 đêm (-10%)',
      });
    });

    it('picks the higher active eligible discount % so longer stays are never penalized', () => {
      const d = computeLosDiscount({
        nights: 7,
        subtotal: 5000000,
        losDiscount3NightsPct: 8,
        losDiscount7NightsPct: 5,
      });
      assert.equal(d.pct, 8);
      assert.equal(d.amount, 400000);
      assert.equal(d.minNights, 3);

      const dOnly3 = computeLosDiscount({
        nights: 8,
        subtotal: 5000000,
        losDiscount3NightsPct: 5,
        losDiscount7NightsPct: 0,
      });
      assert.equal(dOnly3.pct, 5);
      assert.equal(dOnly3.amount, 250000);
      assert.equal(dOnly3.minNights, 3);
    });

    it('clamps discount percentages to [0, 50]', () => {
      const capped = computeLosDiscount({
        nights: 7,
        subtotal: 1000000,
        losDiscount7NightsPct: 80,
      });
      assert.equal(capped.pct, 50);
      assert.equal(capped.amount, 500000);

      const neg = computeLosDiscount({
        nights: 4,
        subtotal: 1000000,
        losDiscount3NightsPct: -10,
      });
      assert.equal(neg.pct, 0);
      assert.equal(neg.amount, 0);
    });
  });

  describe('summarizeNightlyBreakdown', () => {
    it('summarizes mixed weekday + weekend nights cleanly', () => {
      const items: NightlyBreakdownItem[] = [
        { dateStr: '2026-12-31', isWeekend: false, price: 770000, comboName: 'Ngày đêm (14h-11h)' },
        { dateStr: '2027-01-01', isWeekend: true, price: 820000, comboName: 'Ngày đêm (14h-11h)' },
        { dateStr: '2027-01-02', isWeekend: true, price: 820000, comboName: 'Ngày đêm (14h-11h)' },
      ];
      const summary = summarizeNightlyBreakdown(items);
      assert.equal(summary.totalNights, 3);
      assert.equal(summary.weekdayCount, 1);
      assert.equal(summary.weekendCount, 2);
      assert.equal(summary.weekdayTotal, 770000);
      assert.equal(summary.weekendTotal, 1640000);
      assert.equal(summary.total, 2410000);
      assert.equal(summary.avgPerNight, Math.round(2410000 / 3));
      assert.equal(
        summary.summaryText,
        '1 đêm T2–T5 (770.000₫) + 2 đêm T6–CN (820.000₫)'
      );
    });

    it('handles empty list safely', () => {
      const summary = summarizeNightlyBreakdown([]);
      assert.equal(summary.totalNights, 0);
      assert.equal(summary.total, 0);
      assert.equal(summary.summaryText, '');
    });
  });

  describe('calculateOptimalComboQuote with LOS discounts', () => {
    const roomNoHourly: RoomForQuote = {
      id: 'room_501',
      propertyId: 'prop_dt',
      roomType: 'STUDIO',
      price: 770000,
    };

    it('keeps 0% LOS discount backwards-compatible while populating nightlyBreakdown', () => {
      // Thu 2026-12-31 (770k) + Fri 2027-01-01 (820k) + Sat 2027-01-02 (820k) = 2,410,000
      const q = calculateOptimalComboQuote({
        room: roomNoHourly,
        startAt: parseVietnamDateTime('2026-12-31', '14:00'),
        endAt: parseVietnamDateTime('2027-01-03', '11:00'),
        combos,
        overrides: overrides501,
      });
      assert.equal(q.nightCount, 3);
      assert.equal(q.nightlyBreakdown?.length, 3);
      assert.equal(q.subtotalBeforeDiscount, 2410000);
      assert.equal(q.losDiscount?.amount, 0);
      assert.equal(q.totalPrice, 2410000);
    });

    it('applies 5% LOS discount for 3-night DAILY stay', () => {
      const q = calculateOptimalComboQuote({
        room: roomNoHourly,
        startAt: parseVietnamDateTime('2026-12-31', '14:00'),
        endAt: parseVietnamDateTime('2027-01-03', '11:00'),
        combos,
        overrides: overrides501,
        losDiscount3NightsPct: 5,
        losDiscount7NightsPct: 10,
      });
      assert.equal(q.nightCount, 3);
      assert.equal(q.subtotalBeforeDiscount, 2410000);
      assert.equal(q.losDiscount?.minNights, 3);
      assert.equal(q.losDiscount?.pct, 5);
      assert.equal(q.losDiscount?.amount, Math.round(2410000 * 0.05));
      assert.equal(q.totalPrice, 2410000 - Math.round(2410000 * 0.05));
    });

    it('applies 10% LOS discount for 7-night DAILY stay via settings', () => {
      // 2026-12-28 Mon -> 2027-01-04 Mon = 4 weekdays (770k) + 3 weekend nights Fri-Sun (820k)
      const expectedBefore = 4 * 770000 + 3 * 820000;
      const q = calculateOptimalComboQuote({
        room: roomNoHourly,
        startAt: parseVietnamDateTime('2026-12-28', '14:00'),
        endAt: parseVietnamDateTime('2027-01-04', '11:00'),
        combos,
        overrides: overrides501,
        settings: {
          losDiscount3NightsPct: 5,
          losDiscount7NightsPct: 10,
        },
      });
      assert.equal(q.nightCount, 7);
      assert.equal(q.nightlyBreakdown?.length, 7);
      assert.equal(q.subtotalBeforeDiscount, expectedBefore);
      assert.equal(q.losDiscount?.minNights, 7);
      assert.equal(q.losDiscount?.pct, 10);
      assert.equal(q.losDiscount?.amount, Math.round(expectedBefore * 0.1));
      assert.equal(q.totalPrice, expectedBefore - Math.round(expectedBefore * 0.1));
    });

    it('does NOT apply LOS discount to 3-hour, 4-hour, DAYTIME, or 1-night OVERNIGHT combos', () => {
      const q3h = calculateOptimalComboQuote({
        room: room501,
        startAt: parseVietnamDateTime('2026-12-29', '10:00'),
        endAt: parseVietnamDateTime('2026-12-29', '13:00'),
        combos,
        overrides: overrides501,
        losDiscount3NightsPct: 10,
        losDiscount7NightsPct: 20,
      });
      assert.equal(q3h.totalPrice, 340000);
      assert.equal(q3h.losDiscount?.amount, 0);
      assert.equal(q3h.nightCount, 0);

      const qNight = calculateOptimalComboQuote({
        room: room501,
        startAt: parseVietnamDateTime('2027-01-01', '22:00'),
        endAt: parseVietnamDateTime('2027-01-02', '10:00'),
        combos,
        overrides: overrides501,
        losDiscount3NightsPct: 10,
        losDiscount7NightsPct: 20,
      });
      assert.equal(qNight.totalPrice, 680000);
      assert.equal(qNight.losDiscount?.amount, 0);
    });
  });
});
