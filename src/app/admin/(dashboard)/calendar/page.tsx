import { prisma } from '@/lib/prisma';
import CalendarGrid from './CalendarGrid';
import RoomBlocksPanel, {
  type RoomBlockItem,
  type RoomBlockRoomOption,
} from '@/components/admin/RoomBlocksPanel';
import Link from 'next/link';
import {
  addDaysToDateStr,
  buildActiveBookingOverlapWhere,
  getVietnamTodayStr,
  parseVietnamDateTime,
} from '@/lib/booking';
import {
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Lock,
} from 'lucide-react';

function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const resolvedParams = await searchParams;
  const startParam = resolvedParams.start;
  const propertyParam = resolvedParams.property;
  const daysParam = resolvedParams.days;

  const startDateStrParam = Array.isArray(startParam)
    ? startParam[0]
    : startParam;
  const rawPropertyId = Array.isArray(propertyParam)
    ? propertyParam[0]
    : propertyParam;
  const rawDays = Array.isArray(daysParam) ? daysParam[0] : daysParam;

  const daysCount: 15 | 30 = rawDays === '30' ? 30 : 15;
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
  const endDateStr = addDaysToDateStr(activeStartStr, daysCount);
  const endDate = parseVietnamDateTime(endDateStr, '00:00');
  const lastDisplayDateStr = addDaysToDateStr(activeStartStr, daysCount - 1);

  const allProperties = await prisma.property.findMany({
    select: {
      id: true,
      name: true,
    },
    orderBy: {
      name: 'asc',
    },
  });

  const selectedPropertyId =
    rawPropertyId && allProperties.some((p) => p.id === rawPropertyId)
      ? rawPropertyId
      : undefined;

  const [properties, roomBlocksRaw] = await Promise.all([
    prisma.property.findMany({
      where: selectedPropertyId ? { id: selectedPropertyId } : undefined,
      orderBy: {
        name: 'asc',
      },
      include: {
        rooms: {
          orderBy: {
            name: 'asc',
          },
          include: {
            bookings: {
              where: buildActiveBookingOverlapWhere(startDate, endDate),
              include: { guest: true },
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

  const activeRoomsForBlocks: RoomBlockRoomOption[] = properties.flatMap(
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

  const totalRoomsShown = properties.reduce(
    (sum, prop) => sum + prop.rooms.length,
    0
  );
  const activeRoomsShown = properties.reduce(
    (sum, prop) =>
      sum + prop.rooms.filter((room) => room.status !== 'MAINTENANCE').length,
    0
  );

  const buildHref = (overrides: {
    start?: string;
    property?: string | undefined;
    days?: 15 | 30;
  }) => {
    const params = new URLSearchParams();
    const nextStart =
      overrides.start !== undefined ? overrides.start : activeStartStr;
    const nextProperty =
      'property' in overrides ? overrides.property : selectedPropertyId;
    const nextDays = overrides.days !== undefined ? overrides.days : daysCount;

    if (nextStart) params.set('start', nextStart);
    if (nextProperty) params.set('property', nextProperty);
    if (nextDays !== 15) params.set('days', String(nextDays));

    const query = params.toString();
    return query ? `/admin/calendar?${query}` : '/admin/calendar';
  };

  const prevDate = addDaysToDateStr(activeStartStr, -7);
  const nextDate = addDaysToDateStr(activeStartStr, 7);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Lịch phòng ({daysCount} Ngày)
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-primary-gold" />
              <span>
                {formatDisplayDate(activeStartStr)} –{' '}
                {formatDisplayDate(lastDisplayDateStr)} (Giờ VN)
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-gray-400" />
              <span>
                Hiển thị{' '}
                <strong className="font-semibold text-gray-800">
                  {activeRoomsShown}
                </strong>
                {activeRoomsShown !== totalRoomsShown
                  ? `/${totalRoomsShown}`
                  : ''}{' '}
                phòng đang hoạt động ({properties.length} cơ sở)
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

        <div className="flex flex-wrap items-center gap-2">
          {/* Days toggle (15 / 30) */}
          <div className="inline-flex rounded border border-gray-300 overflow-hidden bg-white text-sm">
            <Link
              href={buildHref({ days: 15 })}
              className={`px-3 py-1.5 font-medium border-r border-gray-300 transition-colors ${
                daysCount === 15
                  ? 'bg-primary-gold text-white'
                  : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              15 ngày
            </Link>
            <Link
              href={buildHref({ days: 30 })}
              className={`px-3 py-1.5 font-medium transition-colors ${
                daysCount === 30
                  ? 'bg-primary-gold text-white'
                  : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              30 ngày
            </Link>
          </div>

          <Link
            href={buildHref({ start: todayDate })}
            className={`px-3 py-1.5 text-sm border rounded font-medium transition-colors ${
              activeStartStr === todayDate
                ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                : 'bg-white border-gray-300 hover:bg-gray-50 text-gray-700'
            }`}
          >
            Hôm nay
          </Link>

          <div className="inline-flex rounded border border-gray-300 overflow-hidden bg-white">
            <Link
              href={buildHref({ start: prevDate })}
              className="px-2.5 py-1.5 hover:bg-gray-50 text-gray-700 border-r border-gray-300 inline-flex items-center"
              title="Lùi 7 ngày"
              aria-label="Lùi 7 ngày"
            >
              <ChevronLeft className="w-4 h-4" />
            </Link>
            <Link
              href={buildHref({ start: nextDate })}
              className="px-2.5 py-1.5 hover:bg-gray-50 text-gray-700 inline-flex items-center"
              title="Tiến 7 ngày"
              aria-label="Tiến 7 ngày"
            >
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Quick Property Filter Links */}
      {allProperties.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-gray-500 mr-1">
            Lọc cơ sở:
          </span>
          <Link
            href={buildHref({ property: undefined })}
            className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors ${
              !selectedPropertyId
                ? 'bg-gray-900 text-white border-gray-900'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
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
                className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors ${
                  isSelected
                    ? 'bg-primary-gold text-white border-primary-gold'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                }`}
              >
                {prop.name}
              </Link>
            );
          })}
        </div>
      )}

      {/* Client Component */}
      <CalendarGrid
        properties={properties}
        startDate={startDate}
        daysCount={daysCount}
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
