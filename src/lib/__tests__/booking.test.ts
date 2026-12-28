import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildActiveBookingOverlapWhere,
  buildVietQrUrl,
  calculateBookingPrice,
  getBookingHoldExpiry,
  isHoldExpired,
  maskPhone,
  resolveBookingWindow,
} from '../booking.ts';

describe('resolveBookingWindow (Asia/Ho_Chi_Minh)', () => {
  const fixedNow = new Date('2026-12-28T03:00:00Z'); // Monday 2026-12-28 10:00 VN

  it('handles 2_HOURS crossing midnight in VN time', () => {
    const w = resolveBookingWindow({
      checkIn: '2026-12-28',
      bookingType: '2_HOURS',
      checkInTime: '23:00',
      now: fixedNow,
    });
    assert.equal(w.checkIn.toISOString(), '2026-12-28T16:00:00.000Z');
    assert.equal(w.checkOut.toISOString(), '2026-12-28T19:00:00.000Z');
    assert.equal(w.displayCheckIn, '2026-12-28 23:00');
    assert.equal(w.displayCheckOut, '2026-12-29 02:00');
    assert.equal(w.isPackage, true);
    assert.equal(w.isWeekend, false);
  });

  it('handles OVERNIGHT 22:00 -> 10:00 next day', () => {
    const w = resolveBookingWindow({
      checkIn: '2027-01-02', // Saturday VN
      bookingType: 'OVERNIGHT',
      now: fixedNow,
    });
    assert.equal(w.checkIn.toISOString(), '2027-01-02T15:00:00.000Z');
    assert.equal(w.checkOut.toISOString(), '2027-01-03T03:00:00.000Z');
    assert.equal(w.isWeekend, true);
  });

  it('handles DAILY nights and weekend detection in VN time', () => {
    const w = resolveBookingWindow({
      checkIn: '2027-01-02', // Saturday VN
      checkOut: '2027-01-04',
      bookingType: 'DAILY',
      now: fixedNow,
    });
    assert.equal(w.nights, 2);
    assert.equal(w.isPackage, false);
    assert.equal(w.isWeekend, true);
    assert.equal(w.checkIn.toISOString(), '2027-01-02T07:00:00.000Z');
    assert.equal(w.checkOut.toISOString(), '2027-01-04T04:00:00.000Z');
  });

  it('rejects past dates and past hours on today', () => {
    assert.throws(
      () =>
        resolveBookingWindow({
          checkIn: '2026-12-27',
          bookingType: 'DAILY',
          now: fixedNow,
        }),
      /PAST_DATE/
    );
    assert.throws(
      () =>
        resolveBookingWindow({
          checkIn: '2026-12-28',
          bookingType: '2_HOURS',
          checkInTime: '08:00',
          now: fixedNow,
        }),
      /PAST_TIME/
    );
  });

  it('rejects DAILY when checkOut <= checkIn', () => {
    assert.throws(
      () =>
        resolveBookingWindow({
          checkIn: '2026-12-30',
          checkOut: '2026-12-30',
          bookingType: 'DAILY',
          now: fixedNow,
        }),
      /INVALID_DATE_RANGE/
    );
  });
});

describe('calculateBookingPrice', () => {
  const fixedNow = new Date('2026-12-28T03:00:00Z');
  const room = {
    price: 600000,
    price2h: 250000,
    weekendMultiplier: 1.2,
  };

  it('computes weekend surcharge transparently for DAILY', () => {
    const w = resolveBookingWindow({
      checkIn: '2027-01-02', // Saturday
      checkOut: '2027-01-04',
      bookingType: 'DAILY',
      now: fixedNow,
    });
    const p = calculateBookingPrice(room, w);
    assert.equal(p.baseUnitPrice, 600000);
    assert.equal(p.subtotal, 1200000);
    assert.equal(p.weekendMultiplier, 1.2);
    assert.equal(p.weekendSurcharge, 240000);
    assert.equal(p.totalPrice, 1440000);
  });

  it('uses weekday price when checkIn is Monday', () => {
    const w = resolveBookingWindow({
      checkIn: '2026-12-28',
      bookingType: '2_HOURS',
      checkInTime: '14:00',
      now: fixedNow,
    });
    const p = calculateBookingPrice(room, w);
    assert.equal(p.subtotal, 250000);
    assert.equal(p.weekendSurcharge, 0);
    assert.equal(p.totalPrice, 250000);
  });
});

describe('holds, masking, and VietQR', () => {
  it('detects expired PENDING holds accurately', () => {
    const now = new Date('2026-12-28T04:00:00Z');
    const exp = getBookingHoldExpiry(now);
    assert.equal(isHoldExpired({ status: 'PENDING', expiresAt: exp }, now), false);
    assert.equal(
      isHoldExpired(
        { status: 'PENDING', expiresAt: new Date('2026-12-28T03:59:59Z') },
        now
      ),
      true
    );
    assert.equal(
      isHoldExpired(
        { status: 'CONFIRMED', expiresAt: new Date('2026-12-28T03:00:00Z') },
        now
      ),
      false
    );
  });

  it('builds overlap filter excluding expired PENDING', () => {
    const now = new Date('2026-12-28T04:00:00Z');
    const where = buildActiveBookingOverlapWhere(
      new Date('2026-12-28T07:00:00Z'),
      new Date('2026-12-29T04:00:00Z'),
      now
    );
    assert.ok(Array.isArray(where.OR));
    assert.equal(where.OR.length, 2);
  });

  it('masks phone and builds VietQR URL only when configured', () => {
    assert.equal(maskPhone('0363883051'), '036***3051');
    assert.equal(
      buildVietQrUrl({ bankId: '', accountNo: '', amount: 500000, addInfo: 'abc' }),
      null
    );
    const url = buildVietQrUrl({
      bankId: 'VCB',
      accountNo: '1234 5678',
      accountName: '23 RESIDENCE',
      amount: 600000,
      addInfo: 'BK123',
    });
    assert.ok(url?.startsWith('https://img.vietqr.io/image/VCB-12345678-compact2.png?'));
    assert.ok(url?.includes('amount=600000'));
    assert.ok(url?.includes('addInfo=BK123'));
  });
});
