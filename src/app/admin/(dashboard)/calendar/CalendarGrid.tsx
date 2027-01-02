'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Unlock,
  X,
} from 'lucide-react';
import { syncDayladauNow } from '../../dayladau.actions';
import { deleteRoomBlock } from '@/app/admin/deep.actions';
import type { DayladauSyncSummary } from '@/lib/dayladau';
import {
  addDaysToDateStr,
  formatVietnamDateTime,
  getVietnamDateParts,
  isHoldExpired,
  parseVietnamDateTime,
} from '@/lib/booking';
import BookingDetailsModal from './BookingDetailsModal';
import CreateBookingModal from './CreateBookingModal';

export interface CalendarGuest {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
}

export interface CalendarBooking {
  id: string;
  roomId: string;
  bookingType: string;
  checkIn: string;
  checkOut: string;
  totalPrice: number;
  specialReq: string | null;
  paymentStatus: string;
  status: string;
  source: string;
  expiresAt: string | null;
  note: string | null;
  externalSource: string | null;
  externalId: string | null;
  externalMeta: Record<string, unknown> | null;
  createdAt: string;
  guest: CalendarGuest;
}

export interface CalendarRoomBlock {
  id: string;
  roomId: string;
  startAt: string;
  endAt: string;
  reason: string | null;
  externalSource: string | null;
  externalId: string | null;
  createdAt: string;
}

export interface CalendarRoom {
  id: string;
  propertyId: string;
  name: string;
  price: number;
  price2h: number | null;
  price4h: number | null;
  priceDaytime: number | null;
  priceOvernight: number | null;
  weekendMultiplier: number;
  status: string;
  images: string[];
  bookings: CalendarBooking[];
  blocks: CalendarRoomBlock[];
}

export interface CalendarProperty {
  id: string;
  name: string;
  rooms: CalendarRoom[];
}

export interface CalendarMoveRoomOption {
  id: string;
  name: string;
  status: string;
  propertyId: string;
  propertyName: string;
}

export interface DayladauSyncStatusInfo {
  lastSyncAt: string | null;
  status: string | null;
  summary: Partial<DayladauSyncSummary> | null;
  slotStepMinutes: number;
  cleaningBufferMinutes: number;
}

type SourceFilterKey =
  | 'ALL'
  | 'DAYLADAU'
  | 'AIRBNB'
  | 'CTV_TA'
  | 'GO2JOY'
  | 'WEBSITE'
  | 'DIRECT'
  | 'BLOCKS';

interface CalendarGridProps {
  properties: CalendarProperty[];
  allRooms: CalendarMoveRoomOption[];
  startDateStr: string;
  focusDateStr: string;
  todayDateStr: string;
  nowIso: string;
  daysCount: 15 | 30;
  loadedDays: number;
  viewMode: 'day' | 'hour';
  selectedPropertyId?: string;
  syncInfo: DayladauSyncStatusInfo;
}

const DAY_CELL_WIDTH_15 = 92;
const DAY_CELL_WIDTH_30 = 54;
const HOUR_CELL_WIDTH = 44;
const DRAG_THRESHOLD_PX = 6;
const EDGE_THRESHOLD_PX = 32;
const VN_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const HATCHED_BLOCK_BG =
  'repeating-linear-gradient(45deg, #edeae5, #edeae5 6px, #dcd7ce 6px, #dcd7ce 12px)';

export function getSourceStyle(source: string): {
  bg: string;
  text: string;
  border: string;
  dot: string;
  label: string;
} {
  const key = (source || '').trim().toUpperCase();
  switch (key) {
    case 'AIRBNB':
      return {
        bg: '#FF5A5F',
        text: '#FFFFFF',
        border: '#dc454a',
        dot: '#FF5A5F',
        label: 'Airbnb',
      };
    case 'DAYLADAU':
      return {
        bg: '#2f9792',
        text: '#FFFFFF',
        border: '#247974',
        dot: '#2f9792',
        label: 'Dayladau',
      };
    case 'CTV':
    case 'TA':
      return {
        bg: '#3b6998',
        text: '#FFFFFF',
        border: '#2c5178',
        dot: '#3b6998',
        label: key === 'CTV' ? 'CTV' : 'TA',
      };
    case 'GO2JOY':
      return {
        bg: '#7c5cbf',
        text: '#FFFFFF',
        border: '#6344a3',
        dot: '#7c5cbf',
        label: 'Go2Joy',
      };
    case 'BOOKING_COM':
      return {
        bg: '#1d4ed8',
        text: '#FFFFFF',
        border: '#1e40af',
        dot: '#1d4ed8',
        label: 'Booking.com',
      };
    case 'AGODA':
      return {
        bg: '#b45309',
        text: '#FFFFFF',
        border: '#92400e',
        dot: '#b45309',
        label: 'Agoda',
      };
    case 'WEBSITE':
      return {
        bg: '#cba858',
        text: '#171310',
        border: '#ae8b3d',
        dot: '#cba858',
        label: 'Website',
      };
    default:
      return {
        bg: '#2C261F',
        text: '#F3E7CC',
        border: '#171310',
        dot: '#2C261F',
        label:
          key === 'WALK_IN'
            ? 'Vãng lai'
            : key === 'ZALO'
              ? 'Zalo'
              : key === 'FACEBOOK'
                ? 'Facebook'
                : key === 'OTA'
                  ? 'OTA'
                  : key === 'MANUAL'
                    ? 'Thủ công'
                    : 'Khách ngoài',
      };
  }
}

function getBookingFilterBucket(source: string): Exclude<SourceFilterKey, 'ALL' | 'BLOCKS'> {
  const key = (source || '').trim().toUpperCase();
  if (key === 'DAYLADAU') return 'DAYLADAU';
  if (key === 'AIRBNB') return 'AIRBNB';
  if (key === 'CTV' || key === 'TA') return 'CTV_TA';
  if (key === 'GO2JOY') return 'GO2JOY';
  if (key === 'WEBSITE') return 'WEBSITE';
  return 'DIRECT';
}

function getPaymentDotClass(paymentStatus: string): string {
  switch (paymentStatus) {
    case 'PAID':
      return 'bg-emerald-400 ring-1 ring-white/80';
    case 'PARTIAL':
      return 'bg-amber-400 ring-1 ring-white/80';
    default:
      return 'bg-rose-400 ring-1 ring-white/80';
  }
}

function getRoomStatusDot(status: string): { cls: string; label: string } {
  switch (status) {
    case 'AVAILABLE':
      return { cls: 'bg-emerald-500', label: 'Sẵn sàng' };
    case 'OCCUPIED':
      return { cls: 'bg-amber-500', label: 'Đang có khách' };
    case 'CLEANING':
      return { cls: 'bg-sky-500', label: 'Đang dọn' };
    case 'MAINTENANCE':
      return { cls: 'bg-rose-500', label: 'Bảo trì' };
    default:
      return { cls: 'bg-stone-400', label: status };
  }
}

function formatCompactPrice(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0₫';
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    const rounded = Math.round(millions * 100) / 100;
    return `${rounded}tr`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}k`;
  }
  return `${Math.round(amount)}₫`;
}

function formatVnHM(iso: string): string {
  const parts = getVietnamDateParts(new Date(iso));
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

function formatDM(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

function getVnDayInfo(dateStr: string) {
  const mid = parseVietnamDateTime(dateStr, '12:00');
  const parts = getVietnamDateParts(mid);
  return {
    dateStr,
    dm: formatDM(dateStr),
    weekday: VN_WEEKDAYS[parts.dayOfWeek] ?? '',
    isWeekend: parts.dayOfWeek === 0 || parts.dayOfWeek === 6,
  };
}

function formatLastSyncLabel(lastSyncAt: string | null, todayDateStr: string): string {
  if (!lastSyncAt) return 'Chưa đồng bộ';
  const parts = getVietnamDateParts(new Date(lastSyncAt));
  const hm = `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
  if (parts.dateStr === todayDateStr) {
    return `Sync ${hm}`;
  }
  return `Sync ${hm} ${formatDM(parts.dateStr)}`;
}

type PositionedTimelineItem =
  | {
      kind: 'booking';
      id: string;
      leftPx: number;
      widthPx: number;
      isCutLeft: boolean;
      isCutRight: boolean;
      lane: number;
      booking: CalendarBooking;
    }
  | {
      kind: 'block';
      id: string;
      leftPx: number;
      widthPx: number;
      isCutLeft: boolean;
      isCutRight: boolean;
      lane: number;
      block: CalendarRoomBlock;
    };

function packTimelineLanes<
  T extends { leftPx: number; widthPx: number; lane: number },
>(items: T[]): { items: T[]; laneCount: number } {
  const sorted = [...items].sort((a, b) => {
    if (a.leftPx !== b.leftPx) return a.leftPx - b.leftPx;
    return b.widthPx - a.widthPx;
  });

  const laneRightEdges: number[] = [];
  for (const item of sorted) {
    let assigned = -1;
    for (let i = 0; i < laneRightEdges.length; i++) {
      if (laneRightEdges[i] <= item.leftPx + 2) {
        assigned = i;
        laneRightEdges[i] = item.leftPx + item.widthPx;
        break;
      }
    }
    if (assigned === -1) {
      assigned = laneRightEdges.length;
      laneRightEdges.push(item.leftPx + item.widthPx);
    }
    item.lane = assigned;
  }

  return {
    items: sorted,
    laneCount: Math.max(1, laneRightEdges.length),
  };
}

export default function CalendarGrid({
  properties,
  allRooms,
  startDateStr,
  focusDateStr,
  todayDateStr,
  nowIso,
  daysCount,
  loadedDays,
  viewMode,
  selectedPropertyId,
  syncInfo,
}: CalendarGridProps) {
  const router = useRouter();

  const dayCellWidth =
    daysCount === 30 ? DAY_CELL_WIDTH_30 : DAY_CELL_WIDTH_15;

  const [activeFilter, setActiveFilter] = useState<SourceFilterKey>('ALL');
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Date jump input synced with focusDateStr (VN YYYY-MM-DD) without effect-driven setState
  const [pickedDateState, setPickedDateState] = useState<{
    forFocus: string;
    value: string;
  }>({ forFocus: focusDateStr, value: focusDateStr });
  const pickedDate =
    pickedDateState.forFocus === focusDateStr
      ? pickedDateState.value
      : focusDateStr;
  const setPickedDate = useCallback(
    (value: string) => {
      setPickedDateState({ forFocus: focusDateStr, value });
    },
    [focusDateStr]
  );

  // Drag-to-pan refs & UI state
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartScrollLeftRef = useRef(0);
  const didDragRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);
  const [hasPanned, setHasPanned] = useState(false);
  const [scrollEdges, setScrollEdges] = useState({
    atLeft: false,
    atRight: false,
  });

  // Keep selected booking & block by ID so router.refresh() updates open modal live
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<{
    block: CalendarRoomBlock;
    roomName: string;
    propertyName: string;
  } | null>(null);
  const [unlockingBlock, setUnlockingBlock] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  // Create booking / block modal state
  const [createTarget, setCreateTarget] = useState<{
    room: CalendarRoom;
    dateStr: string;
    hour: number | null;
  } | null>(null);

  // Hydration-safe live VN clock for current-time vertical line
  const [nowMs, setNowMs] = useState<number>(() => new Date(nowIso).getTime());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  let selectedBookingPayload: {
    booking: CalendarBooking;
    room: CalendarRoom;
  } | null = null;
  if (selectedBookingId) {
    for (const prop of properties) {
      for (const room of prop.rooms) {
        const found = room.bookings.find((b) => b.id === selectedBookingId);
        if (found) {
          selectedBookingPayload = { booking: found, room };
          break;
        }
      }
      if (selectedBookingPayload) break;
    }
  }

  // Filter counts across all visible properties/rooms
  const filterCounts = useMemo(() => {
    const counts: Record<SourceFilterKey, number> = {
      ALL: 0,
      DAYLADAU: 0,
      AIRBNB: 0,
      CTV_TA: 0,
      GO2JOY: 0,
      WEBSITE: 0,
      DIRECT: 0,
      BLOCKS: 0,
    };
    for (const prop of properties) {
      for (const room of prop.rooms) {
        for (const booking of room.bookings) {
          const bucket = getBookingFilterBucket(booking.source);
          counts[bucket]++;
          counts.ALL++;
        }
        counts.BLOCKS += room.blocks.length;
        counts.ALL += room.blocks.length;
      }
    }
    return counts;
  }, [properties]);

  const filterChips: Array<{
    key: SourceFilterKey;
    label: string;
    dotColor?: string;
    hatched?: boolean;
  }> = [
    { key: 'ALL', label: 'Tất cả', dotColor: '#171310' },
    { key: 'DAYLADAU', label: 'Dayladau', dotColor: '#2f9792' },
    { key: 'AIRBNB', label: 'Airbnb', dotColor: '#FF5A5F' },
    { key: 'CTV_TA', label: 'CTV / TA', dotColor: '#3b6998' },
    { key: 'GO2JOY', label: 'Go2Joy', dotColor: '#7c5cbf' },
    { key: 'WEBSITE', label: 'Website', dotColor: '#cba858' },
    { key: 'DIRECT', label: 'Khách ngoài', dotColor: '#2C261F' },
    { key: 'BLOCKS', label: 'Khóa lịch', hatched: true },
  ];

  const navigateCalendar = useCallback(
    (overrides: {
      view?: 'day' | 'hour';
      days?: 15 | 30;
      start?: string;
    }) => {
      const params = new URLSearchParams();
      const nextStart = overrides.start ?? focusDateStr;
      const nextView = overrides.view ?? viewMode;
      const nextDays = overrides.days ?? daysCount;

      if (nextStart) params.set('start', nextStart);
      if (selectedPropertyId) params.set('property', selectedPropertyId);
      if (nextView === 'hour') {
        params.set('view', 'hour');
      } else if (nextDays !== 15) {
        params.set('days', String(nextDays));
      }

      const q = params.toString();
      router.push(q ? `/admin/calendar?${q}` : '/admin/calendar');
    },
    [focusDateStr, viewMode, daysCount, selectedPropertyId, router]
  );

  async function handleSyncDayladau() {
    setSyncing(true);
    setSyncBanner(null);
    try {
      const res = await syncDayladauNow();
      if (!res.ok) {
        setSyncBanner({
          type: 'error',
          message: res.error || 'Đồng bộ Dayladau thất bại.',
        });
        return;
      }
      const s = res.summary;
      const detail = s
        ? `+${s.createdBookings} mới · ${s.updatedBookings} cập nhật · ${s.cancelledBookings} hủy · ${s.blocksSynced} khóa`
        : 'Đồng bộ Dayladau hoàn tất.';
      setSyncBanner({ type: 'success', message: detail });
      router.refresh();
    } catch (err: unknown) {
      setSyncBanner({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Lỗi kết nối khi đồng bộ Dayladau.',
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handleUnlockSelectedBlock() {
    if (!selectedBlock) return;
    setUnlockingBlock(true);
    setUnlockError(null);
    try {
      const res = await deleteRoomBlock(selectedBlock.block.id);
      if (!res.success) {
        setUnlockError(res.error || 'Không thể mở khóa lịch.');
        return;
      }
      setSelectedBlock(null);
      router.refresh();
    } catch (err: unknown) {
      setUnlockError(
        err instanceof Error ? err.message : 'Lỗi hệ thống khi mở khóa lịch.'
      );
    } finally {
      setUnlockingBlock(false);
    }
  }

  const syncDotClass = !syncInfo.lastSyncAt
    ? 'bg-stone-400'
    : syncInfo.status === 'OK'
      ? 'bg-emerald-500'
      : syncInfo.status === 'SYNCING'
        ? 'bg-amber-500 animate-pulse'
        : 'bg-rose-500';

  // Pure VN timeline geometry
  const windowStartMs = useMemo(
    () => parseVietnamDateTime(startDateStr, '00:00').getTime(),
    [startDateStr]
  );

  const lastLoadedDateStr = useMemo(
    () => addDaysToDateStr(startDateStr, Math.max(0, loadedDays - 1)),
    [startDateStr, loadedDays]
  );

  const daysList = useMemo(
    () =>
      Array.from({ length: loadedDays }, (_, i) =>
        getVnDayInfo(addDaysToDateStr(startDateStr, i))
      ),
    [startDateStr, loadedDays]
  );

  const hourlyDays = useMemo(() => {
    const yesterdayStr = addDaysToDateStr(todayDateStr, -1);
    const tomorrowStr = addDaysToDateStr(todayDateStr, 1);

    const buildDayLabel = (dStr: string) => {
      const info = getVnDayInfo(dStr);
      if (dStr === todayDateStr) return `Hôm nay ${info.dm}`;
      if (dStr === yesterdayStr) return `Hôm qua ${info.dm}`;
      if (dStr === tomorrowStr) return `Ngày mai ${info.dm}`;
      return `${info.weekday} ${info.dm}`;
    };

    return Array.from({ length: loadedDays }, (_, i) => {
      const dStr = addDaysToDateStr(startDateStr, i);
      return {
        dateStr: dStr,
        label: buildDayLabel(dStr),
        isToday: dStr === todayDateStr,
      };
    });
  }, [startDateStr, loadedDays, todayDateStr]);

  const totalHours = loadedDays * 24;
  const hourWindowEndMs = windowStartMs + totalHours * 3_600_000;
  const dayWindowEndMs = windowStartMs + loadedDays * 86_400_000;

  const isDateInBuffer = useCallback(
    (dateStr: string) => dateStr >= startDateStr && dateStr <= lastLoadedDateStr,
    [startDateStr, lastLoadedDateStr]
  );

  const updateScrollEdges = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const atLeft = el.scrollLeft <= EDGE_THRESHOLD_PX;
    const atRight = maxScroll - el.scrollLeft <= EDGE_THRESHOLD_PX;
    setScrollEdges((prev) =>
      prev.atLeft === atLeft && prev.atRight === atRight
        ? prev
        : { atLeft, atRight }
    );
  }, []);

  const scrollToDate = useCallback(
    (targetDateStr: string, behavior: ScrollBehavior = 'smooth'): boolean => {
      const el = scrollContainerRef.current;
      if (!el || !isDateInBuffer(targetDateStr)) return false;

      const targetMs = parseVietnamDateTime(targetDateStr, '00:00').getTime();
      const dayDiff = Math.round((targetMs - windowStartMs) / 86_400_000);
      if (dayDiff < 0 || dayDiff >= loadedDays) return false;

      let targetLeft: number;
      if (viewMode === 'hour') {
        if (targetDateStr === todayDateStr) {
          const vnNow = getVietnamDateParts(new Date());
          const hourOffset = Math.max(0, dayDiff * 24 + vnNow.hour - 3);
          targetLeft = hourOffset * HOUR_CELL_WIDTH;
        } else {
          targetLeft = dayDiff * 24 * HOUR_CELL_WIDTH;
        }
      } else {
        targetLeft = dayDiff * dayCellWidth;
      }

      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const clampedLeft = Math.max(0, Math.min(maxScroll, targetLeft));

      if (behavior === 'auto') {
        el.scrollLeft = clampedLeft;
      } else {
        el.scrollTo({ left: clampedLeft, behavior });
      }
      return true;
    },
    [
      isDateInBuffer,
      windowStartMs,
      loadedDays,
      viewMode,
      todayDateStr,
      dayCellWidth,
    ]
  );

  // Auto-scroll on mount & whenever focusDateStr / viewMode / density changes
  useEffect(() => {
    scrollToDate(focusDateStr, 'auto');
    const rafId = window.requestAnimationFrame(() => {
      updateScrollEdges();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [focusDateStr, viewMode, dayCellWidth, loadedDays, scrollToDate, updateScrollEdges]);

  // Keep edge indicators accurate on viewport resize
  useEffect(() => {
    const onResize = () => updateScrollEdges();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [updateScrollEdges]);

  // Global mousemove / mouseup / blur listeners for smooth click-drag panning
  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const el = scrollContainerRef.current;
      if (!el) return;

      const dx = e.clientX - dragStartXRef.current;
      if (!didDragRef.current && Math.abs(dx) > DRAG_THRESHOLD_PX) {
        didDragRef.current = true;
        setIsDragging(true);
        setHasPanned(true);
      }

      if (didDragRef.current) {
        e.preventDefault();
        el.scrollLeft = dragStartScrollLeftRef.current - dx;
      }
    };

    const finishDrag = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      setIsDragging(false);
      // Reset after any synchronous synthetic click fires so future real clicks work
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 0);
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', finishDrag);
    window.addEventListener('blur', finishDrag);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', finishDrag);
      window.removeEventListener('blur', finishDrag);
    };
  }, []);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'input, select, a, textarea, button:not([data-pan-target])'
      )
    ) {
      return;
    }
    const el = scrollContainerRef.current;
    if (!el) return;

    isDraggingRef.current = true;
    didDragRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartScrollLeftRef.current = el.scrollLeft;
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (didDragRef.current) {
      e.preventDefault();
      e.stopPropagation();
      didDragRef.current = false;
    }
  };

  const handleScroll = () => {
    updateScrollEdges();
  };

  const getVisibleLeftDateStr = useCallback((): string => {
    const el = scrollContainerRef.current;
    if (!el) return focusDateStr;
    if (viewMode === 'hour') {
      const dayIdx = Math.max(
        0,
        Math.min(
          loadedDays - 1,
          Math.floor(el.scrollLeft / (24 * HOUR_CELL_WIDTH))
        )
      );
      return addDaysToDateStr(startDateStr, dayIdx);
    }
    const dayIdx = Math.max(
      0,
      Math.min(loadedDays - 1, Math.round(el.scrollLeft / dayCellWidth))
    );
    return addDaysToDateStr(startDateStr, dayIdx);
  }, [focusDateStr, viewMode, loadedDays, startDateStr, dayCellWidth]);

  const handleLoadEarlier = () => {
    const prevFocus =
      viewMode === 'hour'
        ? addDaysToDateStr(startDateStr, -1)
        : addDaysToDateStr(startDateStr, -7);
    navigateCalendar({ start: prevFocus });
  };

  const handleLoadLater = () => {
    const nextFocus =
      viewMode === 'hour'
        ? lastLoadedDateStr
        : addDaysToDateStr(lastLoadedDateStr, -6);
    navigateCalendar({ start: nextFocus });
  };

  const handlePanPrev = () => {
    const el = scrollContainerRef.current;
    if (!el || el.scrollLeft <= EDGE_THRESHOLD_PX) {
      handleLoadEarlier();
      return;
    }
    setHasPanned(true);
    const stepPx =
      viewMode === 'hour' ? 12 * HOUR_CELL_WIDTH : 7 * dayCellWidth;
    const nextLeft = Math.max(0, el.scrollLeft - stepPx);
    el.scrollTo({ left: nextLeft, behavior: 'smooth' });
    const nextDayIdx =
      viewMode === 'hour'
        ? Math.floor(nextLeft / (24 * HOUR_CELL_WIDTH))
        : Math.round(nextLeft / dayCellWidth);
    setPickedDate(
      addDaysToDateStr(
        startDateStr,
        Math.max(0, Math.min(loadedDays - 1, nextDayIdx))
      )
    );
  };

  const handlePanNext = () => {
    const el = scrollContainerRef.current;
    const maxScroll = el ? Math.max(0, el.scrollWidth - el.clientWidth) : 0;
    if (
      !el ||
      maxScroll === 0 ||
      el.scrollLeft >= maxScroll - EDGE_THRESHOLD_PX
    ) {
      if (viewMode === 'hour') {
        navigateCalendar({ start: lastLoadedDateStr });
        return;
      }
      const visibleLeft = getVisibleLeftDateStr();
      const candidate =
        maxScroll === 0
          ? addDaysToDateStr(focusDateStr, 14)
          : addDaysToDateStr(visibleLeft, 7);
      const nextFocus =
        candidate > focusDateStr
          ? candidate
          : addDaysToDateStr(focusDateStr, 14);
      navigateCalendar({ start: nextFocus });
      return;
    }
    setHasPanned(true);
    const stepPx =
      viewMode === 'hour' ? 12 * HOUR_CELL_WIDTH : 7 * dayCellWidth;
    const nextLeft = Math.min(maxScroll, el.scrollLeft + stepPx);
    el.scrollTo({ left: nextLeft, behavior: 'smooth' });
    const nextDayIdx =
      viewMode === 'hour'
        ? Math.floor(nextLeft / (24 * HOUR_CELL_WIDTH))
        : Math.round(nextLeft / dayCellWidth);
    setPickedDate(
      addDaysToDateStr(
        startDateStr,
        Math.max(0, Math.min(loadedDays - 1, nextDayIdx))
      )
    );
  };

  const handleJumpToday = () => {
    if (isDateInBuffer(todayDateStr)) {
      setPickedDate(todayDateStr);
      scrollToDate(todayDateStr, 'smooth');
    } else {
      navigateCalendar({ start: todayDateStr });
    }
  };

  const handleDateInputChange = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    setPickedDate(value);
    if (isDateInBuffer(value)) {
      scrollToDate(value, 'smooth');
    } else {
      navigateCalendar({ start: value });
    }
  };

  // Current-time indicator offset for hourly view
  const currentTimeHourOffsetPx = useMemo(() => {
    if (viewMode !== 'hour') return null;
    if (nowMs < windowStartMs || nowMs > hourWindowEndMs) return null;
    return ((nowMs - windowStartMs) / 3_600_000) * HOUR_CELL_WIDTH;
  }, [viewMode, nowMs, windowStartMs, hourWindowEndMs]);

  const currentVnParts = useMemo(
    () => getVietnamDateParts(new Date(nowMs)),
    [nowMs]
  );

  const matchesBookingFilter = (booking: CalendarBooking): boolean => {
    if (activeFilter === 'ALL') return true;
    if (activeFilter === 'BLOCKS') return false;
    return getBookingFilterBucket(booking.source) === activeFilter;
  };

  const matchesBlockFilter = (): boolean => {
    return activeFilter === 'ALL' || activeFilter === 'BLOCKS';
  };

  const buildRowItems = (
    room: CalendarRoom,
    mode: 'day' | 'hour'
  ): { items: PositionedTimelineItem[]; laneCount: number } => {
    const winStart = windowStartMs;
    const winEnd = mode === 'hour' ? hourWindowEndMs : dayWindowEndMs;
    const unitMs = mode === 'hour' ? 3_600_000 : 86_400_000;
    const cellW = mode === 'hour' ? HOUR_CELL_WIDTH : dayCellWidth;
    const minW = mode === 'hour' ? 30 : daysCount === 30 ? 34 : 42;
    const totalW = (mode === 'hour' ? totalHours : loadedDays) * cellW;

    const rawItems: PositionedTimelineItem[] = [];

    for (const booking of room.bookings) {
      if (!matchesBookingFilter(booking)) continue;
      const bStart = new Date(booking.checkIn).getTime();
      const bEnd = new Date(booking.checkOut).getTime();
      if (bEnd <= winStart || bStart >= winEnd) continue;

      const clampedStart = Math.max(winStart, bStart);
      const clampedEnd = Math.min(winEnd, bEnd);
      const leftPx = ((clampedStart - winStart) / unitMs) * cellW;
      const rawWidth = ((clampedEnd - clampedStart) / unitMs) * cellW;
      const widthPx = Math.min(totalW - leftPx, Math.max(minW, rawWidth));

      rawItems.push({
        kind: 'booking',
        id: booking.id,
        leftPx,
        widthPx,
        isCutLeft: bStart < winStart,
        isCutRight: bEnd > winEnd,
        lane: 0,
        booking,
      });
    }

    if (matchesBlockFilter()) {
      for (const block of room.blocks) {
        const bStart = new Date(block.startAt).getTime();
        const bEnd = new Date(block.endAt).getTime();
        if (bEnd <= winStart || bStart >= winEnd) continue;

        const clampedStart = Math.max(winStart, bStart);
        const clampedEnd = Math.min(winEnd, bEnd);
        const leftPx = ((clampedStart - winStart) / unitMs) * cellW;
        const rawWidth = ((clampedEnd - clampedStart) / unitMs) * cellW;
        const widthPx = Math.min(totalW - leftPx, Math.max(minW, rawWidth));

        rawItems.push({
          kind: 'block',
          id: block.id,
          leftPx,
          widthPx,
          isCutLeft: bStart < winStart,
          isCutRight: bEnd > winEnd,
          lane: 0,
          block,
        });
      }
    }

    return packTimelineLanes(rawItems);
  };

  const totalRoomsCount = properties.reduce((acc, p) => acc + p.rooms.length, 0);

  return (
    <div className="rounded-2xl border border-stone-200/90 bg-white shadow-xs flex flex-col">
      {/* Sticky Top Control Bar (sits cleanly below AdminShell h-16 topbar) */}
      <div className="sticky top-16 z-10 rounded-t-2xl border-b border-stone-200/80 bg-[#FDFBF7]/95 backdrop-blur-xs px-3.5 py-2.5 sm:px-4 space-y-2 shadow-[0_2px_8px_-4px_rgba(23,19,16,0.08)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Compact Date Navigation (always visible while scrolling) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center rounded-xl border border-stone-200 bg-white p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={handlePanPrev}
                className="inline-flex items-center justify-center rounded-lg px-2 py-1.5 text-[#171310] hover:bg-[#FDFBF7] transition-colors cursor-pointer"
                title={
                  viewMode === 'hour'
                    ? 'Lùi 12 giờ (tải thêm nếu ở đầu)'
                    : 'Lùi 7 ngày (tải thêm nếu ở đầu)'
                }
                aria-label={
                  viewMode === 'hour' ? 'Lùi 12 giờ' : 'Lùi 7 ngày'
                }
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  pickedDate === todayDateStr
                    ? 'bg-[#171310] text-[#e3c882]'
                    : 'text-[#171310] hover:bg-stone-100'
                }`}
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={handlePanNext}
                className="inline-flex items-center justify-center rounded-lg px-2 py-1.5 text-[#171310] hover:bg-[#FDFBF7] transition-colors cursor-pointer"
                title={
                  viewMode === 'hour'
                    ? 'Tiến 12 giờ (tải thêm nếu ở cuối)'
                    : 'Tiến 7 ngày (tải thêm nếu ở cuối)'
                }
                aria-label={
                  viewMode === 'hour' ? 'Tiến 12 giờ' : 'Tiến 7 ngày'
                }
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <input
              type="date"
              value={pickedDate}
              onChange={(e) => handleDateInputChange(e.target.value)}
              aria-label="Chọn ngày xem lịch"
              title="Nhảy đến ngày bất kỳ (Giờ VN)"
              className="rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#171310] shadow-2xs hover:border-[#cba858] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25 cursor-pointer"
            />
          </div>

          {/* Right: Dayladau Sync + View Mode Toggle + 15N/30N Density */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleSyncDayladau}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#171310] px-3 py-1.5 text-xs font-semibold text-[#e3c882] border border-[#cba858]/50 hover:bg-[#2C261F] transition-colors disabled:opacity-60 cursor-pointer shadow-xs"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#cba858] ${syncing ? 'animate-spin' : ''}`}
              />
              <span>{syncing ? 'Đang đồng bộ...' : 'Đồng bộ Dayladau'}</span>
            </button>

            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700"
              title={
                syncInfo.status
                  ? `Trạng thái: ${syncInfo.status}`
                  : 'Chưa từng đồng bộ'
              }
            >
              <span className={`h-2 w-2 rounded-full ${syncDotClass}`} />
              <span>{formatLastSyncLabel(syncInfo.lastSyncAt, todayDateStr)}</span>
            </span>

            <div className="inline-flex items-center rounded-xl border border-stone-200 bg-white p-0.5 text-xs font-semibold shadow-2xs">
              <button
                type="button"
                onClick={() =>
                  navigateCalendar({
                    view: 'day',
                    start: getVisibleLeftDateStr(),
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                  viewMode === 'day'
                    ? 'bg-[#171310] text-[#e3c882]'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Theo ngày</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  navigateCalendar({
                    view: 'hour',
                    start: getVisibleLeftDateStr(),
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                  viewMode === 'hour'
                    ? 'bg-[#171310] text-[#e3c882]'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Theo giờ</span>
              </button>
            </div>

            {viewMode === 'day' && (
              <div className="inline-flex items-center rounded-xl border border-stone-200 bg-white p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() =>
                    navigateCalendar({
                      view: 'day',
                      days: 15,
                      start: getVisibleLeftDateStr(),
                    })
                  }
                  className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                    daysCount === 15
                      ? 'bg-[#cba858] text-[#171310]'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                  title="Hiển thị ô rộng (15 ngày vừa màn hình)"
                >
                  15 ngày
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigateCalendar({
                      view: 'day',
                      days: 30,
                      start: getVisibleLeftDateStr(),
                    })
                  }
                  className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                    daysCount === 30
                      ? 'bg-[#cba858] text-[#171310]'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                  title="Hiển thị ô gọn tổng quan (30 ngày vừa màn hình)"
                >
                  30 ngày
                </button>
              </div>
            )}
          </div>
        </div>

        {syncBanner && (
          <div
            role="status"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium ${
              syncBanner.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {syncBanner.type === 'success' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
            )}
            <span>{syncBanner.message}</span>
            <button
              type="button"
              onClick={() => setSyncBanner(null)}
              className="ml-0.5 rounded p-0.5 hover:bg-black/5 cursor-pointer"
              aria-label="Đóng thông báo"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Source Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-stone-200/60">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500 mr-1">
            <Layers className="h-3 w-3" />
            Nguồn:
          </span>
          {filterChips.map((chip) => {
            const isSelected = activeFilter === chip.key;
            const count = filterCounts[chip.key];
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setActiveFilter(chip.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#171310] bg-[#171310] text-[#FDFBF7] shadow-2xs'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-[#cba858]/60 hover:bg-[#FDFBF7]'
                }`}
              >
                {chip.hatched ? (
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-stone-400 shrink-0"
                    style={{ backgroundImage: HATCHED_BLOCK_BG }}
                  />
                ) : (
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/10"
                    style={{ backgroundColor: chip.dotColor }}
                  />
                )}
                <span>{chip.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold tabular-nums ${
                    isSelected
                      ? 'bg-[#cba858]/25 text-[#e3c882]'
                      : 'bg-stone-100 text-stone-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          {/* Compact Payment Dot Legend */}
          <div className="ml-auto hidden xl:flex items-center gap-3 text-[11px] text-stone-500 pl-2">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Đã TT
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> 1 phần
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-400" /> Chưa TT
            </span>
          </div>
        </div>

        {/* Mobile-only compact range-load controls (avoids floating edge pills colliding on < 640px) */}
        {totalRoomsCount > 0 && (
          <div className="flex sm:hidden items-center justify-between gap-2 pt-1.5 border-t border-stone-200/60">
            <button
              type="button"
              onClick={handleLoadEarlier}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#171310] hover:border-[#cba858] transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5 text-[#cba858]" />
              <span>Tải thêm trước</span>
            </button>
            <button
              type="button"
              onClick={handleLoadLater}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#171310] hover:border-[#cba858] transition-colors cursor-pointer"
            >
              <span>Tải thêm sau</span>
              <ChevronRight className="h-3.5 w-3.5 text-[#cba858]" />
            </button>
          </div>
        )}
      </div>

      {/* Grid Wrapper: isolated stacking context (z-0) so bars & sticky room col never overlap sticky toolbar (z-10) or AdminShell (z-20) */}
      <div className="relative z-0 rounded-b-2xl overflow-hidden [--cal-sticky-w:120px] sm:[--cal-sticky-w:200px]">
      {/* Empty State */}
      {totalRoomsCount === 0 ? (
        <div className="px-6 py-12 text-center text-stone-500">
          <p className="text-sm font-medium text-stone-700">
            Chưa có phòng nào phù hợp với bộ lọc cơ sở hiện tại.
          </p>
        </div>
      ) : viewMode === 'hour' ? (
        /* ==================== HOURLY VIEW (96 HOURS / 4 DAYS) ==================== */
        <div
          ref={scrollContainerRef}
          onMouseDown={handleMouseDown}
          onClickCapture={handleClickCapture}
          onScroll={handleScroll}
          className={`max-h-[calc(100vh-14rem)] overflow-auto relative ${
            isDragging ? 'cursor-grabbing select-none' : 'cursor-grab'
          }`}
        >
          <div
            className="relative"
            style={{ width: `calc(var(--cal-sticky-w) + ${totalHours * HOUR_CELL_WIDTH}px)` }}
          >
            {/* Unified Sticky Header Wrapper (Row 1 + Row 2 together so Row 2 never overlaps Row 1) */}
            <div className="sticky top-0 z-30">
              {/* Header Row 1: Day Group Headers */}
              <div className="flex border-b border-stone-200 bg-[#171310] text-[#FDFBF7]">
                <div className="shrink-0 w-[120px] sm:w-[200px] px-2 sm:px-3 py-2 border-r border-stone-700/80 sticky left-0 z-40 bg-[#171310] flex items-center justify-between">
                  <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#e3c882] truncate">
                    Phòng / {totalHours}h
                  </span>
                </div>
                {hourlyDays.map((day) => (
                  <div
                    key={day.dateStr}
                    className={`shrink-0 px-3 py-1.5 text-xs font-semibold flex items-center justify-between border-r border-stone-700/80 ${
                      day.isToday
                        ? 'bg-[#261f18] text-[#e3c882]'
                        : 'bg-[#171310] text-[#FDFBF7]/90'
                    }`}
                    style={{ width: `${24 * HOUR_CELL_WIDTH}px` }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 text-[#cba858]" />
                      {day.label}
                    </span>
                    <span className="text-[10px] font-normal text-[#FDFBF7]/60">
                      00:00 – 23:59
                    </span>
                  </div>
                ))}
              </div>

              {/* Header Row 2: Hour Ticks (00..23 x 4) */}
              <div className="flex border-b border-stone-200 bg-[#FDFBF7]">
                <div className="shrink-0 w-[120px] sm:w-[200px] px-2 sm:px-3 py-1.5 border-r border-stone-200 sticky left-0 z-40 bg-[#FDFBF7] text-[11px] font-medium text-stone-500 flex items-center">
                  <span className="hidden sm:inline truncate">
                    Click ô trống để đặt / khóa
                  </span>
                  <span className="sm:hidden truncate">Chạm ô đặt</span>
                </div>
                {hourlyDays.map((day, dayIdx) =>
                  Array.from({ length: 24 }, (_, hour) => {
                    const isCurrentHour =
                      day.dateStr === currentVnParts.dateStr &&
                      hour === currentVnParts.hour;
                    return (
                      <div
                        key={`${day.dateStr}-${hour}`}
                        className={`shrink-0 py-1.5 text-center text-[11px] font-mono border-r ${
                          dayIdx > 0 && hour === 0
                            ? 'border-l-2 border-l-[#cba858]'
                            : ''
                        } ${
                          isCurrentHour
                            ? 'bg-[#cba858]/25 text-[#171310] font-bold border-r-stone-200'
                            : 'text-stone-600 border-r-stone-200/70'
                        }`}
                        style={{ width: `${HOUR_CELL_WIDTH}px` }}
                      >
                        {String(hour).padStart(2, '0')}h
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Body Rows by Property */}
            <div className="relative">
              {/* Vertical Current-Time Indicator Line */}
              {currentTimeHourOffsetPx !== null && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-[15]"
                  style={{
                    left: `calc(var(--cal-sticky-w) + ${currentTimeHourOffsetPx}px)`,
                  }}
                >
                  <div className="relative h-full w-[2px] bg-rose-500/80 shadow-[0_0_6px_rgba(244,63,94,0.45)]">
                    <span
                      className="absolute -top-1 -left-[4px] h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white"
                      title={`Hiện tại: ${String(currentVnParts.hour).padStart(2, '0')}:${String(currentVnParts.minute).padStart(2, '0')} VN`}
                    />
                  </div>
                </div>
              )}

              {properties.map((property) => (
                <React.Fragment key={property.id}>
                  {/* Property Group Header */}
                  <div className="flex border-b border-stone-200 bg-stone-100">
                    <div className="shrink-0 w-[120px] sm:w-[200px] sticky left-0 z-20 px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wide text-[#171310] bg-stone-100 border-r border-stone-200 shadow-[2px_0_6px_-2px_rgba(23,19,16,0.08)] truncate">
                      {property.name}
                    </div>
                    <div className="flex-1" />
                  </div>

                  {/* Rooms */}
                  {property.rooms.map((room) => {
                    const statusDot = getRoomStatusDot(room.status);
                    const { items, laneCount } = buildRowItems(room, 'hour');
                    const laneHeight = 36;
                    const laneGap = 4;
                    const padY = 6;
                    const rowHeight = Math.max(
                      54,
                      padY * 2 +
                        laneCount * laneHeight +
                        Math.max(0, laneCount - 1) * laneGap
                    );

                    return (
                      <div
                        key={room.id}
                        className="flex border-b border-stone-100 hover:bg-[#FDFBF7]/70 transition-colors group"
                        style={{ height: `${rowHeight}px` }}
                      >
                        {/* Sticky Left Room Column */}
                        <div className="shrink-0 w-[120px] sm:w-[200px] h-full px-2 sm:px-2.5 py-1.5 border-r border-stone-200 sticky left-0 z-20 bg-white group-hover:bg-[#FDFBF7] shadow-[2px_0_6px_-2px_rgba(23,19,16,0.08)] flex items-center gap-2 transition-colors">
                          {room.images[0] ? (
                            <img
                              src={room.images[0]}
                              alt={room.name}
                              draggable={false}
                              className="hidden sm:block h-8 w-8 rounded-lg object-cover border border-stone-200 shrink-0"
                            />
                          ) : (
                            <div className="hidden sm:flex h-8 w-8 rounded-lg bg-[#171310] text-[#cba858] items-center justify-center font-bold text-xs shrink-0">
                              {room.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`h-2 w-2 rounded-full shrink-0 ${statusDot.cls}`}
                                title={statusDot.label}
                              />
                              <span className="text-xs font-semibold text-[#171310] truncate">
                                {room.name}
                              </span>
                            </div>
                            <span className="text-[10px] text-stone-500 font-medium">
                              {formatCompactPrice(room.price)}/đêm
                            </span>
                          </div>
                        </div>

                        {/* 96 Hour Cells + Positioned Overlay Bars */}
                        <div
                          className="relative z-0 flex shrink-0 overflow-hidden"
                          style={{ width: `${totalHours * HOUR_CELL_WIDTH}px` }}
                        >
                          {hourlyDays.map((day, dayIdx) =>
                            Array.from({ length: 24 }, (_, hour) => {
                              const isCurrentHour =
                                day.dateStr === currentVnParts.dateStr &&
                                hour === currentVnParts.hour;
                              return (
                                <button
                                  key={`${day.dateStr}-${hour}`}
                                  type="button"
                                  data-pan-target="true"
                                  onClick={() =>
                                    setCreateTarget({
                                      room,
                                      dateStr: day.dateStr,
                                      hour,
                                    })
                                  }
                                  className={`shrink-0 h-full border-r border-stone-100 hover:bg-[#cba858]/15 transition-colors flex items-center justify-center group/cell cursor-pointer ${
                                    dayIdx > 0 && hour === 0
                                      ? 'border-l-2 border-l-[#cba858]/70'
                                      : ''
                                  } ${isCurrentHour ? 'bg-[#cba858]/10' : ''}`}
                                  style={{ width: `${HOUR_CELL_WIDTH}px` }}
                                  title={`Tạo đơn / khóa ${room.name} lúc ${String(hour).padStart(2, '0')}:00 ${formatDM(day.dateStr)}`}
                                >
                                  <Plus className="h-3.5 w-3.5 text-[#a68332] opacity-0 group-hover/cell:opacity-100 transition-opacity" />
                                </button>
                              );
                            })
                          )}

                          {/* Overlay Bars */}
                          {items.map((item) => {
                            const topPx = padY + item.lane * (laneHeight + laneGap);

                            if (item.kind === 'block') {
                              const { block } = item;
                              return (
                                <button
                                  key={`block-${block.id}`}
                                  type="button"
                                  data-pan-target="true"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setUnlockError(null);
                                    setSelectedBlock({
                                      block,
                                      roomName: room.name,
                                      propertyName: property.name,
                                    });
                                  }}
                                  className={`absolute z-[1] flex items-center gap-1.5 px-2 text-left text-[11px] font-medium text-stone-800 border border-stone-400/90 shadow-2xs hover:brightness-95 hover:z-[5] transition-all cursor-pointer overflow-hidden ${
                                    item.isCutLeft ? 'rounded-l-none border-l-0' : 'rounded-l-lg'
                                  } ${
                                    item.isCutRight ? 'rounded-r-none border-r-0' : 'rounded-r-lg'
                                  }`}
                                  style={{
                                    left: `${item.leftPx}px`,
                                    width: `${item.widthPx}px`,
                                    top: `${topPx}px`,
                                    height: `${laneHeight}px`,
                                    backgroundImage: HATCHED_BLOCK_BG,
                                  }}
                                  title={`Khóa lịch: ${block.reason || 'Khóa phòng'} (${formatVnHM(block.startAt)}–${formatVnHM(block.endAt)})`}
                                >
                                  <Lock className="h-3 w-3 shrink-0 text-stone-700" />
                                  <span className="truncate font-semibold">
                                    {block.reason || 'Khóa lịch'}
                                  </span>
                                </button>
                              );
                            }

                            const { booking } = item;
                            const style = getSourceStyle(booking.source);
                            const isPendingHold =
                              booking.status === 'PENDING' &&
                              !isHoldExpired(booking, new Date(nowMs));
                            const isCheckedOut = booking.status === 'CHECKED_OUT';
                            const guestName =
                              `${booking.guest.lastName} ${booking.guest.firstName}`.trim();
                            const timeRange = `${formatVnHM(booking.checkIn)}–${formatVnHM(booking.checkOut)}`;

                            return (
                              <button
                                key={`booking-${booking.id}`}
                                type="button"
                                data-pan-target="true"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedBookingId(booking.id);
                                }}
                                className={`absolute z-[1] flex flex-col justify-center px-2 text-left border shadow-xs hover:brightness-105 hover:z-[5] transition-all cursor-pointer overflow-hidden ${
                                  item.isCutLeft ? 'rounded-l-none border-l-0' : 'rounded-l-lg'
                                } ${
                                  item.isCutRight ? 'rounded-r-none border-r-0' : 'rounded-r-lg'
                                } ${
                                  isPendingHold
                                    ? 'ring-2 ring-amber-400 animate-pulse'
                                    : ''
                                } ${isCheckedOut ? 'saturate-50 brightness-95' : ''}`}
                                style={{
                                  left: `${item.leftPx}px`,
                                  width: `${item.widthPx}px`,
                                  top: `${topPx}px`,
                                  height: `${laneHeight}px`,
                                  backgroundColor: style.bg,
                                  color: style.text,
                                  borderColor: style.border,
                                }}
                                title={`${guestName} · ${timeRange} · ${formatCompactPrice(booking.totalPrice)} (${style.label})`}
                              >
                                <div className="flex items-center gap-1 min-w-0">
                                  <span
                                    className={`h-2 w-2 rounded-full shrink-0 ${getPaymentDotClass(booking.paymentStatus)}`}
                                  />
                                  <span className="text-[11px] font-semibold truncate leading-tight">
                                    {guestName}
                                  </span>
                                  {isPendingHold && item.widthPx >= 95 && (
                                    <span className="ml-auto shrink-0 rounded bg-amber-300/95 px-1 py-0.2 text-[9px] font-bold text-[#171310]">
                                      Giữ chỗ
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center justify-between gap-1.5 text-[10px] opacity-90 leading-tight mt-0.5 min-w-0">
                                  <span className="truncate font-mono">
                                    {timeRange}
                                  </span>
                                  {item.widthPx >= 80 && (
                                    <span className="shrink-0 font-semibold">
                                      {formatCompactPrice(booking.totalPrice)}
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* ==================== DAILY VIEW (74-DAY ROLLING BUFFER) ==================== */
        <div
          ref={scrollContainerRef}
          onMouseDown={handleMouseDown}
          onClickCapture={handleClickCapture}
          onScroll={handleScroll}
          className={`max-h-[calc(100vh-14rem)] overflow-auto relative ${
            isDragging ? 'cursor-grabbing select-none' : 'cursor-grab'
          }`}
        >
          <div
            className="relative"
            style={{ width: `calc(var(--cal-sticky-w) + ${loadedDays * dayCellWidth}px)` }}
          >
            {/* Sticky Day Header */}
            <div className="flex border-b border-stone-200 bg-[#171310] text-[#FDFBF7] sticky top-0 z-30">
              <div className="shrink-0 w-[120px] sm:w-[200px] px-2 sm:px-3 py-2.5 border-r border-stone-700/80 sticky left-0 z-40 bg-[#171310] flex items-center">
                <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#e3c882] truncate">
                  <span className="hidden sm:inline">
                    Phòng ({daysCount}N · {loadedDays}N)
                  </span>
                  <span className="sm:hidden">Phòng ({daysCount}N)</span>
                </span>
              </div>
              {daysList.map((day) => {
                const isToday = day.dateStr === todayDateStr;
                return (
                  <div
                    key={day.dateStr}
                    className={`shrink-0 py-2 px-0.5 text-center border-r border-stone-700/70 overflow-hidden ${
                      isToday
                        ? 'bg-[#cba858] text-[#171310]'
                        : day.isWeekend
                          ? 'bg-[#261f18] text-[#e3c882]'
                          : 'bg-[#171310] text-[#FDFBF7]'
                    }`}
                    style={{ width: `${dayCellWidth}px` }}
                  >
                    <div className="text-xs font-bold leading-tight truncate">
                      {day.dm}
                    </div>
                    <div
                      className={`text-[10px] font-medium mt-0.5 truncate ${
                        isToday ? 'text-[#171310]/85' : 'opacity-75'
                      }`}
                    >
                      {isToday ? 'Hôm nay' : day.weekday}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Body Rows by Property */}
            {properties.map((property) => (
              <React.Fragment key={property.id}>
                {/* Property Header */}
                <div className="flex border-b border-stone-200 bg-stone-100">
                  <div className="shrink-0 w-[120px] sm:w-[200px] sticky left-0 z-20 px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wide text-[#171310] bg-stone-100 border-r border-stone-200 shadow-[2px_0_6px_-2px_rgba(23,19,16,0.08)] truncate">
                    {property.name}
                  </div>
                  <div className="flex-1" />
                </div>

                {/* Room Rows */}
                {property.rooms.map((room) => {
                  const statusDot = getRoomStatusDot(room.status);
                  const { items, laneCount } = buildRowItems(room, 'day');
                  const laneHeight = 36;
                  const laneGap = 4;
                  const padY = 6;
                  const rowHeight = Math.max(
                    54,
                    padY * 2 +
                      laneCount * laneHeight +
                      Math.max(0, laneCount - 1) * laneGap
                  );

                  return (
                    <div
                      key={room.id}
                      className="flex border-b border-stone-100 hover:bg-[#FDFBF7]/70 transition-colors group"
                      style={{ height: `${rowHeight}px` }}
                    >
                      {/* Sticky Left Room Column */}
                      <div className="shrink-0 w-[120px] sm:w-[200px] h-full px-2 sm:px-2.5 py-1.5 border-r border-stone-200 sticky left-0 z-20 bg-white group-hover:bg-[#FDFBF7] shadow-[2px_0_6px_-2px_rgba(23,19,16,0.08)] flex items-center gap-2 transition-colors">
                        {room.images[0] ? (
                          <img
                            src={room.images[0]}
                            alt={room.name}
                            draggable={false}
                            className="hidden sm:block h-8 w-8 rounded-lg object-cover border border-stone-200 shrink-0"
                          />
                        ) : (
                          <div className="hidden sm:flex h-8 w-8 rounded-lg bg-[#171310] text-[#cba858] items-center justify-center font-bold text-xs shrink-0">
                            {room.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`h-2 w-2 rounded-full shrink-0 ${statusDot.cls}`}
                              title={statusDot.label}
                            />
                            <span className="text-xs font-semibold text-[#171310] truncate">
                              {room.name}
                            </span>
                          </div>
                          <span className="text-[10px] text-stone-500 font-medium">
                            {formatCompactPrice(room.price)}/đêm
                          </span>
                        </div>
                      </div>

                      {/* Day Cells + Overlay Bars */}
                      <div
                        className="relative z-0 flex shrink-0 overflow-hidden"
                        style={{ width: `${loadedDays * dayCellWidth}px` }}
                      >
                        {daysList.map((day) => {
                          const isToday = day.dateStr === todayDateStr;
                          return (
                            <button
                              key={day.dateStr}
                              type="button"
                              data-pan-target="true"
                              onClick={() =>
                                setCreateTarget({
                                  room,
                                  dateStr: day.dateStr,
                                  hour: null,
                                })
                              }
                              className={`shrink-0 h-full border-r border-stone-100 hover:bg-[#cba858]/15 transition-colors relative flex items-center justify-center px-0.5 overflow-hidden group/cell cursor-pointer ${
                                isToday
                                  ? 'bg-[#cba858]/10'
                                  : day.isWeekend
                                    ? 'bg-stone-50/70'
                                    : ''
                              }`}
                              style={{ width: `${dayCellWidth}px` }}
                              title={`Tạo đơn / khóa ${room.name} ngày ${day.dm}`}
                            >
                              <span
                                className={`${
                                  daysCount === 30 ? 'text-[9px]' : 'text-[10px]'
                                } text-stone-400 font-medium truncate max-w-full group-hover/cell:opacity-0 transition-opacity`}
                              >
                                {formatCompactPrice(room.price)}
                              </span>
                              <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/cell:opacity-100 transition-opacity">
                                <Plus className="h-4 w-4 text-[#a68332]" />
                              </span>
                            </button>
                          );
                        })}

                        {/* Overlay Bookings & RoomBlocks */}
                        {items.map((item) => {
                          const topPx = padY + item.lane * (laneHeight + laneGap);
                          const isNarrow = item.widthPx < 64;

                          if (item.kind === 'block') {
                            const { block } = item;
                            return (
                              <button
                                key={`block-${block.id}`}
                                type="button"
                                data-pan-target="true"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setUnlockError(null);
                                  setSelectedBlock({
                                    block,
                                    roomName: room.name,
                                    propertyName: property.name,
                                  });
                                }}
                                className={`absolute z-[1] flex items-center gap-1 ${
                                  isNarrow ? 'px-1.5' : 'px-2'
                                } text-left text-[11px] font-medium text-stone-800 border border-stone-400/90 shadow-2xs hover:brightness-95 hover:z-[5] transition-all cursor-pointer overflow-hidden ${
                                  item.isCutLeft ? 'rounded-l-none border-l-0' : 'rounded-l-lg'
                                } ${
                                  item.isCutRight ? 'rounded-r-none border-r-0' : 'rounded-r-lg'
                                }`}
                                style={{
                                  left: `${item.leftPx}px`,
                                  width: `${item.widthPx}px`,
                                  top: `${topPx}px`,
                                  height: `${laneHeight}px`,
                                  backgroundImage: HATCHED_BLOCK_BG,
                                }}
                                title={`Khóa lịch: ${block.reason || 'Khóa phòng'} (${formatVietnamDateTime(new Date(block.startAt))} → ${formatVietnamDateTime(new Date(block.endAt))})`}
                              >
                                <Lock className="h-3 w-3 shrink-0 text-stone-700" />
                                <span className="min-w-0 flex-1 truncate font-semibold">
                                  {block.reason || 'Khóa lịch'}
                                </span>
                              </button>
                            );
                          }

                          const { booking } = item;
                          const style = getSourceStyle(booking.source);
                          const isPendingHold =
                            booking.status === 'PENDING' &&
                            !isHoldExpired(booking, new Date(nowMs));
                          const isCheckedOut = booking.status === 'CHECKED_OUT';
                          const guestName =
                            `${booking.guest.lastName} ${booking.guest.firstName}`.trim();

                          return (
                            <button
                              key={`booking-${booking.id}`}
                              type="button"
                              data-pan-target="true"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedBookingId(booking.id);
                              }}
                              className={`absolute z-[1] flex flex-col justify-center ${
                                isNarrow ? 'px-1.5' : 'px-2'
                              } text-left border shadow-xs hover:brightness-105 hover:z-[5] transition-all cursor-pointer overflow-hidden ${
                                item.isCutLeft ? 'rounded-l-none border-l-0' : 'rounded-l-lg'
                              } ${
                                item.isCutRight ? 'rounded-r-none border-r-0' : 'rounded-r-lg'
                              } ${
                                isPendingHold
                                  ? 'ring-2 ring-amber-400 animate-pulse'
                                  : ''
                              } ${isCheckedOut ? 'saturate-50 brightness-95' : ''}`}
                              style={{
                                left: `${item.leftPx}px`,
                                width: `${item.widthPx}px`,
                                top: `${topPx}px`,
                                height: `${laneHeight}px`,
                                backgroundColor: style.bg,
                                color: style.text,
                                borderColor: style.border,
                              }}
                              title={`${guestName} · ${formatCompactPrice(booking.totalPrice)} · ${style.label}`}
                            >
                              <div className="flex items-center gap-1 w-full min-w-0 overflow-hidden">
                                <span
                                  className={`h-2 w-2 rounded-full shrink-0 ${getPaymentDotClass(booking.paymentStatus)}`}
                                />
                                <span className="min-w-0 flex-1 text-[11px] font-semibold truncate whitespace-nowrap leading-tight">
                                  {guestName}
                                </span>
                                {isPendingHold && item.widthPx >= 95 && (
                                  <span className="ml-auto shrink-0 rounded bg-amber-300/95 px-1 py-0.2 text-[9px] font-bold text-[#171310]">
                                    Giữ chỗ
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-1 w-full text-[10px] opacity-90 leading-tight mt-0.5 min-w-0 overflow-hidden">
                                <span className="min-w-0 truncate whitespace-nowrap font-semibold">
                                  {formatCompactPrice(booking.totalPrice)}
                                </span>
                                {item.widthPx >= 86 && (
                                  <span className="shrink-0 truncate text-[9px] opacity-85">
                                    {style.label}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* Boundary "Load More" Edge Indicators (desktop/tablet only; mobile uses toolbar controls above) */}
      {totalRoomsCount > 0 && scrollEdges.atLeft && (
        <button
          type="button"
          onClick={handleLoadEarlier}
          className={`hidden sm:inline-flex absolute sm:left-[208px] ${
            viewMode === 'hour' ? 'top-[76px]' : 'top-14'
          } z-40 items-center gap-1 rounded-full border border-[#cba858]/60 bg-[#171310]/92 px-2.5 py-1 text-[11px] font-semibold text-[#e3c882] shadow-md backdrop-blur-xs hover:bg-[#2C261F] transition-all cursor-pointer`}
          title="Tải thêm dữ liệu trước đó"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Tải thêm trước</span>
        </button>
      )}
      {totalRoomsCount > 0 && scrollEdges.atRight && (
        <button
          type="button"
          onClick={handleLoadLater}
          className={`hidden sm:inline-flex absolute right-3 ${
            viewMode === 'hour' ? 'top-[76px]' : 'top-14'
          } z-40 items-center gap-1 rounded-full border border-[#cba858]/60 bg-[#171310]/92 px-2.5 py-1 text-[11px] font-semibold text-[#e3c882] shadow-md backdrop-blur-xs hover:bg-[#2C261F] transition-all cursor-pointer`}
          title="Tải thêm dữ liệu sau đó"
        >
          <span>Tải thêm sau</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Compact Floating Horizontal Pan Hint Badge */}
      {totalRoomsCount > 0 && (
        <div
          aria-hidden="true"
          className={`pointer-events-none hidden sm:inline-flex absolute bottom-2.5 right-3 z-20 items-center gap-1.5 rounded-full border border-[#cba858]/35 bg-[#171310]/85 px-2.5 py-1 text-[11px] font-medium text-[#e3c882] shadow-sm backdrop-blur-xs transition-opacity duration-300 ${
            hasPanned ? 'opacity-45' : 'opacity-90'
          }`}
        >
          <ChevronLeft className="h-3 w-3 text-[#cba858]" />
          <span>
            {viewMode === 'hour'
              ? 'Kéo ngang để xem thêm giờ'
              : 'Kéo ngang để xem thêm ngày'}
          </span>
          <ChevronRight className="h-3 w-3 text-[#cba858]" />
        </div>
      )}
      </div>

      {/* Inline RoomBlock Confirm / Unlock Modal */}
      {selectedBlock && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171310]/60 backdrop-blur-xs p-4"
          onClick={() => !unlockingBlock && setSelectedBlock(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#171310] px-5 py-4 text-[#FDFBF7] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#cba858]/20 text-[#cba858]">
                  <Lock className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold">Chi tiết khóa lịch</h3>
                  <p className="text-xs text-[#FDFBF7]/70">
                    {selectedBlock.roomName} · {selectedBlock.propertyName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={unlockingBlock}
                onClick={() => setSelectedBlock(null)}
                className="rounded-lg p-1.5 text-[#FDFBF7]/70 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 bg-[#FDFBF7]">
              {selectedBlock.block.externalSource === 'DAYLADAU' && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#2f9792]/15 border border-[#2f9792]/30 px-2.5 py-1 text-xs font-semibold text-[#1f6d69]">
                  <span className="h-2 w-2 rounded-full bg-[#2f9792]" />
                  Đồng bộ từ Dayladau
                </div>
              )}

              <div className="rounded-xl border border-stone-200 bg-white p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-stone-500">Bắt đầu (Giờ VN)</span>
                  <span className="font-mono font-semibold text-[#171310]">
                    {formatVietnamDateTime(new Date(selectedBlock.block.startAt), 'vi')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-stone-500">Kết thúc (Giờ VN)</span>
                  <span className="font-mono font-semibold text-[#171310]">
                    {formatVietnamDateTime(new Date(selectedBlock.block.endAt), 'vi')}
                  </span>
                </div>
                <div className="pt-2 border-t border-stone-100">
                  <span className="text-stone-500 block mb-0.5">Lý do</span>
                  <p className="text-sm font-medium text-[#171310]">
                    {selectedBlock.block.reason?.trim() || 'Khóa phòng thủ công'}
                  </p>
                </div>
              </div>

              {selectedBlock.block.externalSource === 'DAYLADAU' && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  Lưu ý: Khóa này được đồng bộ từ Dayladau. Nếu bạn mở khóa tại đây,
                  hãy nhớ mở khóa tương ứng trên Dayladau để tránh đồng bộ lại.
                </p>
              )}

              {unlockError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{unlockError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={unlockingBlock}
                  onClick={() => setSelectedBlock(null)}
                  className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={unlockingBlock}
                  onClick={handleUnlockSelectedBlock}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#171310] px-4 py-2 text-xs font-semibold text-[#e3c882] hover:bg-[#2C261F] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {unlockingBlock ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" />
                  )}
                  <span>{unlockingBlock ? 'Đang mở khóa...' : 'Mở khóa lịch'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Booking Details Modal */}
      <BookingDetailsModal
        isOpen={!!selectedBookingPayload}
        onClose={() => setSelectedBookingId(null)}
        booking={selectedBookingPayload?.booking ?? null}
        room={selectedBookingPayload?.room ?? null}
        allRooms={allRooms}
      />

      {/* Create Booking / Quick Room Block Modal */}
      <CreateBookingModal
        isOpen={!!createTarget}
        onClose={() => setCreateTarget(null)}
        room={createTarget?.room ?? null}
        initialDateStr={createTarget?.dateStr ?? null}
        initialHour={createTarget?.hour ?? null}
      />
    </div>
  );
}
