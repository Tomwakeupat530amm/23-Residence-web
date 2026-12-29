import Link from 'next/link';
import {
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Lock,
} from 'lucide-react';
import { prisma } from '@/lib/prisma';
import {
  ensureDayladauFresh,
  type DayladauSyncSummary,
} from '@/lib/dayladau';
import {
  addDaysToDateStr,
  buildActiveBookingOverlapWhere,
  getVietnamTodayStr,
  parseVietnamDateTime,
} from '@/lib/booking';
import RoomBlocksPanel, {
  type RoomBlockItem,
  type RoomBlockRoomOption,
} from '@/components/admin/RoomBlocksPanel';
import CalendarGrid, {
  type CalendarMoveRoomOption,
  type CalendarProperty,
  type DayladauSyncStatusInfo,
} from './CalendarGrid';

export const dynamic = 'force-dynamic';

function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function asRecordOrNull(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // Auto-sync Dayladau when stale (> 2 min); never throws
  await ensureDayladauFresh();

  const resolvedParams = await searchParams;
  const startParam = resolvedParams.start;
  const propertyParam = resolvedParams.property;
  const daysParam = resolvedParams.days;
  const viewParam = resolvedParams.view;

  const startDateStrParam = Array.isArray(startParam)
    ? startParam[0]
    : startParam;
  const rawPropertyId = Array.isArray(propertyParam)
    ? propertyParam[0]
    : propertyParam;
  const rawDays = Array.isArray(daysParam) ? daysParam[0] : daysParam;
  const rawView = Array.isArray(viewParam) ? viewParam[0] : viewParam;

  const daysCount: 15 | 30 = rawDays === '30' ? 30 : 15;
  const viewMode: 'day' | 'hour' = rawView === 'hour' ? 'hour' : 'day';

  const now = new Date();
  const nowIso = now.toISOString();
  const todayDate = getVietnamTodayStr(now);

  let activeStartStr = todayDate;
  if (startDateStrParam && /^\d{4}-\d{2}-\d{2}$/.test(startDateStrParam)) {
    try {
      parseVietnamDateTime(startDateStrParam, '00:00');
      activeStartStr = startDateStrParam;
    } catch {
      activeStartStr = todayDate;
    }
  }

  const startDate = parseVietnamDateTime(activeStartStr, '00:00');
  const windowDays = viewMode === 'hour' ? 2 : daysCount;
  const endDateStr = addDaysToDateStr(activeStartStr, windowDays);
  const endDate = parseVietnamDateTime(endDateStr, '00:00');
  const lastDisplayDateStr = addDaysToDateStr(activeStartStr, windowDays - 1);

  const [allProperties, siteSetting, allRoomsRaw] = await Promise.all([
    prisma.property.findMany({
      select: {
        id: true,
        name: true,
      },
      orderBy: {
        name: 'asc',
      },
    }),
    prisma.siteSetting.findUnique({
      where: { id: 'default' },
      select: {
        lastDayladauSyncAt: true,
        lastDayladauSyncStatus: true,
        lastDayladauSyncSummary: true,
        slotStepMinutes: true,
        cleaningBufferMinutes: true,
      },
    }),
    prisma.room.findMany({
      select: {
        id: true,
        name: true,
        status: true,
        propertyId: true,
        property: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [
        { property: { name: 'asc' } },
        { sortOrder: 'asc' },
        { name: 'asc' },
      ],
    }),
  ]);

  const selectedPropertyId =
    rawPropertyId && allProperties.some((p) => p.id === rawPropertyId)
      ? rawPropertyId
      : undefined;

  const [propertiesRaw, roomBlocksRaw] = await Promise.all([
    prisma.property.findMany({
      where: selectedPropertyId ? { id: selectedPropertyId } : undefined,
      orderBy: {
        name: 'asc',
      },
      include: {
        rooms: {
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          include: {
            bookings: {
              where: buildActiveBookingOverlapWhere(startDate, endDate, now),
              include: { guest: true },
              orderBy: { checkIn: 'asc' },
            },
            blocks: {
              where: {
                startAt: { lt: endDate },
                endAt: { gt: startDate },
              },
              orderBy: { startAt: 'asc' },
            },
          },
        },
      },
    }),
    prisma.roomBlock.findMany({
      where: {
        endAt: { gte: startDate },
        ...(selectedPropertyId
          ? { room: { propertyId: selectedPropertyId } }
          : {}),
      },
      include: {
        room: {
          select: {
            id: true,
            name: true,
            property: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        startAt: 'asc',
      },
    }),
  ]);

  // Serialize all Dates to ISO strings for zero UTC/hydration bugs
  const serializedProperties: CalendarProperty[] = propertiesRaw.map((prop) => ({
    id: prop.id,
    name: prop.name,
    rooms: prop.rooms.map((room) => ({
      id: room.id,
      propertyId: room.propertyId,
      name: room.name,
      price: room.price,
      price2h: room.price2h,
      price4h: room.price4h,
      priceDaytime: room.priceDaytime,
      priceOvernight: room.priceOvernight,
      weekendMultiplier: room.weekendMultiplier,
      status: room.status,
      images: room.images,
      bookings: room.bookings.map((b) => ({
        id: b.id,
        roomId: b.roomId,
        bookingType: b.bookingType,
        checkIn: b.checkIn.toISOString(),
        checkOut: b.checkOut.toISOString(),
        totalPrice: b.totalPrice,
        specialReq: b.specialReq,
        paymentStatus: b.paymentStatus,
        status: b.status,
        source: b.source,
        expiresAt: b.expiresAt ? b.expiresAt.toISOString() : null,
        note: b.note,
        externalSource: b.externalSource,
        externalId: b.externalId,
        externalMeta: asRecordOrNull(b.externalMeta),
        createdAt: b.createdAt.toISOString(),
        guest: {
          id: b.guest.id,
          firstName: b.guest.firstName,
          lastName: b.guest.lastName,
          phone: b.guest.phone,
          email: b.guest.email,
        },
      })),
      blocks: room.blocks.map((blk) => ({
        id: blk.id,
        roomId: blk.roomId,
        startAt: blk.startAt.toISOString(),
        endAt: blk.endAt.toISOString(),
        reason: blk.reason,
        externalSource: blk.externalSource,
        externalId: blk.externalId,
        createdAt: blk.createdAt.toISOString(),
      })),
    })),
  }));

  const serializedRoomBlocks: RoomBlockItem[] = roomBlocksRaw.map((block) => ({
    id: block.id,
    roomId: block.roomId,
    startAt: block.startAt.toISOString(),
    endAt: block.endAt.toISOString(),
    reason: block.reason,
    createdAt: block.createdAt.toISOString(),
    room: {
      id: block.room.id,
      name: block.room.name,
      property: {
        id: block.room.property.id,
        name: block.room.property.name,
      },
    },
  }));

  const activeRoomsForBlocks: RoomBlockRoomOption[] = propertiesRaw.flatMap(
    (prop) =>
      prop.rooms
        .filter((room) => room.status !== 'MAINTENANCE')
        .map((room) => ({
          id: room.id,
          name: room.name,
          status: room.status,
          property: {
            id: prop.id,
            name: prop.name,
          },
        }))
  );

  const allRoomsForMove: CalendarMoveRoomOption[] = allRoomsRaw.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    propertyId: r.property.id,
    propertyName: r.property.name,
  }));

  const syncInfo: DayladauSyncStatusInfo = {
    lastSyncAt: siteSetting?.lastDayladauSyncAt
      ? siteSetting.lastDayladauSyncAt.toISOString()
      : null,
    status: siteSetting?.lastDayladauSyncStatus ?? null,
    summary: asRecordOrNull(
      siteSetting?.lastDayladauSyncSummary
    ) as Partial<DayladauSyncSummary> | null,
    slotStepMinutes: siteSetting?.slotStepMinutes ?? 60,
    cleaningBufferMinutes: siteSetting?.cleaningBufferMinutes ?? 60,
  };

  const totalRoomsShown = propertiesRaw.reduce(
    (sum, prop) => sum + prop.rooms.length,
    0
  );
  const activeRoomsShown = propertiesRaw.reduce(
    (sum, prop) =>
      sum + prop.rooms.filter((room) => room.status !== 'MAINTENANCE').length,
    0
  );

  const buildHref = (overrides: {
    start?: string;
    property?: string | undefined;
    days?: 15 | 30;
    view?: 'day' | 'hour';
  }) => {
    const params = new URLSearchParams();
    const nextStart =
      overrides.start !== undefined ? overrides.start : activeStartStr;
    const nextProperty =
      'property' in overrides ? overrides.property : selectedPropertyId;
    const nextDays = overrides.days !== undefined ? overrides.days : daysCount;
    const nextView = overrides.view !== undefined ? overrides.view : viewMode;

    if (nextStart) params.set('start', nextStart);
    if (nextProperty) params.set('property', nextProperty);
    if (nextView === 'hour') {
      params.set('view', 'hour');
    } else if (nextDays !== 15) {
      params.set('days', String(nextDays));
    }

    const query = params.toString();
    return query ? `/admin/calendar?${query}` : '/admin/calendar';
  };

  const stepDays = viewMode === 'hour' ? 1 : 7;
  const prevDate = addDaysToDateStr(activeStartStr, -stepDays);
  const nextDate = addDaysToDateStr(activeStartStr, stepDays);

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-heading font-bold text-[#171310]">
            Lịch phòng{' '}
            <span className="text-base font-sans font-medium text-stone-500">
              ({viewMode === 'hour' ? '48 giờ' : `${daysCount} ngày`})
            </span>
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone-500">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-[#cba858]" />
              <span>
                {formatDisplayDate(activeStartStr)} –{' '}
                {formatDisplayDate(lastDisplayDateStr)} (Giờ VN)
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-stone-400" />
              <span>
                Hiển thị{' '}
                <strong className="font-semibold text-[#171310]">
                  {activeRoomsShown}
                </strong>
                {activeRoomsShown !== totalRoomsShown
                  ? `/${totalRoomsShown}`
                  : ''}{' '}
                phòng hoạt động ({propertiesRaw.length} cơ sở)
              </span>
            </span>
            <a
              href="#room-blocks"
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                serializedRoomBlocks.length > 0
                  ? 'bg-[#171310] text-[#e3c882] ring-1 ring-[#cba858]/40 hover:bg-[#2C261F]'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              <Lock className="w-3 h-3" />
              <span>{serializedRoomBlocks.length} khóa giờ</span>
            </a>
          </div>
        </div>

        {/* Date Navigation Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={buildHref({ start: todayDate })}
            className={`px-3.5 py-1.5 text-sm rounded-xl border font-semibold transition-colors ${
              activeStartStr === todayDate
                ? 'bg-[#171310] border-[#171310] text-[#e3c882]'
                : 'bg-white border-stone-200 hover:border-[#cba858] text-[#171310]'
            }`}
          >
            Hôm nay
          </Link>

          <div className="inline-flex rounded-xl border border-stone-200 overflow-hidden bg-white shadow-2xs">
            <Link
              href={buildHref({ start: prevDate })}
              className="px-3 py-1.5 hover:bg-[#FDFBF7] text-[#171310] border-r border-stone-200 inline-flex items-center gap-1 text-xs font-medium"
              title={`Lùi ${stepDays} ngày`}
              aria-label={`Lùi ${stepDays} ngày`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">-{stepDays}N</span>
            </Link>
            <Link
              href={buildHref({ start: nextDate })}
              className="px-3 py-1.5 hover:bg-[#FDFBF7] text-[#171310] inline-flex items-center gap-1 text-xs font-medium"
              title={`Tiến ${stepDays} ngày`}
              aria-label={`Tiến ${stepDays} ngày`}
            >
              <span className="hidden sm:inline">+{stepDays}N</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Quick Property Filter Links */}
      {allProperties.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-stone-500 mr-1">
            Lọc cơ sở:
          </span>
          <Link
            href={buildHref({ property: undefined })}
            className={`px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors ${
              !selectedPropertyId
                ? 'bg-[#171310] text-[#e3c882] border-[#171310]'
                : 'bg-white text-stone-700 border-stone-200 hover:border-[#cba858]'
            }`}
          >
            Tất cả ({allProperties.length})
          </Link>
          {allProperties.map((prop) => {
            const isSelected = selectedPropertyId === prop.id;
            return (
              <Link
                key={prop.id}
                href={buildHref({ property: prop.id })}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors ${
                  isSelected
                    ? 'bg-[#cba858] text-[#171310] border-[#cba858]'
                    : 'bg-white text-stone-700 border-stone-200 hover:border-[#cba858]'
                }`}
              >
                {prop.name}
              </Link>
            );
          })}
        </div>
      )}

      {/* Client Calendar Grid */}
      <CalendarGrid
        properties={serializedProperties}
        allRooms={allRoomsForMove}
        startDateStr={activeStartStr}
        todayDateStr={todayDate}
        nowIso={nowIso}
        daysCount={daysCount}
        viewMode={viewMode}
        selectedPropertyId={selectedPropertyId}
        syncInfo={syncInfo}
      />

      {/* Maintenance / Manual Hour-level Room Blocks */}
      <RoomBlocksPanel
        blocks={serializedRoomBlocks}
        rooms={activeRoomsForBlocks}
        nowIso={nowIso}
      />
    </div>
  );
}
