import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDayladauGuestIdentifiers,
  classifyDayladauItem,
  extractRoomNumber,
  formatDayladauRoomName,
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
});
