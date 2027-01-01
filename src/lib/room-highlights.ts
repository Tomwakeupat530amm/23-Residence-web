export interface RoomHighlightResult {
  areaLabel: string | null; // e.g. "45m²"
  highlights: string[]; // concise deduplicated chips, max 6
  allTags: string[]; // full deduplicated list for detail drawer
}

const AREA_WITH_UNIT_RE = /(\d+(?:[.,]\d+)?)\s*(?:m²|m2|sqm|m\^2)/i;
const PURE_AREA_SEGMENT_RE = /^(\d+(?:[.,]\d+)?)\s*(?:m²|m2|sqm|m\^2)$/i;
const BRAND_PREFIX_RE = /^23\s*residence\b/i;

const CANONICAL_TAG_MAP: Record<string, string> = {
  'lotte view': 'View Lotte',
  'view lotte': 'View Lotte',
  'bon tam': 'Bồn tắm',
  'bathtub': 'Bồn tắm',
  'bep rieng': 'Bếp riêng',
  'private kitchen': 'Bếp riêng',
  'ban cong': 'Ban công',
  'balcony': 'Ban công',
  'ban cong rong': 'Ban công rộng',
  'gan ho tay': 'Gần Hồ Tây',
  'netflix': 'Netflix',
  'wifi': 'Wi-Fi',
  'wi-fi': 'Wi-Fi',
  'free wi-fi': 'Wi-Fi',
  'dieu hoa': 'Điều hòa',
  'may giat': 'Máy giặt',
  'tu lanh': 'Tủ lạnh',
  'smart tv': 'Smart TV',
};

function normalizeLookupKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalizeTag(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const key = normalizeLookupKey(cleaned);
  return CANONICAL_TAG_MAP[key] ?? cleaned;
}

function formatAreaLabel(sqm: number): string | null {
  if (!Number.isFinite(sqm) || sqm <= 0) return null;
  const formatted = Number.isInteger(sqm)
    ? String(sqm)
    : String(Number(sqm.toFixed(1)));
  return `${formatted}m²`;
}

/**
 * Extract numeric area in square meters from `room.area` first, then `room.description`.
 * Returns 0 when no valid positive area can be parsed.
 */
export function parseAreaSqm(
  area?: string | null,
  description?: string | null
): number {
  const tryExtract = (input?: string | null, allowBareNumber = false): number => {
    if (!input || typeof input !== 'string') return 0;
    const trimmed = input.trim();
    if (!trimmed) return 0;

    const unitMatch = trimmed.match(AREA_WITH_UNIT_RE);
    if (unitMatch) {
      const parsed = Number(unitMatch[1].replace(',', '.'));
      if (Number.isFinite(parsed) && parsed > 0) {
        return Number.isInteger(parsed) ? parsed : Number(parsed.toFixed(1));
      }
    }

    if (allowBareNumber && /^\d+(?:[.,]\d+)?$/.test(trimmed)) {
      const parsed = Number(trimmed.replace(',', '.'));
      if (Number.isFinite(parsed) && parsed > 0) {
        return Number.isInteger(parsed) ? parsed : Number(parsed.toFixed(1));
      }
    }

    return 0;
  };

  const fromArea = tryExtract(area, true);
  if (fromArea > 0) return fromArea;

  return tryExtract(description, false);
}

function parseAmenitiesInput(amenities: unknown): string[] {
  if (!amenities) return [];

  if (Array.isArray(amenities)) {
    const out: string[] = [];
    for (const item of amenities) {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        if (trimmed) out.push(trimmed);
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const candidate =
          typeof rec.label === 'string'
            ? rec.label
            : typeof rec.name === 'string'
              ? rec.name
              : typeof rec.title === 'string'
                ? rec.title
                : '';
        if (candidate.trim()) out.push(candidate.trim());
      }
    }
    return out;
  }

  if (typeof amenities === 'string') {
    const trimmed = amenities.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        return parseAmenitiesInput(parsed);
      } catch {
        // Fall through to delimiter split
      }
    }
    return trimmed
      .split(/[|,\n;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return [];
}

function parseDescriptionSegments(description?: string | null): string[] {
  if (!description || typeof description !== 'string') return [];
  if (!description.includes('|')) {
    return [];
  }

  return description
    .split('|')
    .map((segment) => segment.replace(/\s+/g, ' ').trim())
    .filter((segment) => {
      if (!segment) return false;
      if (BRAND_PREFIX_RE.test(segment)) return false;
      if (PURE_AREA_SEGMENT_RE.test(segment)) return false;
      return true;
    });
}

/**
 * Extract structured room highlights from area, pipe-separated description segments,
 * JSON/array amenities, and bedType.
 */
export function extractRoomHighlights(room: {
  area?: string | null;
  bedType?: string | null;
  description?: string | null;
  amenities?: unknown;
}): RoomHighlightResult {
  const sqm = parseAreaSqm(room.area, room.description);
  const areaLabel = formatAreaLabel(sqm);

  const seen = new Set<string>();
  const allTags: string[] = [];

  const pushTag = (raw: string) => {
    const canonical = canonicalizeTag(raw);
    if (!canonical) return;
    if (PURE_AREA_SEGMENT_RE.test(canonical)) return;
    const key = normalizeLookupKey(canonical);
    if (!key || seen.has(key)) return;
    seen.add(key);
    allTags.push(canonical);
  };

  if (areaLabel) {
    seen.add(normalizeLookupKey(areaLabel));
    allTags.push(areaLabel);
  }

  for (const segment of parseDescriptionSegments(room.description)) {
    pushTag(segment);
  }

  for (const amenity of parseAmenitiesInput(room.amenities)) {
    pushTag(amenity);
  }

  if (typeof room.bedType === 'string' && room.bedType.trim()) {
    pushTag(room.bedType.trim());
  }

  return {
    areaLabel,
    highlights: allTags.slice(0, 6),
    allTags,
  };
}
