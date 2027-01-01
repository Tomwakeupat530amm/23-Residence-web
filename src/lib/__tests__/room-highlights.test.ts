import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractRoomHighlights, parseAreaSqm } from '../room-highlights';

describe('room-highlights (all 6 Đào Tấn rooms + amenities merging)', () => {
  it('parses area sqm from room.area and falls back to room.description', () => {
    assert.equal(parseAreaSqm('30 m²', 'Phòng studio đầy đủ tiện nghi.'), 30);
    assert.equal(parseAreaSqm('45 m²', null), 45);
    assert.equal(
      parseAreaSqm(
        null,
        '23Residence Studio 45m2| Lotte View| Gần Hồ Tây| Bếp riêng| Ban công rộng'
      ),
      45
    );
    assert.equal(parseAreaSqm('32.5 sqm'), 32.5);
    assert.equal(parseAreaSqm('', '23Residence Cozy Studio| Lotte View'), 0);
    assert.equal(parseAreaSqm(null, null), 0);
  });

  it('extracts highlights accurately for Room 101', () => {
    const res = extractRoomHighlights({
      area: '30 m²',
      description: 'Phòng studio đầy đủ tiện nghi.',
    });
    assert.equal(res.areaLabel, '30m²');
    assert.deepEqual(res.highlights, ['30m²']);
    assert.deepEqual(res.allTags, ['30m²']);
  });

  it('extracts highlights accurately for Room 201 and Room 501', () => {
    const desc = '23Residence Cozy Studio| Lotte View| Bồn Tắm| Netflix';
    const res = extractRoomHighlights({ description: desc });
    assert.equal(res.areaLabel, null);
    assert.deepEqual(res.highlights, ['View Lotte', 'Bồn tắm', 'Netflix']);
    assert.deepEqual(res.allTags, ['View Lotte', 'Bồn tắm', 'Netflix']);
  });

  it('extracts highlights accurately for Room 601', () => {
    const res = extractRoomHighlights({
      area: '45 m²',
      description:
        '23Residence Studio 45m2| Lotte View| Gần Hồ Tây| Bếp riêng| Ban công rộng',
    });
    assert.equal(res.areaLabel, '45m²');
    assert.deepEqual(res.highlights, [
      '45m²',
      'View Lotte',
      'Gần Hồ Tây',
      'Bếp riêng',
      'Ban công rộng',
    ]);
  });

  it('extracts highlights accurately for Room 701', () => {
    const res = extractRoomHighlights({
      area: '45 m²',
      description:
        '23Residence Studio 45m2| Lotte View| Gần Hồ Tây| Bồn Tắm| Ban công rộng',
    });
    assert.equal(res.areaLabel, '45m²');
    assert.deepEqual(res.highlights, [
      '45m²',
      'View Lotte',
      'Gần Hồ Tây',
      'Bồn tắm',
      'Ban công rộng',
    ]);
  });

  it('extracts highlights accurately for Room 801', () => {
    const res = extractRoomHighlights({
      description:
        '23Residence Studio| Lotte View| Gần Hồ Tây| Bếp Riêng| Ban công',
    });
    assert.equal(res.areaLabel, null);
    assert.deepEqual(res.highlights, [
      'View Lotte',
      'Gần Hồ Tây',
      'Bếp riêng',
      'Ban công',
    ]);
  });

  it('merges JSON string and array amenities, deduplicates, and caps highlights at 6', () => {
    const res = extractRoomHighlights({
      area: '45 m²',
      bedType: '1 giường Queen',
      description:
        '23Residence Studio 45m2| Lotte View| Gần Hồ Tây| Bếp riêng| Ban công rộng',
      amenities: JSON.stringify([
        'Bếp Riêng',
        'View Lotte',
        'Netflix',
        'Wi-Fi',
        'Máy giặt',
        'Điều hòa',
      ]),
    });

    assert.equal(res.highlights.length, 6);
    assert.deepEqual(res.highlights, [
      '45m²',
      'View Lotte',
      'Gần Hồ Tây',
      'Bếp riêng',
      'Ban công rộng',
      'Netflix',
    ]);
    assert.deepEqual(res.allTags, [
      '45m²',
      'View Lotte',
      'Gần Hồ Tây',
      'Bếp riêng',
      'Ban công rộng',
      'Netflix',
      'Wi-Fi',
      'Máy giặt',
      'Điều hòa',
      '1 giường Queen',
    ]);
  });
});
