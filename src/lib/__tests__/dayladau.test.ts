import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDayladauGuestIdentifiers,
  classifyDayladauItem,
  dayladauLogin,
  extractRoomNumber,
  formatDayladauRoomName,
  hasDayladauBlockChanged,
  hasDayladauBookingChanged,
  invalidateDayladauTokenCache,
  normalizeDayladauSource,
  parseDayladauImageUrls,
  shouldSkipAutoSync,
  splitVietnameseGuestName,
} from '../dayladau';

describe('dayladau sync helpers', () => {
  it('parses newline-separated picture_urls with blank lines and deduplicates', () => {
    const raw = `\n\n\nhttps://r2.dayladau-cdn.com/file/aaa\nhttps://r2.dayladau-cdn.com/file/bbb\nhttps://r2.dayladau-cdn.com/file/aaa\nnot-a-url\n`;
    assert.deepEqual(parseDayladauImageUrls(raw), [
      'https://r2.dayladau-cdn.com/file/aaa',
      'https://r2.dayladau-cdn.com/file/bbb',
    ]);
  });

  it('normalizes Dayladau source labels case-insensitively', () => {
    assert.equal(normalizeDayladauSource('Airbnb'), 'AIRBNB');
    assert.equal(normalizeDayladauSource('airbnb'), 'AIRBNB');
    assert.equal(normalizeDayladauSource('CTV'), 'CTV');
    assert.equal(normalizeDayladauSource('Khách TA'), 'TA');
    assert.equal(normalizeDayladauSource('khách TA'), 'TA');
    assert.equal(normalizeDayladauSource('TA'), 'TA');
    assert.equal(normalizeDayladauSource('g2j'), 'GO2JOY');
    assert.equal(normalizeDayladauSource('Booking.com'), 'BOOKING_COM');
    assert.equal(normalizeDayladauSource(null), 'DAYLADAU');
  });

  it('classifies avaiable=true and canceled status_key as CANCELLED', () => {
    assert.equal(
      classifyDayladauItem({
        type: 'reservation',
        avaiable: false,
        platform_detail: { user_facing_status_key: 'upcoming' },
      }),
      'BOOKING'
    );
    assert.equal(
      classifyDayladauItem({
        type: 'reservation',
        avaiable: true,
        platform_detail: { user_facing_status_key: '' },
      }),
      'CANCELLED'
    );
    assert.equal(
      classifyDayladauItem({
        type: 'reservation',
        avaiable: false,
        platform_detail: { user_facing_status_key: 'canceled_by_guest' },
      }),
      'CANCELLED'
    );
    assert.equal(
      classifyDayladauItem({
        type: 'block',
        avaiable: false,
        platform_detail: null,
      }),
      'BLOCK'
    );
  });

  it('builds collision-safe guest identifiers when phone is missing or present', () => {
    const noPhone = buildDayladauGuestIdentifiers({
      id: 'calk94fmo6g',
      guest_phone: null,
      guest_id: null,
    });
    assert.equal(noPhone.phone, 'dld_calk94fmo6g');
    assert.equal(noPhone.email, 'dayladau+calk94fmo6g@sync.local');

    const withPhone = buildDayladauGuestIdentifiers({
      id: 'cal1',
      guest_phone: '0912 345 678',
    });
    assert.equal(withPhone.phone, '0912345678');
    assert.equal(withPhone.email, 'dayladau+p_0912345678@sync.local');
  });

  it('splits Vietnamese guest names and extracts room numbers', () => {
    assert.deepEqual(splitVietnameseGuestName('Nguyễn Minh Anh'), {
      lastName: 'Nguyễn Minh',
      firstName: 'Anh',
    });
    assert.deepEqual(splitVietnameseGuestName(''), {
      lastName: 'Khách',
      firstName: 'Dayladau',
    });
    assert.equal(extractRoomNumber('Phòng 501 Đào Tấn'), '501');
    assert.equal(formatDayladauRoomName({ id: 'ls1', nickname: '501 Đào Tấn' }), '501 Đào Tấn');
  });

  it('throttles auto sync when within maxAgeMs', () => {
    const now = new Date('2026-12-29T05:00:00Z');
    assert.equal(shouldSkipAutoSync(null, 120_000, now), false);
    assert.equal(shouldSkipAutoSync('2026-12-29T04:59:00Z', 120_000, now), true);
    assert.equal(shouldSkipAutoSync('2026-12-29T04:57:00Z', 120_000, now), false);
  });

  it('detects Dayladau booking changes accurately and skips identical rows', () => {
    const base = {
      roomId: 'room_101',
      checkIn: new Date('2026-12-30T07:00:00Z'),
      checkOut: new Date('2026-12-31T05:00:00Z'),
      totalPrice: 750000,
      source: 'AIRBNB',
      bookingType: 'DAILY',
      status: 'CONFIRMED',
      note: 'Check-in muộn',
      externalMeta: { dayladauUpdatedAt: 1735536000000 },
    };

    assert.equal(
      hasDayladauBookingChanged(base, {
        ...base,
        checkIn: new Date('2026-12-30T07:00:00Z'),
        checkOut: new Date('2026-12-31T05:00:00Z'),
        externalMeta: { dayladauUpdatedAt: 1735536000000, extraIgnored: true },
      }),
      false
    );

    assert.equal(
      hasDayladauBookingChanged(
        { ...base, note: undefined, externalMeta: null },
        { ...base, note: null, externalMeta: { dayladauUpdatedAt: null } }
      ),
      false
    );

    assert.equal(
      hasDayladauBookingChanged(base, { ...base, roomId: 'room_202' }),
      true
    );
    assert.equal(
      hasDayladauBookingChanged(base, {
        ...base,
        checkIn: new Date('2026-12-30T08:00:00Z'),
      }),
      true
    );
    assert.equal(
      hasDayladauBookingChanged(base, {
        ...base,
        checkOut: new Date('2026-12-31T06:00:00Z'),
      }),
      true
    );
    assert.equal(
      hasDayladauBookingChanged(base, { ...base, totalPrice: 800000 }),
      true
    );
    assert.equal(
      hasDayladauBookingChanged(base, { ...base, source: 'BOOKING_COM' }),
      true
    );
    assert.equal(
      hasDayladauBookingChanged(base, { ...base, bookingType: 'OVERNIGHT' }),
      true
    );
    assert.equal(
      hasDayladauBookingChanged(base, { ...base, status: 'CHECKED_IN' }),
      true
    );
    assert.equal(
      hasDayladauBookingChanged(base, { ...base, note: 'Đổi ghi chú' }),
      true
    );
    assert.equal(
      hasDayladauBookingChanged(base, {
        ...base,
        externalMeta: { dayladauUpdatedAt: 1735539999000 },
      }),
      true
    );
  });

  it('detects Dayladau block changes accurately and skips identical rows', () => {
    const base = {
      roomId: 'room_101',
      startAt: new Date('2026-12-30T07:00:00Z'),
      endAt: new Date('2026-12-30T11:00:00Z'),
      reason: '[Dayladau] Bảo trì',
    };

    assert.equal(
      hasDayladauBlockChanged(base, {
        ...base,
        startAt: new Date('2026-12-30T07:00:00Z'),
        endAt: new Date('2026-12-30T11:00:00Z'),
      }),
      false
    );
    assert.equal(
      hasDayladauBlockChanged(
        { ...base, reason: undefined },
        { ...base, reason: null }
      ),
      false
    );
    assert.equal(
      hasDayladauBlockChanged(base, { ...base, roomId: 'room_102' }),
      true
    );
    assert.equal(
      hasDayladauBlockChanged(base, {
        ...base,
        startAt: new Date('2026-12-30T08:00:00Z'),
      }),
      true
    );
    assert.equal(
      hasDayladauBlockChanged(base, {
        ...base,
        endAt: new Date('2026-12-30T12:00:00Z'),
      }),
      true
    );
    assert.equal(
      hasDayladauBlockChanged(base, { ...base, reason: '[Dayladau] Khóa lịch' }),
      true
    );
  });

  it('caches Dayladau login token in memory until invalidated', async () => {
    const prevUser = process.env.DAYLADAU_USERNAME;
    const prevPass = process.env.DAYLADAU_PASSWORD;
    const prevFetch = globalThis.fetch;
    let fetchCalls = 0;

    process.env.DAYLADAU_USERNAME = 'test@example.com';
    process.env.DAYLADAU_PASSWORD = 'secret';
    invalidateDayladauTokenCache();

    globalThis.fetch = (async (input: string | URL | Request) => {
      fetchCalls++;
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/login')) {
        return new Response(JSON.stringify({ token: `tok_${fetchCalls}` }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ id: 'host_123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const first = await dayladauLogin();
      const second = await dayladauLogin();
      assert.deepEqual(second, first);
      assert.equal(fetchCalls, 2);

      invalidateDayladauTokenCache();
      const third = await dayladauLogin();
      assert.equal(fetchCalls, 4);
      assert.notEqual(third.token, first.token);
      assert.equal(third.hostId, 'host_123');
    } finally {
      invalidateDayladauTokenCache();
      globalThis.fetch = prevFetch;
      if (prevUser === undefined) delete process.env.DAYLADAU_USERNAME;
      else process.env.DAYLADAU_USERNAME = prevUser;
      if (prevPass === undefined) delete process.env.DAYLADAU_PASSWORD;
      else process.env.DAYLADAU_PASSWORD = prevPass;
    }
  });
});
