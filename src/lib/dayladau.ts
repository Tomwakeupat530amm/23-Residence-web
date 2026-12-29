import { Prisma } from '@prisma/client';
import { prisma } from './prisma';

export const DAYLADAU_API_BASE = 'https://api.dayladau.com';
export const DAYLADAU_EXTERNAL_SOURCE = 'DAYLADAU';
export const DEFAULT_SYNC_TTL_MS = 120_000; // 2 minutes (keeps latency well under 5 min)
export const DAYLADAU_REQUEST_TIMEOUT_MS = 12_000;

export interface DayladauListing {
  id: string;
  nickname?: string | null;
  name?: string | null;
  status?: string | null;
  address?: string | null;
  price?: number | null;
  bedrooms?: number | null;
  beds?: number | null;
  picture_urls?: string | string[] | null;
  thumbnail_urls?: string | string[] | null;
}

export interface DayladauCalendarItem {
  id: string;
  start_time: number;
  end_time: number;
  listing_id: string;
  avaiable?: boolean;
  notes?: string | null;
  source?: string | null;
  updated_at?: number | string | null;
  created_at?: number | string | null;
  booked_at?: number | string | null;
  guest_id?: string | null;
  guest_name?: string | null;
  guest_phone?: string | null;
  sale_id?: string | null;
  sale_name?: string | null;
  sale_phone?: string | null;
  type?: string | null;
  amount?: number | null;
  number_of_guests?: number | null;
  is_block_sync?: boolean | null;
  link_sync?: string | boolean | null;
  ical_id?: string | null;
  platform_detail?: {
    confirmation_code?: string | null;
    nights?: number | null;
    earnings?: number | null;
    user_facing_status_key?: string | null;
    [key: string]: unknown;
  } | null;
}

export interface DayladauSyncSummary {
  mode: 'manual' | 'auto' | 'cron';
  ranAt: string;
  windowStart: string;
  windowEnd: string;
  roomsMapped: number;
  roomsCreated: number;
  totalFetched: number;
  createdBookings: number;
  updatedBookings: number;
  cancelledBookings: number;
  skippedCancelled: number;
  blocksSynced: number;
  blocksRemoved: number;
  durationMs: number;
  skippedThrottle?: boolean;
  error?: string;
}

export type NormalizedDayladauSource =
  | 'AIRBNB'
  | 'CTV'
  | 'TA'
  | 'GO2JOY'
  | 'BOOKING_COM'
  | 'AGODA'
  | 'DAYLADAU';

export function parseDayladauImageUrls(
  raw?: string | string[] | null
): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : raw.split(/\r?\n|,/);
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const item of items) {
    const trimmed = String(item ?? '').trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      continue;
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      urls.push(trimmed);
    }
  }
  return urls;
}

export function normalizeDayladauSource(
  raw?: string | null
): NormalizedDayladauSource {
  const s = (raw ?? '').trim().toLowerCase();
  if (!s) return 'DAYLADAU';
  if (s.includes('airbnb')) return 'AIRBNB';
  if (s.includes('booking')) return 'BOOKING_COM';
  if (s.includes('agoda')) return 'AGODA';
  if (s === 'g2j' || s.includes('go2joy')) return 'GO2JOY';
  if (s.includes('ctv')) return 'CTV';
  if (s === 'ta' || s.includes('khách ta') || s.includes('khach ta')) {
    return 'TA';
  }
  return 'DAYLADAU';
}

export function classifyDayladauItem(
  item: Pick<DayladauCalendarItem, 'type' | 'avaiable' | 'platform_detail'>
): 'BOOKING' | 'BLOCK' | 'CANCELLED' {
  const statusKey = String(item.platform_detail?.user_facing_status_key ?? '')
    .trim()
    .toLowerCase();
  const isCanceledStatus =
    statusKey.startsWith('cancel') || statusKey.includes('declined');

  // Verified on live Dayladau data: avaiable=true on a calendar entry means the slot is released/cancelled.
  if (item.avaiable === true || isCanceledStatus) {
    return 'CANCELLED';
  }

  const itemType = String(item.type ?? '')
    .trim()
    .toLowerCase();
  if (itemType === 'reservation') {
    return 'BOOKING';
  }

  return 'BLOCK';
}

export function splitVietnameseGuestName(rawName?: string | null): {
  firstName: string;
  lastName: string;
} {
  const cleaned = (rawName ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { lastName: 'Khách', firstName: 'Dayladau' };
  }
  const parts = cleaned.split(' ');
  if (parts.length === 1) {
    return { lastName: 'Khách', firstName: parts[0] };
  }
  return {
    firstName: parts[parts.length - 1],
    lastName: parts.slice(0, -1).join(' '),
  };
}

export function buildDayladauGuestIdentifiers(item: {
  id: string;
  guest_id?: string | null;
  guest_phone?: string | null;
  guest_name?: string | null;
}): { phone: string; email: string } {
  const rawPhone = (item.guest_phone ?? '').replace(/\s+/g, '').trim();
  const cleanDigits = rawPhone.replace(/[^\d+]/g, '');
  const fallbackKey = (item.guest_id || item.id)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 40);

  const phone =
    cleanDigits.length >= 8 ? cleanDigits : `dld_${fallbackKey || item.id}`;
  const emailKey =
    cleanDigits.length >= 8
      ? `p_${cleanDigits.replace(/[^\d]/g, '')}`
      : fallbackKey || item.id;

  return {
    phone,
    email: `dayladau+${emailKey}@sync.local`,
  };
}

export function formatDayladauRoomName(listing: DayladauListing): string {
  const nickname = (listing.nickname ?? '').trim();
  if (nickname) return nickname;
  const name = (listing.name ?? '').trim();
  if (name) return name.slice(0, 60);
  return `Phòng ${listing.id}`;
}

export function extractRoomNumber(text: string): string | null {
  const match = text.match(/\b(\d{3,4})\b/);
  return match ? match[1] : null;
}

export function shouldSkipAutoSync(
  lastSyncAt: Date | string | null | undefined,
  maxAgeMs: number = DEFAULT_SYNC_TTL_MS,
  now: Date = new Date()
): boolean {
  if (!lastSyncAt) return false;
  const lastMs =
    lastSyncAt instanceof Date ? lastSyncAt.getTime() : new Date(lastSyncAt).getTime();
  if (!Number.isFinite(lastMs)) return false;
  return now.getTime() - lastMs < maxAgeMs;
}

function getDayladauCredentials(): { username: string; password: string } {
  const username = (process.env.DAYLADAU_USERNAME ?? '').trim();
  const password = (process.env.DAYLADAU_PASSWORD ?? '').trim();
  if (!username || !password) {
    throw new Error('DAYLADAU_CREDENTIALS_MISSING');
  }
  return { username, password };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = DAYLADAU_REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

export async function dayladauLogin(): Promise<{ token: string; hostId: string }> {
  const { username, password } = getDayladauCredentials();

  const loginRes = await fetchWithTimeout(`${DAYLADAU_API_BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email_or_phone: username, password }),
  });

  if (!loginRes.ok) {
    throw new Error(`DAYLADAU_LOGIN_FAILED_${loginRes.status}`);
  }

  const loginJson = (await loginRes.json()) as { token?: string };
  const token = loginJson.token?.trim();
  if (!token) {
    throw new Error('DAYLADAU_TOKEN_MISSING');
  }

  const meRes = await fetchWithTimeout(
    `${DAYLADAU_API_BASE}/v1/me?x_access_token=${encodeURIComponent(token)}`
  );
  if (!meRes.ok) {
    throw new Error(`DAYLADAU_ME_FAILED_${meRes.status}`);
  }

  const meJson = (await meRes.json()) as { id?: string };
  const hostId = meJson.id?.trim();
  if (!hostId) {
    throw new Error('DAYLADAU_HOST_ID_MISSING');
  }

  return { token, hostId };
}

export async function fetchDayladauListings(
  token: string,
  hostId: string
): Promise<DayladauListing[]> {
  const all: DayladauListing[] = [];
  const limit = 50;
  let offset = 0;

  while (offset < 500) {
    const url = `${DAYLADAU_API_BASE}/v1/listings?host_id=${encodeURIComponent(hostId)}&limit=${limit}&offset=${offset}&x_access_token=${encodeURIComponent(token)}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) {
      throw new Error(`DAYLADAU_LISTINGS_FAILED_${res.status}`);
    }
    const json = (await res.json()) as {
      listings?: DayladauListing[];
      total?: number;
    };
    const page = Array.isArray(json.listings) ? json.listings : [];
    all.push(...page);
    if (page.length < limit || (typeof json.total === 'number' && all.length >= json.total)) {
      break;
    }
    offset += limit;
  }

  return all;
}

export async function fetchDayladauCalendars(
  token: string,
  hostId: string,
  startMs: number,
  endMs: number
): Promise<DayladauCalendarItem[]> {
  const all: DayladauCalendarItem[] = [];
  const limit = 50;
  let offset = 0;

  while (offset < 2000) {
    const url =
      `${DAYLADAU_API_BASE}/v2/calendars/search` +
      `?start_time=${Math.floor(startMs)}` +
      `&end_time=${Math.floor(endMs)}` +
      `&limit=${limit}&offset=${offset}` +
      `&for=calendar&host_id=${encodeURIComponent(hostId)}` +
      `&x_access_token=${encodeURIComponent(token)}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) {
      throw new Error(`DAYLADAU_CALENDARS_FAILED_${res.status}`);
    }
    const json = (await res.json()) as {
      calendars?: DayladauCalendarItem[];
      total?: number;
    };
    const page = Array.isArray(json.calendars) ? json.calendars : [];
    all.push(...page);
    if (page.length < limit || (typeof json.total === 'number' && all.length >= json.total)) {
      break;
    }
    offset += limit;
  }

  return all;
}

async function ensureDaoTanProperty() {
  const existing = await prisma.property.findFirst({
    where: {
      OR: [{ slug: 'dao-tan' }, { id: 'seed_prop_dao_tan' }],
    },
  });
  if (existing) return existing;

  return prisma.property.create({
    data: {
      slug: 'dao-tan',
      name: 'Đào Tấn',
      nameEn: 'Dao Tan',
      address: 'Số 92, Đào Tấn, Ba Đình, Hà Nội',
      status: 'ACTIVE',
    },
  });
}

async function mapOrCreateRoomsForListings(
  listings: DayladauListing[]
): Promise<{
  roomByListingId: Map<string, string>;
  roomsMapped: number;
  roomsCreated: number;
}> {
  const property = await ensureDaoTanProperty();
  const existingRooms = await prisma.room.findMany({
    where: {
      OR: [
        { externalSource: DAYLADAU_EXTERNAL_SOURCE },
        { propertyId: property.id },
      ],
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });

  const roomByListingId = new Map<string, string>();
  const usedRoomIds = new Set<string>();
  let roomsMapped = 0;
  let roomsCreated = 0;

  const sortedListings = [...listings]
    .filter((l) => !l.status || l.status === 'published' || l.status === 'active')
    .sort((a, b) => formatDayladauRoomName(a).localeCompare(formatDayladauRoomName(b), 'vi'));

  for (let idx = 0; idx < sortedListings.length; idx++) {
    const listing = sortedListings[idx];
    const roomName = formatDayladauRoomName(listing);
    const roomNum = extractRoomNumber(roomName);
    const parsedImages = parseDayladauImageUrls(listing.picture_urls);
    const parsedThumbs = parseDayladauImageUrls(listing.thumbnail_urls);
    const bestImages = parsedImages.length > 0 ? parsedImages : parsedThumbs;

    // 1. Exact externalListingId match
    let matched = existingRooms.find(
      (r) =>
        r.externalSource === DAYLADAU_EXTERNAL_SOURCE &&
        r.externalListingId === listing.id
    );

    // 2. Fallback match by room number inside Đào Tấn property (e.g. "Phòng 101 Đào Tấn" <-> "101 Đào Tấn")
    if (!matched && roomNum) {
      matched = existingRooms.find(
        (r) =>
          !usedRoomIds.has(r.id) &&
          !r.externalListingId &&
          r.propertyId === property.id &&
          extractRoomNumber(r.name) === roomNum
      );
    }

    if (matched) {
      usedRoomIds.add(matched.id);
      const needsLink =
        matched.externalSource !== DAYLADAU_EXTERNAL_SOURCE ||
        matched.externalListingId !== listing.id;
      const needsImages = matched.images.length === 0 && bestImages.length > 0;
      if (needsLink || needsImages) {
        await prisma.room.update({
          where: { id: matched.id },
          data: {
            externalSource: DAYLADAU_EXTERNAL_SOURCE,
            externalListingId: listing.id,
            ...(needsImages ? { images: bestImages.slice(0, 12) } : {}),
          },
        });
      }
      roomByListingId.set(listing.id, matched.id);
      roomsMapped++;
    } else {
      const created = await prisma.room.create({
        data: {
          propertyId: property.id,
          name: roomName.startsWith('Phòng') ? roomName : `Phòng ${roomName}`,
          nameEn: roomNum ? `Room ${roomNum} Dao Tan` : roomName,
          description: listing.name || `Căn hộ ${roomName} tại 23 Residence Đào Tấn.`,
          descriptionEn: listing.name || `Room ${roomName} at 23 Residence Dao Tan.`,
          price:
            typeof listing.price === 'number' && listing.price > 0
              ? listing.price
              : 729000,
          capacity: 2,
          images: bestImages.slice(0, 12),
          status: 'AVAILABLE',
          roomType: 'STUDIO',
          bedType: (listing.beds ?? 1) >= 2 ? '2 Giường Queen' : '1 Giường Queen',
          sortOrder: idx + 1,
          allowOnlineBooking: true,
          externalSource: DAYLADAU_EXTERNAL_SOURCE,
          externalListingId: listing.id,
        },
      });
      existingRooms.push(created);
      usedRoomIds.add(created.id);
      roomByListingId.set(listing.id, created.id);
      roomsCreated++;
    }
  }

  return { roomByListingId, roomsMapped, roomsCreated };
}

async function resolveOrCreateGuestForDayladau(item: DayladauCalendarItem) {
  const { phone, email } = buildDayladauGuestIdentifiers(item);
  const { firstName, lastName } = splitVietnameseGuestName(item.guest_name);

  const existing = await prisma.guest.findFirst({
    where: { OR: [{ phone }, { email }] },
  });

  if (existing) {
    // Only update placeholder names if Dayladau gives a real name
    if (item.guest_name?.trim() && existing.firstName === 'Dayladau') {
      return prisma.guest.update({
        where: { id: existing.id },
        data: { firstName, lastName },
      });
    }
    return existing;
  }

  try {
    return await prisma.guest.create({
      data: {
        phone,
        email,
        firstName,
        lastName,
        country: 'Vietnam',
        totalStays: 1,
      },
    });
  } catch {
    // Handle concurrent creation race (P2002)
    const retry = await prisma.guest.findFirst({
      where: { OR: [{ phone }, { email }] },
    });
    if (retry) return retry;
    throw new Error('DAYLADAU_GUEST_CREATE_FAILED');
  }
}

function buildExternalMeta(item: DayladauCalendarItem): Prisma.InputJsonValue {
  return {
    rawSource: item.source ?? null,
    rawType: item.type ?? null,
    confirmationCode: item.platform_detail?.confirmation_code ?? null,
    statusKey: item.platform_detail?.user_facing_status_key ?? null,
    numberOfGuests: item.number_of_guests ?? null,
    saleName: item.sale_name ?? null,
    salePhone: item.sale_phone ?? null,
    isBlockSync: Boolean(item.is_block_sync),
    earnings: item.platform_detail?.earnings ?? null,
    dayladauUpdatedAt: item.updated_at ?? null,
  };
}

let inFlightSyncPromise: Promise<DayladauSyncSummary> | null = null;

export async function syncDayladauToDb(options?: {
  mode?: 'manual' | 'auto' | 'cron';
  daysBack?: number;
  daysAhead?: number;
  maxAgeMs?: number;
}): Promise<DayladauSyncSummary> {
  const mode = options?.mode ?? 'manual';
  const daysBack = options?.daysBack ?? 2;
  const daysAhead = options?.daysAhead ?? 60;
  const maxAgeMs = options?.maxAgeMs ?? DEFAULT_SYNC_TTL_MS;

  if (mode === 'auto' && inFlightSyncPromise) {
    return inFlightSyncPromise;
  }

  const run = async (): Promise<DayladauSyncSummary> => {
    const startedAt = Date.now();
    const now = new Date();
    const windowStart = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);
    const windowEnd = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);

    // Check throttle + lightweight serverless lease for auto mode
    if (mode === 'auto') {
      const setting = await prisma.siteSetting.findUnique({
        where: { id: 'default' },
        select: {
          lastDayladauSyncAt: true,
          lastDayladauSyncStatus: true,
          updatedAt: true,
        },
      });
      const leaseActive =
        setting?.lastDayladauSyncStatus === 'SYNCING' &&
        now.getTime() - setting.updatedAt.getTime() < 30_000;
      if (leaseActive || shouldSkipAutoSync(setting?.lastDayladauSyncAt, maxAgeMs, now)) {
        return {
          mode,
          ranAt: now.toISOString(),
          windowStart: windowStart.toISOString(),
          windowEnd: windowEnd.toISOString(),
          roomsMapped: 0,
          roomsCreated: 0,
          totalFetched: 0,
          createdBookings: 0,
          updatedBookings: 0,
          cancelledBookings: 0,
          skippedCancelled: 0,
          blocksSynced: 0,
          blocksRemoved: 0,
          durationMs: Date.now() - startedAt,
          skippedThrottle: true,
        };
      }
      await prisma.siteSetting.upsert({
        where: { id: 'default' },
        update: { lastDayladauSyncStatus: 'SYNCING' },
        create: { id: 'default', lastDayladauSyncStatus: 'SYNCING' },
      });
    }

    try {
      const { token, hostId } = await dayladauLogin();
      const [listings, calendars] = await Promise.all([
        fetchDayladauListings(token, hostId),
        fetchDayladauCalendars(
          token,
          hostId,
          windowStart.getTime(),
          windowEnd.getTime()
        ),
      ]);

      const { roomByListingId, roomsMapped, roomsCreated } =
        await mapOrCreateRoomsForListings(listings);

      let createdBookings = 0;
      let updatedBookings = 0;
      let cancelledBookings = 0;
      let skippedCancelled = 0;
      let blocksSynced = 0;
      let blocksRemoved = 0;

      const seenBookingExternalIds = new Set<string>();
      const seenBlockExternalIds = new Set<string>();

      for (const item of calendars) {
        if (!item.id || !item.listing_id) continue;
        const roomId = roomByListingId.get(item.listing_id);
        if (!roomId) continue;

        const checkIn = new Date(item.start_time);
        const checkOut = new Date(item.end_time);
        if (
          Number.isNaN(checkIn.getTime()) ||
          Number.isNaN(checkOut.getTime()) ||
          checkOut <= checkIn
        ) {
          continue;
        }

        const kind = classifyDayladauItem(item);

        if (kind === 'CANCELLED') {
          const existingBooking = await prisma.booking.findFirst({
            where: {
              externalSource: DAYLADAU_EXTERNAL_SOURCE,
              externalId: item.id,
            },
            select: { id: true, status: true },
          });
          if (existingBooking && existingBooking.status !== 'CANCELLED') {
            await prisma.booking.update({
              where: { id: existingBooking.id },
              data: {
                status: 'CANCELLED',
                expiresAt: null,
                externalMeta: buildExternalMeta(item),
              },
            });
            cancelledBookings++;
          } else {
            skippedCancelled++;
          }
          seenBookingExternalIds.add(item.id);
          continue;
        }

        if (kind === 'BLOCK') {
          seenBlockExternalIds.add(item.id);
          const existingBlock = await prisma.roomBlock.findFirst({
            where: {
              externalSource: DAYLADAU_EXTERNAL_SOURCE,
              externalId: item.id,
            },
          });
          const reason = item.notes?.trim()
            ? `[Dayladau] ${item.notes.trim()}`
            : `[Dayladau] Khóa lịch`;
          if (existingBlock) {
            await prisma.roomBlock.update({
              where: { id: existingBlock.id },
              data: { roomId, startAt: checkIn, endAt: checkOut, reason },
            });
          } else {
            try {
              await prisma.roomBlock.create({
                data: {
                  roomId,
                  startAt: checkIn,
                  endAt: checkOut,
                  reason,
                  externalSource: DAYLADAU_EXTERNAL_SOURCE,
                  externalId: item.id,
                },
              });
            } catch (err) {
              if ((err as { code?: string })?.code === 'P2002') {
                const raced = await prisma.roomBlock.findFirst({
                  where: {
                    externalSource: DAYLADAU_EXTERNAL_SOURCE,
                    externalId: item.id,
                  },
                });
                if (raced) {
                  await prisma.roomBlock.update({
                    where: { id: raced.id },
                    data: { roomId, startAt: checkIn, endAt: checkOut, reason },
                  });
                }
              } else {
                throw err;
              }
            }
          }
          blocksSynced++;
          continue;
        }

        // Active BOOKING
        seenBookingExternalIds.add(item.id);
        const normalizedSource = normalizeDayladauSource(item.source);
        const totalPrice =
          typeof item.amount === 'number' && Number.isFinite(item.amount)
            ? Math.max(0, Math.round(item.amount))
            : 0;
        const durationHours = (checkOut.getTime() - checkIn.getTime()) / 3_600_000;
        const inferredType =
          durationHours <= 3.5
            ? '2_HOURS'
            : durationHours <= 5
              ? '4_HOURS'
              : durationHours <= 10
                ? 'DAYTIME'
                : durationHours <= 14
                  ? 'OVERNIGHT'
                  : 'DAILY';

        const isPast = checkOut.getTime() <= now.getTime();
        const isCurrent =
          checkIn.getTime() <= now.getTime() && checkOut.getTime() > now.getTime();
        const targetStatus = isPast
          ? 'CHECKED_OUT'
          : isCurrent
            ? 'CHECKED_IN'
            : 'CONFIRMED';

        const existingBooking = await prisma.booking.findFirst({
          where: {
            externalSource: DAYLADAU_EXTERNAL_SOURCE,
            externalId: item.id,
          },
          select: { id: true, status: true },
        });

        const externalMeta = buildExternalMeta(item);
        const note = item.notes?.trim() || null;

        if (existingBooking) {
          // Preserve manual CHECKED_OUT / NO_SHOW if admin already updated locally unless still upcoming
          const nextStatus =
            existingBooking.status === 'CHECKED_OUT' ||
            existingBooking.status === 'NO_SHOW'
              ? existingBooking.status
              : targetStatus;

          await prisma.booking.update({
            where: { id: existingBooking.id },
            data: {
              roomId,
              checkIn,
              checkOut,
              totalPrice,
              source: normalizedSource,
              bookingType: inferredType,
              status: nextStatus,
              expiresAt: null,
              note,
              externalMeta,
            },
          });
          updatedBookings++;
        } else {
          const guest = await resolveOrCreateGuestForDayladau(item);
          try {
            await prisma.booking.create({
              data: {
                roomId,
                guestId: guest.id,
                bookingType: inferredType,
                checkIn,
                checkOut,
                totalPrice,
                paymentStatus: totalPrice > 0 ? 'PAID' : 'UNPAID',
                status: targetStatus,
                source: normalizedSource,
                expiresAt: null,
                note,
                specialReq: note,
                externalSource: DAYLADAU_EXTERNAL_SOURCE,
                externalId: item.id,
                externalMeta,
              },
            });
            createdBookings++;
          } catch (err) {
            if ((err as { code?: string })?.code === 'P2002') {
              const raced = await prisma.booking.findFirst({
                where: {
                  externalSource: DAYLADAU_EXTERNAL_SOURCE,
                  externalId: item.id,
                },
                select: { id: true, status: true },
              });
              if (raced) {
                await prisma.booking.update({
                  where: { id: raced.id },
                  data: {
                    roomId,
                    checkIn,
                    checkOut,
                    totalPrice,
                    source: normalizedSource,
                    bookingType: inferredType,
                    status:
                      raced.status === 'CHECKED_OUT' || raced.status === 'NO_SHOW'
                        ? raced.status
                        : targetStatus,
                    expiresAt: null,
                    note,
                    externalMeta,
                  },
                });
                updatedBookings++;
              }
            } else {
              throw err;
            }
          }
        }
      }

      // Reconcile Dayladau bookings within the synced window that disappeared from Dayladau API
      const staleBookings = await prisma.booking.findMany({
        where: {
          externalSource: DAYLADAU_EXTERNAL_SOURCE,
          status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] },
          checkIn: { gte: windowStart, lte: windowEnd },
          externalId: { not: null },
        },
        select: { id: true, externalId: true },
      });
      for (const b of staleBookings) {
        if (b.externalId && !seenBookingExternalIds.has(b.externalId)) {
          await prisma.booking.update({
            where: { id: b.id },
            data: { status: 'CANCELLED', expiresAt: null },
          });
          cancelledBookings++;
        }
      }

      // Reconcile Dayladau blocks within the synced window that disappeared
      const staleBlocks = await prisma.roomBlock.findMany({
        where: {
          externalSource: DAYLADAU_EXTERNAL_SOURCE,
          startAt: { gte: windowStart, lte: windowEnd },
          externalId: { not: null },
        },
        select: { id: true, externalId: true },
      });
      for (const blk of staleBlocks) {
        if (blk.externalId && !seenBlockExternalIds.has(blk.externalId)) {
          await prisma.roomBlock.delete({ where: { id: blk.id } });
          blocksRemoved++;
        }
      }

      const summary: DayladauSyncSummary = {
        mode,
        ranAt: new Date().toISOString(),
        windowStart: windowStart.toISOString(),
        windowEnd: windowEnd.toISOString(),
        roomsMapped,
        roomsCreated,
        totalFetched: calendars.length,
        createdBookings,
        updatedBookings,
        cancelledBookings,
        skippedCancelled,
        blocksSynced,
        blocksRemoved,
        durationMs: Date.now() - startedAt,
      };

      await prisma.siteSetting.upsert({
        where: { id: 'default' },
        update: {
          lastDayladauSyncAt: new Date(),
          lastDayladauSyncStatus: 'OK',
          lastDayladauSyncSummary: summary as unknown as Prisma.InputJsonValue,
        },
        create: {
          id: 'default',
          lastDayladauSyncAt: new Date(),
          lastDayladauSyncStatus: 'OK',
          lastDayladauSyncSummary: summary as unknown as Prisma.InputJsonValue,
        },
      });

      return summary;
    } catch (err) {
      const errorCode =
        err instanceof Error ? err.message : 'DAYLADAU_SYNC_ERROR';
      const failedSummary: DayladauSyncSummary = {
        mode,
        ranAt: new Date().toISOString(),
        windowStart: windowStart.toISOString(),
        windowEnd: windowEnd.toISOString(),
        roomsMapped: 0,
        roomsCreated: 0,
        totalFetched: 0,
        createdBookings: 0,
        updatedBookings: 0,
        cancelledBookings: 0,
        skippedCancelled: 0,
        blocksSynced: 0,
        blocksRemoved: 0,
        durationMs: Date.now() - startedAt,
        error: errorCode,
      };
      try {
        await prisma.siteSetting.upsert({
          where: { id: 'default' },
          update: {
            lastDayladauSyncStatus: `ERROR:${errorCode.slice(0, 80)}`,
            lastDayladauSyncSummary:
              failedSummary as unknown as Prisma.InputJsonValue,
          },
          create: {
            id: 'default',
            lastDayladauSyncStatus: `ERROR:${errorCode.slice(0, 80)}`,
            lastDayladauSyncSummary:
              failedSummary as unknown as Prisma.InputJsonValue,
          },
        });
      } catch {
        // Ignore status write error
      }
      throw err;
    }
  };

  const promise = run();
  if (mode === 'auto') {
    inFlightSyncPromise = promise.finally(() => {
      inFlightSyncPromise = null;
    });
    return inFlightSyncPromise;
  }
  return promise;
}

/**
 * Best-effort auto-sync helper for public availability, search, checkout, and admin calendar.
 * Never throws so Dayladau outages never break the website.
 */
export async function ensureDayladauFresh(
  maxAgeMs: number = DEFAULT_SYNC_TTL_MS
): Promise<DayladauSyncSummary | null> {
  if (!process.env.DAYLADAU_USERNAME || !process.env.DAYLADAU_PASSWORD) {
    return null;
  }
  try {
    return await syncDayladauToDb({ mode: 'auto', maxAgeMs });
  } catch (err) {
    console.error('ensureDayladauFresh failed:', err instanceof Error ? err.message : err);
    return null;
  }
}
