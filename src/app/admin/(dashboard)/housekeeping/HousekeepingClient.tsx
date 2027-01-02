'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  BedDouble,
  Building2,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  History,
  LogIn,
  LogOut,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  User,
  Wallet,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  createCleaningTicket,
  deleteCleaningTicket,
  updateCleaningTicketStatus,
  updateRoomStatus,
  type CleaningTicketStatus,
  type CleaningTicketType,
  type RoomStatus,
} from './actions';
import {
  addDaysToDateStr,
  formatVietnamDateTime,
  getPackageLabel,
  getVietnamDateParts,
} from '@/lib/booking';

export type HousekeepingBookingSummary = {
  id: string;
  checkIn: string;
  checkOut: string;
  status: string;
  bookingType: string;
  guestName: string;
};

export type HousekeepingRoomItem = {
  id: string;
  name: string;
  status: string;
  roomType: string;
  bedType: string | null;
  area: string | null;
  property: {
    id: string;
    name: string;
  };
  nextBooking: HousekeepingBookingSummary | null;
  currentBooking: HousekeepingBookingSummary | null;
};

export type ActiveBookingOption = {
  id: string;
  roomId: string;
  roomName: string;
  propertyName: string;
  checkIn: string;
  checkOut: string;
  status: string;
  bookingType: string;
  guestName: string;
  isCurrentlyStaying: boolean;
};

export type CleaningTicketItem = {
  id: string;
  roomId: string;
  roomName: string;
  roomStatus: string;
  propertyId: string;
  propertyName: string;
  bookingId: string | null;
  bookingGuestName: string | null;
  type: string;
  status: string;
  assignee: string | null;
  fee: number;
  scheduledAt: string | null;
  completedAt: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ScheduleEntryKind = 'STAYOVER' | 'CHECKOUT' | 'CHECKIN' | 'DAYUSE';

export type ScheduleBookingEntry = {
  bookingId: string;
  roomId: string;
  roomName: string;
  roomStatus: string;
  propertyId: string;
  propertyName: string;
  guestName: string;
  bookingStatus: string;
  bookingType: string;
  checkIn: string;
  checkOut: string;
  checkInDateStr: string;
  checkOutDateStr: string;
  kind: ScheduleEntryKind;
  stayNightIndex: number | null;
  totalNights: number | null;
};

type MainTab = 'SCHEDULE' | 'ROOMS' | 'TICKETS' | 'HISTORY';
type ScheduleFilter = 'ALL' | 'STAYOVER' | 'CHECKOUT' | 'CHECKIN';
type StatusTab = 'CLEANING' | 'OCCUPIED' | 'AVAILABLE' | 'MAINTENANCE' | 'ALL';

type Props = {
  rooms: HousekeepingRoomItem[];
  properties: { id: string; name: string }[];
  activeBookings: ActiveBookingOption[];
  tickets: CleaningTicketItem[];
  initialMonth: string;
  todayVnStr: string;
  selectedDate: string;
  scheduleEntries: ScheduleBookingEntry[];
};

const STATUS_META: Record<
  RoomStatus,
  {
    label: string;
    badgeClass: string;
    cardBorderClass: string;
  }
> = {
  CLEANING: {
    label: 'Cần dọn',
    badgeClass: 'bg-red-100 text-red-800 border border-red-200',
    cardBorderClass: 'border-red-200',
  },
  OCCUPIED: {
    label: 'Đang ở',
    badgeClass: 'bg-blue-100 text-blue-800 border border-blue-200',
    cardBorderClass: 'border-blue-200',
  },
  AVAILABLE: {
    label: 'Sẵn sàng',
    badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
    cardBorderClass: 'border-emerald-200',
  },
  MAINTENANCE: {
    label: 'Bảo trì',
    badgeClass: 'bg-amber-100 text-amber-800 border border-amber-200',
    cardBorderClass: 'border-amber-200',
  },
};

const TICKET_TYPE_META: Record<
  CleaningTicketType,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
  }
> = {
  STAYOVER: {
    label: 'Dọn lưu — khách đang ở',
    shortLabel: 'Dọn lưu',
    description: 'Thay khăn, dọn rác, chỉnh phòng khi khách lưu trú nhiều ngày',
    badgeClass: 'bg-[#cba858]/15 text-[#7a5d17] border border-[#cba858]/40',
  },
  CHECKOUT: {
    label: 'Dọn trả phòng',
    shortLabel: 'Trả phòng',
    description: 'Dọn tổng thể sau check-out, tự động chuyển phòng Sẵn sàng khi xong',
    badgeClass: 'bg-rose-50 text-rose-800 border border-rose-200',
  },
  DEEP: {
    label: 'Dọn sâu',
    shortLabel: 'Dọn sâu',
    description: 'Tổng vệ sinh kỹ nội thất, rèm, điều hòa, kính định kỳ',
    badgeClass: 'bg-indigo-50 text-indigo-800 border border-indigo-200',
  },
};

const TICKET_STATUS_META: Record<
  CleaningTicketStatus,
  { label: string; badgeClass: string }
> = {
  PENDING: {
    label: 'Chờ dọn',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  IN_PROGRESS: {
    label: 'Đang dọn',
    badgeClass: 'bg-sky-50 text-sky-800 border border-sky-200',
  },
  DONE: {
    label: 'Hoàn thành',
    badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  },
  CANCELLED: {
    label: 'Đã hủy',
    badgeClass: 'bg-stone-100 text-stone-600 border border-stone-200',
  },
};

const QUICK_FEE_OPTIONS = [30000, 50000, 80000, 100000];
const UNASSIGNED_KEY = '__UNASSIGNED__';

const VN_WEEKDAYS = [
  'Chủ nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const;

const SCHEDULE_KIND_ORDER: Record<ScheduleEntryKind, number> = {
  STAYOVER: 0,
  CHECKOUT: 1,
  DAYUSE: 2,
  CHECKIN: 3,
};

const SCHEDULE_KIND_META: Record<
  ScheduleEntryKind,
  {
    label: string;
    badgeClass: string;
    cardAccentClass: string;
  }
> = {
  STAYOVER: {
    label: 'Đang lưu trú',
    badgeClass: 'bg-[#cba858]/20 text-[#7a5d17] border border-[#cba858]/50',
    cardAccentClass: 'border-[#cba858]/55',
  },
  CHECKOUT: {
    label: 'Trả phòng',
    badgeClass: 'bg-rose-50 text-rose-800 border border-rose-200',
    cardAccentClass: 'border-rose-200',
  },
  DAYUSE: {
    label: 'Trong ngày',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
    cardAccentClass: 'border-amber-200',
  },
  CHECKIN: {
    label: 'Nhận phòng',
    badgeClass: 'bg-sky-50 text-sky-800 border border-sky-200',
    cardAccentClass: 'border-[#e8dfd0]',
  },
};

function getBookingStatusLabel(status: string): string {
  switch (status) {
    case 'CHECKED_IN':
      return 'Đang lưu trú';
    case 'CONFIRMED':
      return 'Đã xác nhận';
    case 'CHECKED_OUT':
      return 'Đã trả phòng';
    case 'PENDING':
      return 'Chờ xác nhận';
    default:
      return status;
  }
}

function formatVnDateDMY(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function formatShortVnDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

function formatVnDateWithWeekday(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const parts = getVietnamDateParts(new Date(`${dateStr}T12:00:00+07:00`));
  const weekday = VN_WEEKDAYS[parts.dayOfWeek] ?? '';
  return `${weekday}, ${formatVnDateDMY(dateStr)}`;
}

function formatShortVnDateTime(iso: string): string {
  const parts = getVietnamDateParts(new Date(iso));
  return `${String(parts.day).padStart(2, '0')}/${String(parts.month).padStart(2, '0')} ${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

function formatVnTimeHHmm(iso: string): string {
  const parts = getVietnamDateParts(new Date(iso));
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

function getTicketStatusPriority(status: string): number {
  if (status === 'IN_PROGRESS') return 0;
  if (status === 'PENDING') return 1;
  if (status === 'DONE') return 2;
  return 3;
}

function getExistingTicketPill(status: string): {
  label: string;
  badgeClass: string;
} {
  if (status === 'IN_PROGRESS') {
    return {
      label: 'Đã tạo ticket · Đang dọn',
      badgeClass: 'bg-sky-50 text-sky-800 border border-sky-200',
    };
  }
  if (status === 'DONE') {
    return {
      label: 'Đã tạo ticket · Đã dọn',
      badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    };
  }
  return {
    label: 'Đã tạo ticket · Chờ dọn',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
  };
}

function getTicketTypeMeta(rawType: string) {
  if (rawType in TICKET_TYPE_META) {
    return TICKET_TYPE_META[rawType as CleaningTicketType];
  }
  return TICKET_TYPE_META.STAYOVER;
}

function getTicketStatusMeta(rawStatus: string) {
  if (rawStatus in TICKET_STATUS_META) {
    return TICKET_STATUS_META[rawStatus as CleaningTicketStatus];
  }
  return TICKET_STATUS_META.PENDING;
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

function getVietnamMonthStr(isoDate: string): string {
  const parts = getVietnamDateParts(new Date(isoDate));
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}`;
}

function getVietnamNowDateTimeLocal(): string {
  const parts = getVietnamDateParts(new Date());
  return `${parts.dateStr}T${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

function formatMonthLabel(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-');
  return `Tháng ${Number(m)}/${y}`;
}

export default function HousekeepingClient({
  rooms,
  properties,
  activeBookings,
  tickets,
  initialMonth,
  todayVnStr,
  selectedDate,
  scheduleEntries,
}: Props) {
  const router = useRouter();
  const hasCleaning = rooms.some((r) => r.status === 'CLEANING');

  const [mainTab, setMainTab] = useState<MainTab>('SCHEDULE');
  const [schedulePropertyFilter, setSchedulePropertyFilter] =
    useState<string>('ALL');
  const [scheduleFilterState, setScheduleFilterState] = useState<{
    date: string;
    filter: ScheduleFilter;
  } | null>(null);
  const [activeStatus, setActiveStatus] = useState<StatusTab>(
    hasCleaning ? 'CLEANING' : 'ALL'
  );
  const [selectedProperty, setSelectedProperty] = useState<string>('ALL');
  const [ticketPropertyFilter, setTicketPropertyFilter] =
    useState<string>('ALL');

  // History & payout filters
  const [historyMonth, setHistoryMonth] = useState<string>(initialMonth);
  const [historyAssignee, setHistoryAssignee] = useState<string>('ALL');
  const [historyType, setHistoryType] = useState<string>('ALL');
  const [includeCancelled, setIncludeCancelled] = useState<boolean>(false);

  // Busy / feedback states
  const [updatingRoomId, setUpdatingRoomId] = useState<string | null>(null);
  const [updatingTicketId, setUpdatingTicketId] = useState<string | null>(null);
  const [inlineAssigneeDrafts, setInlineAssigneeDrafts] = useState<
    Record<string, string>
  >({});
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Create Ticket Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [formRoomId, setFormRoomId] = useState<string>(rooms[0]?.id ?? '');
  const [formType, setFormType] = useState<CleaningTicketType>('STAYOVER');
  const [formBookingId, setFormBookingId] = useState<string>('');
  const [formAssignee, setFormAssignee] = useState<string>('');
  const [formFee, setFormFee] = useState<string>('');
  const [formScheduledAt, setFormScheduledAt] = useState<string>('');
  const [formNote, setFormNote] = useState<string>('');

  // Rooms grouped by property for the create modal select
  const roomsByProperty = useMemo(() => {
    const map = new Map<
      string,
      { propertyName: string; rooms: HousekeepingRoomItem[] }
    >();
    for (const room of rooms) {
      const existing = map.get(room.property.id);
      if (existing) {
        existing.rooms.push(room);
      } else {
        map.set(room.property.id, {
          propertyName: room.property.name,
          rooms: [room],
        });
      }
    }
    return Array.from(map.values());
  }, [rooms]);

  // Previously used staff names (deduplicated, sorted by usage frequency)
  const knownAssignees = useMemo(() => {
    const countsMap = new Map<string, { name: string; count: number }>();
    for (const t of tickets) {
      const trimmed = t.assignee?.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      const prev = countsMap.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        countsMap.set(key, { name: trimmed, count: 1 });
      }
    }
    return Array.from(countsMap.values())
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'))
      .map((item) => item.name);
  }, [tickets]);

  // Open tickets mapped by roomId for quick badge on Room Board
  const openTicketsByRoom = useMemo(() => {
    const map = new Map<string, CleaningTicketItem[]>();
    for (const t of tickets) {
      if (t.status !== 'PENDING' && t.status !== 'IN_PROGRESS') continue;
      const list = map.get(t.roomId);
      if (list) list.push(t);
      else map.set(t.roomId, [t]);
    }
    return map;
  }, [tickets]);

  // Active tickets for Tab 2
  const activeTickets = useMemo(() => {
    return tickets
      .filter((t) => t.status === 'PENDING' || t.status === 'IN_PROGRESS')
      .filter(
        (t) =>
          ticketPropertyFilter === 'ALL' ||
          t.propertyId === ticketPropertyFilter
      )
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'IN_PROGRESS' ? -1 : 1;
        }
        const aTime = a.scheduledAt
          ? Date.parse(a.scheduledAt)
          : Date.parse(a.createdAt);
        const bTime = b.scheduledAt
          ? Date.parse(b.scheduledAt)
          : Date.parse(b.createdAt);
        return aTime - bTime;
      });
  }, [tickets, ticketPropertyFilter]);

  const totalActiveTicketsCount = useMemo(
    () =>
      tickets.filter(
        (t) => t.status === 'PENDING' || t.status === 'IN_PROGRESS'
      ).length,
    [tickets]
  );

  const pendingTicketsCount = useMemo(
    () => tickets.filter((t) => t.status === 'PENDING').length,
    [tickets]
  );

  const inProgressTicketsCount = useMemo(
    () => tickets.filter((t) => t.status === 'IN_PROGRESS').length,
    [tickets]
  );

  const stayoverSelectedDateCount = useMemo(
    () =>
      tickets.filter((t) => {
        if (t.type !== 'STAYOVER' || t.status === 'CANCELLED') return false;
        const refDate = t.scheduledAt ?? t.createdAt;
        return getVietnamDateParts(new Date(refDate)).dateStr === selectedDate;
      }).length,
    [tickets, selectedDate]
  );

  // Schedule (Lịch theo ngày) derived state
  const yesterdayVnStr = useMemo(
    () => addDaysToDateStr(todayVnStr, -1),
    [todayVnStr]
  );
  const tomorrowVnStr = useMemo(
    () => addDaysToDateStr(todayVnStr, 1),
    [todayVnStr]
  );

  const totalStayoverEntriesCount = useMemo(
    () => scheduleEntries.filter((e) => e.kind === 'STAYOVER').length,
    [scheduleEntries]
  );

  const propertyScopedScheduleEntries = useMemo(() => {
    if (schedulePropertyFilter === 'ALL') return scheduleEntries;
    return scheduleEntries.filter(
      (entry) => entry.propertyId === schedulePropertyFilter
    );
  }, [scheduleEntries, schedulePropertyFilter]);

  const scheduleCounts = useMemo(() => {
    let stayover = 0;
    let checkout = 0;
    let checkin = 0;
    for (const entry of propertyScopedScheduleEntries) {
      if (entry.kind === 'STAYOVER') stayover += 1;
      else if (entry.kind === 'CHECKOUT' || entry.kind === 'DAYUSE')
        checkout += 1;
      else if (entry.kind === 'CHECKIN') checkin += 1;
    }
    return {
      ALL: propertyScopedScheduleEntries.length,
      STAYOVER: stayover,
      CHECKOUT: checkout,
      CHECKIN: checkin,
    };
  }, [propertyScopedScheduleEntries]);

  const activeScheduleFilter: ScheduleFilter =
    scheduleFilterState && scheduleFilterState.date === selectedDate
      ? scheduleFilterState.filter
      : scheduleCounts.STAYOVER > 0
        ? 'STAYOVER'
        : 'ALL';

  const visibleScheduleEntries = useMemo(() => {
    const filtered = propertyScopedScheduleEntries.filter((entry) => {
      if (activeScheduleFilter === 'ALL') return true;
      if (activeScheduleFilter === 'STAYOVER') return entry.kind === 'STAYOVER';
      if (activeScheduleFilter === 'CHECKOUT')
        return entry.kind === 'CHECKOUT' || entry.kind === 'DAYUSE';
      return entry.kind === 'CHECKIN';
    });

    return [...filtered].sort((a, b) => {
      const kindDiff = SCHEDULE_KIND_ORDER[a.kind] - SCHEDULE_KIND_ORDER[b.kind];
      if (kindDiff !== 0) return kindDiff;
      const propCmp = a.propertyName.localeCompare(b.propertyName, 'vi');
      if (propCmp !== 0) return propCmp;
      const roomCmp = a.roomName.localeCompare(b.roomName, 'vi');
      if (roomCmp !== 0) return roomCmp;
      return Date.parse(a.checkIn) - Date.parse(b.checkIn);
    });
  }, [propertyScopedScheduleEntries, activeScheduleFilter]);

  // Non-CANCELLED tickets whose VN date falls on selectedDate, indexed for O(1) lookup
  const ticketsOnSelectedDate = useMemo(() => {
    return tickets
      .filter((t) => {
        if (t.status === 'CANCELLED') return false;
        const refDate = t.scheduledAt ?? t.createdAt;
        return getVietnamDateParts(new Date(refDate)).dateStr === selectedDate;
      })
      .sort(
        (a, b) =>
          getTicketStatusPriority(a.status) - getTicketStatusPriority(b.status)
      );
  }, [tickets, selectedDate]);

  const matchingTicketByBookingId = useMemo(() => {
    const map = new Map<string, CleaningTicketItem>();
    for (const entry of scheduleEntries) {
      // 1. Direct match by linked bookingId on selectedDate
      const linkedMatch = ticketsOnSelectedDate.find(
        (t) => t.bookingId === entry.bookingId
      );
      if (linkedMatch) {
        map.set(entry.bookingId, linkedMatch);
        continue;
      }

      // 2. Fallback match by unlinked room ticket on selectedDate
      const roomUnlinkedTickets = ticketsOnSelectedDate.filter(
        (t) => t.roomId === entry.roomId && !t.bookingId
      );
      if (roomUnlinkedTickets.length === 0) continue;

      if (entry.kind === 'STAYOVER') {
        const preferred =
          roomUnlinkedTickets.find((t) => t.type === 'STAYOVER') ??
          roomUnlinkedTickets[0];
        map.set(entry.bookingId, preferred);
      } else if (entry.kind === 'CHECKOUT' || entry.kind === 'DAYUSE') {
        const preferred =
          roomUnlinkedTickets.find((t) => t.type === 'CHECKOUT') ??
          roomUnlinkedTickets[0];
        map.set(entry.bookingId, preferred);
      } else {
        // For CHECKIN, avoid matching a previous guest's unlinked CHECKOUT ticket
        const preferred = roomUnlinkedTickets.find(
          (t) => t.type !== 'CHECKOUT'
        );
        if (preferred) {
          map.set(entry.bookingId, preferred);
        }
      }
    }
    return map;
  }, [scheduleEntries, ticketsOnSelectedDate]);

  const navigateToDate = (nextDateStr: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDateStr)) return;
    router.push(`/admin/housekeeping?date=${nextDateStr}`);
  };

  // Room Board filters
  const propertyScopedRooms = useMemo(() => {
    if (selectedProperty === 'ALL') return rooms;
    return rooms.filter((room) => room.property.id === selectedProperty);
  }, [rooms, selectedProperty]);

  const counts = useMemo(() => {
    const result = {
      CLEANING: 0,
      OCCUPIED: 0,
      AVAILABLE: 0,
      MAINTENANCE: 0,
      ALL: propertyScopedRooms.length,
    };
    for (const room of propertyScopedRooms) {
      if (room.status === 'CLEANING') result.CLEANING += 1;
      else if (room.status === 'OCCUPIED') result.OCCUPIED += 1;
      else if (room.status === 'AVAILABLE') result.AVAILABLE += 1;
      else if (room.status === 'MAINTENANCE') result.MAINTENANCE += 1;
    }
    return result;
  }, [propertyScopedRooms]);

  const totalCleaningRooms = useMemo(
    () => rooms.filter((r) => r.status === 'CLEANING').length,
    [rooms]
  );

  const visibleRooms = useMemo(() => {
    const filtered =
      activeStatus === 'ALL'
        ? propertyScopedRooms
        : propertyScopedRooms.filter((room) => room.status === activeStatus);

    return [...filtered].sort((a, b) => {
      if (activeStatus === 'CLEANING') {
        const aTime = a.nextBooking
          ? Date.parse(a.nextBooking.checkIn)
          : Infinity;
        const bTime = b.nextBooking
          ? Date.parse(b.nextBooking.checkIn)
          : Infinity;
        if (aTime !== bTime) return aTime - bTime;
      }
      const propCmp = a.property.name.localeCompare(b.property.name, 'vi');
      if (propCmp !== 0) return propCmp;
      return a.name.localeCompare(b.name, 'vi');
    });
  }, [propertyScopedRooms, activeStatus]);

  // History & Payout calculations (Tab 3)
  const pastTickets = useMemo(
    () =>
      tickets.filter((t) => t.status === 'DONE' || t.status === 'CANCELLED'),
    [tickets]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>([initialMonth]);
    if (/^\d{4}-\d{2}$/.test(initialMonth)) {
      const [baseY, baseM] = initialMonth.split('-').map(Number);
      for (let i = 1; i < 6; i += 1) {
        const d = new Date(Date.UTC(baseY, baseM - 1 - i, 1));
        set.add(
          `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
        );
      }
    }
    for (const t of pastTickets) {
      const refIso = t.completedAt ?? t.updatedAt ?? t.createdAt;
      set.add(getVietnamMonthStr(refIso));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [pastTickets, initialMonth]);

  const doneTicketsForMonthAndType = useMemo(() => {
    return pastTickets.filter((t) => {
      if (t.status !== 'DONE') return false;
      if (historyType !== 'ALL' && t.type !== historyType) return false;
      if (historyMonth !== 'ALL') {
        const refIso = t.completedAt ?? t.createdAt;
        if (getVietnamMonthStr(refIso) !== historyMonth) return false;
      }
      return true;
    });
  }, [pastTickets, historyMonth, historyType]);

  // Per-staff payout summary cards (always computed on DONE tickets matching month + type)
  const staffSummaries = useMemo(() => {
    type StaffStat = {
      key: string;
      name: string;
      totalCount: number;
      stayoverCount: number;
      checkoutCount: number;
      deepCount: number;
      totalFee: number;
    };

    const map = new Map<string, StaffStat>();
    for (const t of doneTicketsForMonthAndType) {
      const trimmed = t.assignee?.trim();
      const key = trimmed ? trimmed.toLowerCase() : UNASSIGNED_KEY;
      const displayName = trimmed || 'Chưa phân công';

      let stat = map.get(key);
      if (!stat) {
        stat = {
          key,
          name: displayName,
          totalCount: 0,
          stayoverCount: 0,
          checkoutCount: 0,
          deepCount: 0,
          totalFee: 0,
        };
        map.set(key, stat);
      }

      stat.totalCount += 1;
      if (t.type === 'STAYOVER') stat.stayoverCount += 1;
      else if (t.type === 'CHECKOUT') stat.checkoutCount += 1;
      else if (t.type === 'DEEP') stat.deepCount += 1;
      stat.totalFee += Number.isFinite(t.fee) ? t.fee : 0;
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.key === UNASSIGNED_KEY && b.key !== UNASSIGNED_KEY) return 1;
      if (b.key === UNASSIGNED_KEY && a.key !== UNASSIGNED_KEY) return -1;
      if (b.totalFee !== a.totalFee) return b.totalFee - a.totalFee;
      if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
      return a.name.localeCompare(b.name, 'vi');
    });
  }, [doneTicketsForMonthAndType]);

  const historyTotals = useMemo(() => {
    let totalCount = 0;
    let stayoverCount = 0;
    let checkoutCount = 0;
    let deepCount = 0;
    let totalFee = 0;
    for (const t of doneTicketsForMonthAndType) {
      const key = t.assignee?.trim().toLowerCase() || UNASSIGNED_KEY;
      if (historyAssignee !== 'ALL' && key !== historyAssignee) continue;
      totalCount += 1;
      if (t.type === 'STAYOVER') stayoverCount += 1;
      else if (t.type === 'CHECKOUT') checkoutCount += 1;
      else if (t.type === 'DEEP') deepCount += 1;
      totalFee += Number.isFinite(t.fee) ? t.fee : 0;
    }
    return { totalCount, stayoverCount, checkoutCount, deepCount, totalFee };
  }, [doneTicketsForMonthAndType, historyAssignee]);

  const filteredHistoryRows = useMemo(() => {
    return pastTickets
      .filter((t) => {
        if (!includeCancelled && t.status !== 'DONE') return false;
        if (historyType !== 'ALL' && t.type !== historyType) return false;
        if (historyMonth !== 'ALL') {
          const refIso = t.completedAt ?? t.updatedAt ?? t.createdAt;
          if (getVietnamMonthStr(refIso) !== historyMonth) return false;
        }
        if (historyAssignee !== 'ALL') {
          const key = t.assignee?.trim().toLowerCase() || UNASSIGNED_KEY;
          if (key !== historyAssignee) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aTime = Date.parse(a.completedAt ?? a.updatedAt ?? a.createdAt);
        const bTime = Date.parse(b.completedAt ?? b.updatedAt ?? b.createdAt);
        return bTime - aTime;
      });
  }, [
    pastTickets,
    includeCancelled,
    historyType,
    historyMonth,
    historyAssignee,
  ]);

  const historyAssigneeOptions = useMemo(() => {
    const map = new Map<string, string>();
    let hasUnassigned = false;
    for (const t of pastTickets) {
      const trimmed = t.assignee?.trim();
      if (trimmed) {
        map.set(trimmed.toLowerCase(), trimmed);
      } else {
        hasUnassigned = true;
      }
    }
    const list = Array.from(map.entries())
      .map(([key, name]) => ({ key, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    if (hasUnassigned) {
      list.push({ key: UNASSIGNED_KEY, name: 'Chưa phân công' });
    }
    return list;
  }, [pastTickets]);

  const bookingsForSelectedRoom = useMemo(() => {
    const map = new Map<string, ActiveBookingOption>();
    for (const b of activeBookings) {
      if (b.roomId === formRoomId) {
        map.set(b.id, b);
      }
    }
    for (const entry of scheduleEntries) {
      if (entry.roomId === formRoomId && !map.has(entry.bookingId)) {
        map.set(entry.bookingId, {
          id: entry.bookingId,
          roomId: entry.roomId,
          roomName: entry.roomName,
          propertyName: entry.propertyName,
          checkIn: entry.checkIn,
          checkOut: entry.checkOut,
          status: entry.bookingStatus,
          bookingType: entry.bookingType,
          guestName: entry.guestName,
          isCurrentlyStaying: entry.kind === 'STAYOVER',
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => Date.parse(a.checkIn) - Date.parse(b.checkIn)
    );
  }, [activeBookings, scheduleEntries, formRoomId]);

  // Handlers
  const openCreateModal = (preset?: {
    roomId?: string;
    type?: CleaningTicketType;
    bookingId?: string | null;
    scheduledAt?: string;
  }) => {
    const targetRoomId = preset?.roomId || rooms[0]?.id || '';
    const targetType: CleaningTicketType = preset?.type ?? 'STAYOVER';
    const matchingBookings = activeBookings.filter(
      (b) => b.roomId === targetRoomId
    );
    const defaultBooking =
      preset?.bookingId !== undefined
        ? preset.bookingId
        : targetType === 'STAYOVER'
          ? (matchingBookings.find((b) => b.isCurrentlyStaying)?.id ??
            matchingBookings[0]?.id ??
            '')
          : '';

    setModalError(null);
    setFormRoomId(targetRoomId);
    setFormType(targetType);
    setFormBookingId(defaultBooking || '');
    setFormAssignee('');
    setFormFee('');
    setFormScheduledAt(preset?.scheduledAt ?? '');
    setFormNote('');
    setIsModalOpen(true);
  };

  const handleRoomSelectionChange = (nextRoomId: string) => {
    setFormRoomId(nextRoomId);
    if (formType === 'STAYOVER') {
      const matching = activeBookings.filter((b) => b.roomId === nextRoomId);
      const preferred =
        matching.find((b) => b.isCurrentlyStaying) ?? matching[0];
      setFormBookingId(preferred?.id ?? '');
    } else {
      setFormBookingId('');
    }
  };

  const handleTypeSelectionChange = (nextType: CleaningTicketType) => {
    setFormType(nextType);
    if (nextType === 'STAYOVER') {
      const matching = activeBookings.filter((b) => b.roomId === formRoomId);
      const preferred =
        matching.find((b) => b.isCurrentlyStaying) ?? matching[0];
      if (!formBookingId && preferred) {
        setFormBookingId(preferred.id);
      }
    }
  };

  const handleStatusUpdate = (
    room: HousekeepingRoomItem,
    targetStatus: RoomStatus,
    actionLabel: string
  ) => {
    setFeedback(null);
    setUpdatingRoomId(room.id);
    startTransition(async () => {
      try {
        const res = await updateRoomStatus(room.id, targetStatus);
        if (!res.success) {
          setFeedback({
            type: 'error',
            text: res.error || 'Không thể cập nhật trạng thái phòng.',
          });
          return;
        }
        setFeedback({
          type: 'success',
          text: `Đã cập nhật phòng ${room.name} (${actionLabel}).`,
        });
        router.refresh();
      } catch (err) {
        console.error(err);
        setFeedback({
          type: 'error',
          text: 'Có lỗi xảy ra khi cập nhật trạng thái phòng.',
        });
      } finally {
        setUpdatingRoomId(null);
      }
    });
  };

  const handleCreateTicketSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError(null);
    setFeedback(null);

    if (!formRoomId) {
      setModalError('Vui lòng chọn phòng.');
      return;
    }

    const fd = new FormData();
    fd.set('roomId', formRoomId);
    fd.set('type', formType);
    if (formBookingId) fd.set('bookingId', formBookingId);
    if (formAssignee.trim()) fd.set('assignee', formAssignee.trim());
    if (formFee.trim()) fd.set('fee', formFee.trim());
    if (formScheduledAt.trim()) fd.set('scheduledAt', formScheduledAt.trim());
    if (formNote.trim()) fd.set('note', formNote.trim());

    startTransition(async () => {
      try {
        const res = await createCleaningTicket(fd);
        if (!res.ok) {
          setModalError(res.error || 'Không thể tạo ticket dọn phòng.');
          return;
        }
        const selectedRoom = rooms.find((r) => r.id === formRoomId);
        setIsModalOpen(false);
        if (mainTab !== 'SCHEDULE') {
          setMainTab('TICKETS');
        }
        setFeedback({
          type: 'success',
          text: `Đã tạo ticket ${getTicketTypeMeta(formType).shortLabel.toLowerCase()} cho phòng ${selectedRoom?.name ?? ''}.`,
        });
        router.refresh();
      } catch (err) {
        console.error(err);
        setModalError('Có lỗi xảy ra khi tạo ticket.');
      }
    });
  };

  const handleTicketStatusChange = (
    ticket: CleaningTicketItem,
    nextStatus: CleaningTicketStatus,
    actionLabel: string,
    overrideAssignee?: string | null
  ) => {
    setFeedback(null);
    setUpdatingTicketId(ticket.id);
    const draftedAssignee =
      overrideAssignee !== undefined
        ? overrideAssignee
        : inlineAssigneeDrafts[ticket.id];

    startTransition(async () => {
      try {
        const res = await updateCleaningTicketStatus(
          ticket.id,
          nextStatus,
          draftedAssignee
        );
        if (!res.ok) {
          setFeedback({
            type: 'error',
            text: res.error || 'Không thể cập nhật ticket.',
          });
          return;
        }
        const autoReadySuffix =
          ticket.type === 'CHECKOUT' &&
          nextStatus === 'DONE' &&
          ticket.roomStatus === 'CLEANING'
            ? ' • Phòng đã tự động chuyển sang Sẵn sàng.'
            : '';
        setInlineAssigneeDrafts((prev) => {
          if (!(ticket.id in prev)) return prev;
          const next = { ...prev };
          delete next[ticket.id];
          return next;
        });
        setFeedback({
          type: 'success',
          text: `Ticket phòng ${ticket.roomName}: ${actionLabel}.${autoReadySuffix}`,
        });
        router.refresh();
      } catch (err) {
        console.error(err);
        setFeedback({
          type: 'error',
          text: 'Có lỗi xảy ra khi cập nhật ticket.',
        });
      } finally {
        setUpdatingTicketId(null);
      }
    });
  };

  const handleTicketDelete = (ticket: CleaningTicketItem) => {
    const confirmed = window.confirm(
      `Xóa vĩnh viễn ticket ${getTicketTypeMeta(ticket.type).shortLabel} của phòng ${ticket.roomName}?`
    );
    if (!confirmed) return;

    setFeedback(null);
    setUpdatingTicketId(ticket.id);
    startTransition(async () => {
      try {
        const res = await deleteCleaningTicket(ticket.id);
        if (!res.ok) {
          setFeedback({
            type: 'error',
            text: res.error || 'Không thể xóa ticket.',
          });
          return;
        }
        setFeedback({
          type: 'success',
          text: `Đã xóa ticket của phòng ${ticket.roomName}.`,
        });
        router.refresh();
      } catch (err) {
        console.error(err);
        setFeedback({
          type: 'error',
          text: 'Có lỗi xảy ra khi xóa ticket.',
        });
      } finally {
        setUpdatingTicketId(null);
      }
    });
  };

  const roomStatusTabs: { key: StatusTab; label: string; count: number }[] = [
    { key: 'CLEANING', label: 'Cần dọn', count: counts.CLEANING },
    { key: 'OCCUPIED', label: 'Đang ở', count: counts.OCCUPIED },
    { key: 'AVAILABLE', label: 'Sẵn sàng', count: counts.AVAILABLE },
    { key: 'MAINTENANCE', label: 'Bảo trì', count: counts.MAINTENANCE },
    { key: 'ALL', label: 'Tất cả', count: counts.ALL },
  ];

  const mainTabs: {
    key: MainTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | number;
    badgeUrgent?: boolean;
    badgeGold?: boolean;
  }[] = [
    {
      key: 'SCHEDULE',
      label: 'Lịch theo ngày',
      icon: CalendarDays,
      badge: `${totalStayoverEntriesCount} lưu trú`,
      badgeGold: totalStayoverEntriesCount > 0,
    },
    {
      key: 'ROOMS',
      label: 'Phòng cần dọn',
      icon: Sparkles,
      badge: totalCleaningRooms,
      badgeUrgent: totalCleaningRooms > 0,
    },
    {
      key: 'TICKETS',
      label: 'Ticket dọn phòng',
      icon: ClipboardList,
      badge: totalActiveTicketsCount,
      badgeUrgent: totalActiveTicketsCount > 0,
    },
    {
      key: 'HISTORY',
      label: 'Lịch sử & Tính công',
      icon: History,
      badge: pastTickets.filter((t) => t.status === 'DONE').length,
    },
  ];

  const scheduleFilterChips: {
    key: ScheduleFilter;
    label: string;
    count: number;
  }[] = [
    { key: 'ALL', label: 'Tất cả', count: scheduleCounts.ALL },
    { key: 'STAYOVER', label: 'Lưu trú', count: scheduleCounts.STAYOVER },
    { key: 'CHECKOUT', label: 'Trả phòng', count: scheduleCounts.CHECKOUT },
    { key: 'CHECKIN', label: 'Nhận phòng', count: scheduleCounts.CHECKIN },
  ];

  const selectedDateRelativeTag =
    selectedDate === todayVnStr
      ? 'Hôm nay'
      : selectedDate === yesterdayVnStr
        ? 'Hôm qua'
        : selectedDate === tomorrowVnStr
          ? 'Ngày mai'
          : `Đang xem ${formatShortVnDate(selectedDate)}`;

  return (
    <div className="space-y-5">
      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100"
            aria-label="Đóng thông báo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Top Navigation Tabs + Global CTA */}
      <div className="rounded-2xl border border-[#e8dfd0] bg-[#FDFBF7] p-2.5 shadow-sm flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {mainTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = mainTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setMainTab(tab.key)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-[#171310] text-[#FDFBF7] shadow-sm'
                    : 'text-[#171310]/75 hover:bg-[#171310]/5 hover:text-[#171310]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    isActive ? 'text-[#cba858]' : 'text-[#171310]/55'
                  }`}
                />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold ${
                      isActive
                        ? 'bg-[#cba858] text-[#171310]'
                        : tab.badgeUrgent
                          ? 'bg-rose-100 text-rose-800'
                          : tab.badgeGold
                            ? 'bg-[#cba858]/20 text-[#7a5d17]'
                            : 'bg-[#171310]/10 text-[#171310]/70'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() =>
            openCreateModal({
              type: 'STAYOVER',
              scheduledAt:
                mainTab === 'SCHEDULE' ? `${selectedDate}T11:00` : undefined,
            })
          }
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#cba858] px-4 py-2.5 text-sm font-semibold text-[#171310] shadow-sm hover:bg-[#b99646] transition-colors shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Tạo ticket dọn</span>
        </button>
      </div>

      {/* ==================== TAB 0: LỊCH THEO NGÀY ==================== */}
      {mainTab === 'SCHEDULE' && (
        <div className="space-y-5">
          {/* Date Calendar Toolbar */}
          <div className="rounded-2xl border border-[#e8dfd0] bg-[#FDFBF7] p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-heading uppercase tracking-wider text-[#171310]">
                    Lịch lưu trú theo ngày
                  </h3>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      selectedDate === todayVnStr
                        ? 'bg-[#171310] text-[#cba858]'
                        : 'bg-[#cba858]/20 text-[#7a5d17] border border-[#cba858]/40'
                    }`}
                  >
                    {selectedDateRelativeTag}
                  </span>
                </div>
                <p className="text-sm text-[#171310]/65 mt-0.5">
                  {formatVnDateWithWeekday(selectedDate)} • Chọn ngày để xem
                  phòng đang lưu trú và tạo ticket dọn 1 chạm
                </p>
              </div>

              {/* Date Stepper + Native Date Picker */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-xl border border-[#e8dfd0] bg-white p-1 shadow-xs">
                  <button
                    type="button"
                    onClick={() =>
                      navigateToDate(addDaysToDateStr(selectedDate, -1))
                    }
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#171310] hover:bg-[#FDFBF7] hover:text-[#a37f29] transition-colors"
                    aria-label="Ngày trước"
                    title="Ngày trước"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <label htmlFor="housekeeping-date-picker" className="sr-only">
                    Chọn ngày xem lịch lưu trú
                  </label>
                  <input
                    id="housekeeping-date-picker"
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) navigateToDate(e.target.value);
                    }}
                    className="min-h-[44px] border-0 bg-transparent px-2 text-base md:text-sm font-semibold text-[#171310] focus:outline-none focus:ring-0"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      navigateToDate(addDaysToDateStr(selectedDate, 1))
                    }
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#171310] hover:bg-[#FDFBF7] hover:text-[#a37f29] transition-colors"
                    aria-label="Ngày sau"
                    title="Ngày sau"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                {/* Quick Day Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'Hôm qua', dateStr: yesterdayVnStr },
                    { label: 'Hôm nay', dateStr: todayVnStr },
                    { label: 'Ngày mai', dateStr: tomorrowVnStr },
                  ].map((chip) => {
                    const isSelected = selectedDate === chip.dateStr;
                    return (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => navigateToDate(chip.dateStr)}
                        className={`inline-flex min-h-[44px] items-center rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
                          isSelected
                            ? 'bg-[#171310] text-[#cba858] shadow-xs'
                            : 'bg-white border border-[#e8dfd0] text-[#171310]/80 hover:border-[#cba858] hover:text-[#171310]'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Category Filter Chips + Property Filter */}
            <div className="pt-3.5 border-t border-[#e8dfd0] flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-2">
                {scheduleFilterChips.map((chip) => {
                  const isActive = activeScheduleFilter === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() =>
                        setScheduleFilterState({
                          date: selectedDate,
                          filter: chip.key,
                        })
                      }
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[#cba858] text-[#171310] font-semibold shadow-xs'
                          : 'bg-white border border-[#e8dfd0] text-[#171310]/75 hover:border-[#cba858]/70 hover:text-[#171310]'
                      }`}
                    >
                      <span>{chip.label}</span>
                      <span
                        className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold ${
                          isActive
                            ? 'bg-[#171310]/15 text-[#171310]'
                            : chip.key === 'STAYOVER' && chip.count > 0
                              ? 'bg-[#cba858]/20 text-[#7a5d17]'
                              : 'bg-[#F4F0EA] text-[#171310]/70'
                        }`}
                      >
                        {chip.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#171310]/50 shrink-0" />
                <label htmlFor="schedule-property-filter" className="sr-only">
                  Lọc lịch theo cơ sở
                </label>
                <select
                  id="schedule-property-filter"
                  value={schedulePropertyFilter}
                  onChange={(e) => setSchedulePropertyFilter(e.target.value)}
                  className="min-h-[44px] w-full sm:w-auto sm:min-w-[200px] rounded-xl border border-[#e8dfd0] bg-white px-3 py-2 text-base md:text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30"
                >
                  <option value="ALL">
                    Tất cả cơ sở ({scheduleEntries.length} phòng)
                  </option>
                  {properties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Schedule Room Cards Grid */}
          {visibleScheduleEntries.length === 0 ? (
            <div className="rounded-2xl border border-[#e8dfd0] bg-[#FDFBF7] p-10 text-center">
              <BedDouble className="h-10 w-10 text-[#cba858] mx-auto mb-3" />
              <h3 className="text-base sm:text-lg font-semibold text-[#171310]">
                {activeScheduleFilter === 'STAYOVER'
                  ? `Không có phòng lưu trú ngày ${formatVnDateDMY(selectedDate)}`
                  : activeScheduleFilter === 'CHECKOUT'
                    ? `Không có phòng trả phòng ngày ${formatVnDateDMY(selectedDate)}`
                    : activeScheduleFilter === 'CHECKIN'
                      ? `Không có phòng nhận phòng ngày ${formatVnDateDMY(selectedDate)}`
                      : `Không có lịch lưu trú ngày ${formatVnDateDMY(selectedDate)}`}
              </h3>
              <p className="text-sm text-[#171310]/60 mt-1 max-w-md mx-auto">
                {activeScheduleFilter === 'STAYOVER' && scheduleCounts.ALL > 0
                  ? `Ngày ${formatShortVnDate(selectedDate)} có ${scheduleCounts.CHECKOUT} phòng trả phòng và ${scheduleCounts.CHECKIN} phòng nhận phòng.`
                  : 'Chọn ngày khác bằng thanh lịch phía trên để kiểm tra danh sách phòng cần dọn lưu.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {activeScheduleFilter !== 'ALL' && scheduleCounts.ALL > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setScheduleFilterState({
                        date: selectedDate,
                        filter: 'ALL',
                      })
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#171310] px-4 py-2 text-sm font-semibold text-[#FDFBF7] hover:bg-[#2a231e] transition-colors"
                  >
                    <span>Xem tất cả ({scheduleCounts.ALL})</span>
                  </button>
                )}
                {selectedDate !== todayVnStr && (
                  <button
                    type="button"
                    onClick={() => navigateToDate(todayVnStr)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#e8dfd0] bg-white px-4 py-2 text-sm font-semibold text-[#171310] hover:border-[#cba858] transition-colors"
                  >
                    <span>Về hôm nay</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {visibleScheduleEntries.map((entry) => {
                const kindMeta = SCHEDULE_KIND_META[entry.kind];
                const existingTicket = matchingTicketByBookingId.get(
                  entry.bookingId
                );
                const existingTicketPill = existingTicket
                  ? getExistingTicketPill(existingTicket.status)
                  : null;
                const showPackageBadge = entry.bookingType !== 'DAILY';
                const dayuseScheduledAt = `${selectedDate}T${formatVnTimeHHmm(entry.checkOut)}`;

                return (
                  <div
                    key={entry.bookingId}
                    className={`rounded-2xl border bg-white p-5 shadow-sm flex flex-col justify-between gap-4 transition-shadow hover:shadow-md ${kindMeta.cardAccentClass}`}
                  >
                    <div className="space-y-3">
                      {/* Header: Room + Property + Classification Badges */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h4 className="text-lg font-bold text-[#171310] truncate">
                            {entry.roomName}
                          </h4>
                          <p className="text-xs text-[#171310]/60 truncate">
                            {entry.propertyName}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${kindMeta.badgeClass}`}
                          >
                            {entry.kind === 'STAYOVER' && (
                              <BedDouble className="h-3 w-3" />
                            )}
                            {entry.kind === 'CHECKOUT' && (
                              <LogOut className="h-3 w-3" />
                            )}
                            {entry.kind === 'DAYUSE' && (
                              <Sun className="h-3 w-3" />
                            )}
                            {entry.kind === 'CHECKIN' && (
                              <LogIn className="h-3 w-3" />
                            )}
                            <span>{kindMeta.label}</span>
                          </span>
                          {entry.kind === 'STAYOVER' &&
                            entry.stayNightIndex !== null &&
                            entry.totalNights !== null && (
                              <span className="inline-flex items-center rounded-full bg-[#171310] px-2.5 py-0.5 text-xs font-semibold text-[#cba858]">
                                Đêm thứ {entry.stayNightIndex}/{entry.totalNights}
                              </span>
                            )}
                        </div>
                      </div>

                      {/* Guest & Stay Interval */}
                      <div className="rounded-xl border border-[#e8dfd0] bg-[#FDFBF7] px-3.5 py-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#171310] min-w-0">
                            <User className="h-3.5 w-3.5 text-[#cba858] shrink-0" />
                            <span className="truncate">{entry.guestName}</span>
                          </span>
                          <span className="shrink-0 text-[11px] font-medium text-[#171310]/60">
                            {getBookingStatusLabel(entry.bookingStatus)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#171310]/75">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <Clock className="h-3.5 w-3.5 text-[#171310]/45 shrink-0" />
                            <span>
                              {formatShortVnDateTime(entry.checkIn)} →{' '}
                              {formatShortVnDateTime(entry.checkOut)}
                            </span>
                          </span>
                          {showPackageBadge && (
                            <span className="rounded-full bg-white border border-[#e8dfd0] px-2 py-0.5 text-[11px] font-medium text-[#171310]/70">
                              {getPackageLabel(entry.bookingType, 'vi')}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Existing Ticket Status Indicator */}
                      {existingTicket && existingTicketPill && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e8dfd0] bg-[#FDFBF7]/70 px-3 py-2 text-xs">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${existingTicketPill.badgeClass}`}
                          >
                            <ClipboardList className="h-3 w-3" />
                            <span>{existingTicketPill.label}</span>
                          </span>
                          <span className="text-[11px] text-[#171310]/60">
                            {getTicketTypeMeta(existingTicket.type).shortLabel}
                            {existingTicket.assignee
                              ? ` • ${existingTicket.assignee}`
                              : ''}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* 1-Tap Action Footer */}
                    <div className="pt-3 border-t border-[#efe9de] flex items-center justify-between gap-2">
                      {existingTicket ? (
                        <>
                          <span className="text-xs font-medium text-[#171310]/50">
                            Đã có ticket ngày {formatShortVnDate(selectedDate)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (existingTicket.status === 'DONE') {
                                const refIso =
                                  existingTicket.completedAt ??
                                  existingTicket.updatedAt ??
                                  existingTicket.createdAt;
                                setHistoryMonth(getVietnamMonthStr(refIso));
                                setMainTab('HISTORY');
                              } else {
                                setMainTab('TICKETS');
                              }
                            }}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#e8dfd0] bg-[#FDFBF7] px-4 py-2 text-xs font-semibold text-[#171310] hover:border-[#cba858] hover:bg-[#cba858]/15 transition-colors"
                          >
                            <ClipboardList className="h-3.5 w-3.5 text-[#a37f29]" />
                            <span>Xem ticket</span>
                          </button>
                        </>
                      ) : entry.kind === 'STAYOVER' ? (
                        <button
                          type="button"
                          onClick={() =>
                            openCreateModal({
                              roomId: entry.roomId,
                              bookingId: entry.bookingId,
                              type: 'STAYOVER',
                              scheduledAt: `${selectedDate}T11:00`,
                            })
                          }
                          className="w-full inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#cba858] px-4 py-2.5 text-sm font-semibold text-[#171310] shadow-xs hover:bg-[#b99646] transition-colors"
                        >
                          <Plus className="h-4 w-4" />
                          <span>Ticket dọn lưu</span>
                        </button>
                      ) : entry.kind === 'CHECKOUT' ||
                        entry.kind === 'DAYUSE' ? (
                        <button
                          type="button"
                          onClick={() =>
                            openCreateModal({
                              roomId: entry.roomId,
                              bookingId: entry.bookingId,
                              type: 'CHECKOUT',
                              scheduledAt:
                                entry.kind === 'DAYUSE'
                                  ? dayuseScheduledAt
                                  : `${selectedDate}T11:00`,
                            })
                          }
                          className="w-full inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#171310] px-4 py-2.5 text-sm font-semibold text-[#FDFBF7] shadow-xs hover:bg-[#2a231e] transition-colors"
                        >
                          <Plus className="h-4 w-4 text-[#cba858]" />
                          <span>Ticket trả phòng</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            openCreateModal({
                              roomId: entry.roomId,
                              bookingId: entry.bookingId,
                              type: 'DEEP',
                              scheduledAt: `${selectedDate}T11:00`,
                            })
                          }
                          className="w-full inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#e8dfd0] bg-[#FDFBF7] px-4 py-2.5 text-sm font-semibold text-[#171310] hover:border-[#cba858] hover:bg-[#cba858]/15 transition-colors"
                        >
                          <Plus className="h-4 w-4 text-[#a37f29]" />
                          <span>Ticket chuẩn bị phòng</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 1: PHÒNG CẦN DỌN ==================== */}
      {mainTab === 'ROOMS' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="bg-[#FDFBF7] rounded-xl shadow-sm border border-[#e7dfd1] p-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              {roomStatusTabs.map((tab) => {
                const isActive = activeStatus === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveStatus(tab.key)}
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#cba858] text-[#171310] font-semibold shadow-sm'
                        : 'bg-white border border-[#e7dfd1] text-[#171310]/75 hover:bg-[#171310]/5'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                        isActive
                          ? 'bg-[#171310]/15 text-[#171310]'
                          : tab.key === 'CLEANING' && tab.count > 0
                            ? 'bg-red-100 text-red-800'
                            : 'bg-[#F4F0EA] text-[#171310]/70'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#171310]/50 shrink-0" />
              <label htmlFor="housekeeping-property-filter" className="sr-only">
                Lọc theo cơ sở
              </label>
              <select
                id="housekeeping-property-filter"
                value={selectedProperty}
                onChange={(e) => setSelectedProperty(e.target.value)}
                className="rounded-lg border border-[#dfd5c3] bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30 min-w-[200px]"
              >
                <option value="ALL">Tất cả cơ sở ({rooms.length})</option>
                {properties.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Room Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {visibleRooms.length === 0 ? (
              <div className="col-span-full p-10 text-center bg-[#FDFBF7] rounded-xl border border-[#e7dfd1]">
                {activeStatus === 'CLEANING' ? (
                  <>
                    <Sparkles className="h-9 w-9 text-[#cba858] mx-auto mb-2" />
                    <h3 className="text-lg font-semibold text-[#171310]">
                      Tuyệt vời!
                    </h3>
                    <p className="text-sm text-[#171310]/65 mt-1">
                      Hiện không có phòng nào cần dọn dẹp.
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="text-base font-semibold text-[#171310]">
                      Không có phòng nào phù hợp
                    </h3>
                    <p className="text-sm text-[#171310]/65 mt-1">
                      Hãy thử chọn trạng thái hoặc cơ sở khác.
                    </p>
                  </>
                )}
              </div>
            ) : (
              visibleRooms.map((room) => {
                const statusKey = (
                  room.status in STATUS_META ? room.status : 'AVAILABLE'
                ) as RoomStatus;
                const meta = STATUS_META[statusKey];
                const isBusy = isPending && updatingRoomId === room.id;
                const isUrgentTurnaround =
                  room.status === 'CLEANING' && Boolean(room.nextBooking);
                const roomOpenTickets = openTicketsByRoom.get(room.id) ?? [];

                return (
                  <div
                    key={room.id}
                    className={`bg-white rounded-xl shadow-sm border ${meta.cardBorderClass} p-5 flex flex-col justify-between transition-shadow hover:shadow-md`}
                  >
                    <div>
                      {/* Header */}
                      <div className="flex justify-between items-start gap-3 mb-3">
                        <div>
                          <h3 className="text-lg font-bold text-[#171310]">
                            {room.name}
                          </h3>
                          <p className="text-sm text-[#171310]/60">
                            {room.property.name}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>

                      {/* Active Ticket Indicator */}
                      {roomOpenTickets.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setMainTab('TICKETS')}
                          className="mb-3 w-full text-left rounded-lg border border-[#cba858]/40 bg-[#FDFBF7] px-3 py-2 text-xs text-[#171310] hover:bg-[#cba858]/10 transition-colors flex items-center justify-between gap-2"
                        >
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <ClipboardList className="h-3.5 w-3.5 text-[#cba858]" />
                            <span>
                              {roomOpenTickets.length} ticket đang mở (
                              {getTicketTypeMeta(
                                roomOpenTickets[0].type
                              ).shortLabel}
                              )
                            </span>
                          </span>
                          <span className="text-[11px] font-medium text-[#7a5d17] underline">
                            Xem
                          </span>
                        </button>
                      )}

                      {/* Staying / Upcoming Booking Highlight */}
                      {room.currentBooking ? (
                        <div className="mb-4 rounded-lg border border-[#cba858]/40 bg-[#FDFBF7] px-3 py-2.5 text-xs text-[#171310]">
                          <div className="flex items-center gap-1.5 font-semibold text-[#7a5d17]">
                            <User className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Khách đang ở: {room.currentBooking.guestName}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#171310]/70">
                            <span>
                              Trả phòng:{' '}
                              {formatVietnamDateTime(
                                new Date(room.currentBooking.checkOut),
                                'vi'
                              )}
                            </span>
                            <span className="shrink-0 font-medium">
                              {getBookingStatusLabel(
                                room.currentBooking.status
                              )}
                            </span>
                          </div>
                        </div>
                      ) : (
                        room.nextBooking && (
                          <div
                            className={`mb-4 rounded-lg border px-3 py-2.5 text-xs ${
                              isUrgentTurnaround
                                ? 'border-amber-300 bg-amber-50 text-amber-950'
                                : 'border-sky-200 bg-sky-50/80 text-sky-900'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 font-semibold">
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                Khách kế tiếp:{' '}
                                {formatVietnamDateTime(
                                  new Date(room.nextBooking.checkIn),
                                  'vi'
                                )}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] opacity-85">
                              <span className="truncate">
                                {room.nextBooking.guestName}
                              </span>
                              <span className="shrink-0 font-medium">
                                {getBookingStatusLabel(room.nextBooking.status)}
                              </span>
                            </div>
                          </div>
                        )
                      )}

                      {/* Room Details */}
                      <div className="text-sm text-[#171310]/75 space-y-1 mb-5">
                        <p>
                          <span className="text-[#171310]/45">Loại phòng:</span>{' '}
                          <span className="font-medium text-[#171310]">
                            {room.roomType}
                          </span>
                        </p>
                        {room.bedType && (
                          <p>
                            <span className="text-[#171310]/45">
                              Loại giường:
                            </span>{' '}
                            <span className="font-medium text-[#171310]">
                              {room.bedType}
                            </span>
                          </p>
                        )}
                        {room.area && (
                          <p>
                            <span className="text-[#171310]/45">
                              Diện tích:
                            </span>{' '}
                            <span className="font-medium text-[#171310]">
                              {room.area}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions Footer */}
                    <div className="mt-auto pt-3.5 border-t border-[#efe9de] space-y-2.5">
                      {/* 1-tap Stayover Ticket Shortcut */}
                      <button
                        type="button"
                        onClick={() =>
                          openCreateModal({
                            roomId: room.id,
                            type: 'STAYOVER',
                            bookingId:
                              room.currentBooking?.id ??
                              room.nextBooking?.id ??
                              null,
                          })
                        }
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#cba858]/60 bg-[#FDFBF7] px-3 py-2 text-xs font-semibold text-[#171310] hover:bg-[#cba858]/20 transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5 text-[#a37f29]" />
                        <span>Tạo ticket dọn lưu</span>
                      </button>

                      {/* Existing One-Tap Room Status Actions */}
                      <div className="flex flex-wrap gap-2 justify-end">
                        {room.status === 'CLEANING' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusUpdate(
                                  room,
                                  'MAINTENANCE',
                                  'Bảo trì'
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 transition-colors"
                            >
                              <Wrench className="h-3.5 w-3.5" />
                              <span>Bảo trì</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusUpdate(
                                  room,
                                  'AVAILABLE',
                                  'Đã dọn xong'
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-sm"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>
                                {isBusy ? 'Đang lưu...' : 'Đã dọn xong'}
                              </span>
                            </button>
                          </>
                        )}

                        {room.status === 'MAINTENANCE' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusUpdate(room, 'CLEANING', 'Cần dọn')
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 transition-colors"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>Cần dọn</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusUpdate(
                                  room,
                                  'AVAILABLE',
                                  'Mở bán lại'
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-sm"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>
                                {isBusy ? 'Đang lưu...' : 'Mở bán lại'}
                              </span>
                            </button>
                          </>
                        )}

                        {room.status === 'AVAILABLE' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusUpdate(room, 'CLEANING', 'Cần dọn')
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 transition-colors"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>Cần dọn</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusUpdate(
                                  room,
                                  'MAINTENANCE',
                                  'Bảo trì'
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 transition-colors"
                            >
                              <Wrench className="h-3.5 w-3.5" />
                              <span>Bảo trì</span>
                            </button>
                          </>
                        )}

                        {room.status === 'OCCUPIED' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusUpdate(room, 'CLEANING', 'Cần dọn')
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 transition-colors"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>Cần dọn</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusUpdate(
                                  room,
                                  'MAINTENANCE',
                                  'Bảo trì'
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 transition-colors"
                            >
                              <Wrench className="h-3.5 w-3.5" />
                              <span>Bảo trì</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleStatusUpdate(
                                  room,
                                  'AVAILABLE',
                                  'Mở bán lại'
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 transition-colors"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Mở bán lại</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: TICKET DỌN PHÒNG ==================== */}
      {mainTab === 'TICKETS' && (
        <div className="space-y-5">
          {/* Summary KPI + Toolbar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#e7dfd1] bg-[#FDFBF7] p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#171310]/55">
                  Chờ dọn
                </p>
                <p className="text-2xl font-bold text-[#171310] mt-1">
                  {pendingTicketsCount}
                </p>
              </div>
              <div className="h-10 w-10 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center">
                <Clock className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-xl border border-[#e7dfd1] bg-[#FDFBF7] p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#171310]/55">
                  Đang thực hiện
                </p>
                <p className="text-2xl font-bold text-[#171310] mt-1">
                  {inProgressTicketsCount}
                </p>
              </div>
              <div className="h-10 w-10 rounded-full bg-sky-100 text-sky-800 flex items-center justify-center">
                <Play className="h-5 w-5" />
              </div>
            </div>

            <div className="rounded-xl border border-[#cba858]/40 bg-[#171310] p-4 flex items-center justify-between text-[#FDFBF7]">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#cba858]">
                    {selectedDate === todayVnStr
                      ? 'Dọn lưu hôm nay'
                      : `Dọn lưu ${formatShortVnDate(selectedDate)}`}
                  </p>
                  {selectedDate !== todayVnStr && (
                    <span className="inline-flex items-center rounded-full bg-[#cba858]/20 px-2 py-0.5 text-[10px] font-semibold text-[#cba858]">
                      Đang xem {formatShortVnDate(selectedDate)}
                    </span>
                  )}
                </div>
                <p className="text-2xl font-bold mt-1">
                  {stayoverSelectedDateCount}
                </p>
              </div>
              <div className="h-10 w-10 rounded-full bg-[#cba858]/20 text-[#cba858] flex items-center justify-center shrink-0">
                <Sparkles className="h-5 w-5" />
              </div>
            </div>
          </div>

          {/* Filter + Prominent Create Button */}
          <div className="bg-[#FDFBF7] rounded-xl border border-[#e7dfd1] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#171310]/50 shrink-0" />
              <label htmlFor="ticket-property-filter" className="sr-only">
                Lọc ticket theo cơ sở
              </label>
              <select
                id="ticket-property-filter"
                value={ticketPropertyFilter}
                onChange={(e) => setTicketPropertyFilter(e.target.value)}
                className="rounded-lg border border-[#dfd5c3] bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30 min-w-[200px]"
              >
                <option value="ALL">
                  Tất cả cơ sở ({totalActiveTicketsCount} ticket)
                </option>
                {properties.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => openCreateModal({ type: 'STAYOVER' })}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#171310] px-4 py-2.5 text-sm font-semibold text-[#FDFBF7] hover:bg-[#2a231e] transition-colors shadow-sm"
            >
              <Plus className="h-4 w-4 text-[#cba858]" />
              <span>+ Tạo ticket dọn</span>
            </button>
          </div>

          {/* Active Ticket Cards */}
          {activeTickets.length === 0 ? (
            <div className="rounded-2xl border border-[#e7dfd1] bg-[#FDFBF7] p-12 text-center">
              <ClipboardList className="h-10 w-10 text-[#cba858] mx-auto mb-3" />
              <h3 className="text-lg font-semibold text-[#171310]">
                Chưa có ticket dọn phòng đang hoạt động
              </h3>
              <p className="text-sm text-[#171310]/60 mt-1 max-w-md mx-auto">
                Tạo ticket <strong>Dọn lưu</strong> khi khách đang ở yêu cầu dọn
                phòng, hoặc tạo ticket <strong>Trả phòng / Dọn sâu</strong> để
                phân công nhân viên và tự động tính công cuối tháng.
              </p>
              <button
                type="button"
                onClick={() => openCreateModal({ type: 'STAYOVER' })}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#cba858] px-5 py-2.5 text-sm font-semibold text-[#171310] hover:bg-[#b99646] transition-colors shadow-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Tạo ticket đầu tiên</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {activeTickets.map((ticket) => {
                const typeMeta = getTicketTypeMeta(ticket.type);
                const statusMeta = getTicketStatusMeta(ticket.status);
                const isBusy = isPending && updatingTicketId === ticket.id;
                const currentAssigneeInput =
                  inlineAssigneeDrafts[ticket.id] ?? ticket.assignee ?? '';

                return (
                  <div
                    key={ticket.id}
                    className={`rounded-2xl border bg-white p-5 shadow-sm flex flex-col justify-between gap-4 transition-shadow hover:shadow-md ${
                      ticket.status === 'IN_PROGRESS'
                        ? 'border-sky-300 ring-1 ring-sky-100'
                        : 'border-[#e7dfd1]'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Header Row */}
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-bold text-[#171310]">
                              {ticket.roomName}
                            </h3>
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${typeMeta.badgeClass}`}
                            >
                              {typeMeta.shortLabel}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                          <p className="text-xs text-[#171310]/60 mt-1">
                            {ticket.propertyName} • Tạo lúc{' '}
                            {formatVietnamDateTime(
                              new Date(ticket.createdAt),
                              'vi'
                            )}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleTicketDelete(ticket)}
                          className="rounded-lg p-1.5 text-[#171310]/40 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 transition-colors"
                          aria-label="Xóa ticket"
                          title="Xóa ticket"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Metadata Details */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        {ticket.scheduledAt && (
                          <div className="flex items-center gap-2 rounded-lg bg-[#FDFBF7] border border-[#efe9de] px-3 py-2 text-[#171310]">
                            <Calendar className="h-3.5 w-3.5 text-[#cba858] shrink-0" />
                            <span>
                              Hẹn:{' '}
                              <strong>
                                {formatVietnamDateTime(
                                  new Date(ticket.scheduledAt),
                                  'vi'
                                )}
                              </strong>
                            </span>
                          </div>
                        )}

                        {ticket.fee > 0 && (
                          <div className="flex items-center gap-2 rounded-lg bg-[#FDFBF7] border border-[#efe9de] px-3 py-2 text-[#171310]">
                            <Wallet className="h-3.5 w-3.5 text-[#cba858] shrink-0" />
                            <span>
                              Tiền công:{' '}
                              <strong className="text-[#7a5d17]">
                                {formatVnd(ticket.fee)}
                              </strong>
                            </span>
                          </div>
                        )}

                        {ticket.bookingGuestName && (
                          <div className="flex items-center gap-2 rounded-lg bg-[#FDFBF7] border border-[#efe9de] px-3 py-2 text-[#171310] sm:col-span-2">
                            <User className="h-3.5 w-3.5 text-[#cba858] shrink-0" />
                            <span>
                              Khách lưu trú:{' '}
                              <strong>{ticket.bookingGuestName}</strong>
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Inline Assignee Quick-Input */}
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`assignee-${ticket.id}`}
                          className="block text-[11px] font-semibold uppercase tracking-wide text-[#171310]/55"
                        >
                          Nhân viên dọn
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id={`assignee-${ticket.id}`}
                            type="text"
                            value={currentAssigneeInput}
                            onChange={(e) =>
                              setInlineAssigneeDrafts((prev) => ({
                                ...prev,
                                [ticket.id]: e.target.value,
                              }))
                            }
                            placeholder="Nhập tên nhân viên dọn..."
                            className="flex-1 rounded-lg border border-[#dfd5c3] bg-[#FDFBF7] px-3 py-1.5 text-sm text-[#171310] placeholder:text-[#171310]/35 focus:border-[#cba858] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                          />
                          {inlineAssigneeDrafts[ticket.id] !== undefined &&
                            inlineAssigneeDrafts[ticket.id].trim() !==
                              (ticket.assignee ?? '') && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleTicketStatusChange(
                                    ticket,
                                    ticket.status as CleaningTicketStatus,
                                    'Đã cập nhật nhân viên',
                                    inlineAssigneeDrafts[ticket.id]
                                  )
                                }
                                className="rounded-lg bg-[#171310] px-3 py-1.5 text-xs font-semibold text-[#FDFBF7] hover:bg-[#2a231e] disabled:opacity-50"
                              >
                                Lưu
                              </button>
                            )}
                        </div>
                        {knownAssignees.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {knownAssignees.slice(0, 6).map((name) => {
                              const isSelected =
                                currentAssigneeInput.trim().toLowerCase() ===
                                name.toLowerCase();
                              return (
                                <button
                                  key={name}
                                  type="button"
                                  onClick={() =>
                                    setInlineAssigneeDrafts((prev) => ({
                                      ...prev,
                                      [ticket.id]: name,
                                    }))
                                  }
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                                    isSelected
                                      ? 'bg-[#cba858] text-[#171310] font-semibold'
                                      : 'bg-[#F4F0EA] text-[#171310]/70 hover:bg-[#cba858]/25'
                                  }`}
                                >
                                  {name}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {ticket.note && (
                        <div className="rounded-lg bg-[#F4F0EA]/70 px-3 py-2 text-xs text-[#171310]/85 whitespace-pre-wrap">
                          <span className="font-semibold text-[#171310]">
                            Ghi chú:{' '}
                          </span>
                          {ticket.note}
                        </div>
                      )}

                      {ticket.type === 'CHECKOUT' &&
                        ticket.roomStatus === 'CLEANING' && (
                          <p className="text-[11px] text-emerald-700">
                            * Hoàn thành ticket trả phòng sẽ tự động chuyển phòng{' '}
                            {ticket.roomName} sang Sẵn sàng.
                          </p>
                        )}
                    </div>

                    {/* 1-Tap Action Buttons */}
                    <div className="pt-3.5 border-t border-[#efe9de] flex flex-wrap items-center justify-end gap-2">
                      {ticket.status === 'PENDING' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleTicketStatusChange(
                              ticket,
                              'IN_PROGRESS',
                              'Bắt đầu dọn'
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50 transition-colors"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Bắt đầu dọn</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleTicketStatusChange(
                            ticket,
                            'DONE',
                            'Đã hoàn thành'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-sm"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isBusy ? 'Đang lưu...' : 'Hoàn thành'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleTicketStatusChange(
                            ticket,
                            'CANCELLED',
                            'Đã hủy ticket'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-600 hover:bg-red-50 hover:border-red-200 hover:text-red-700 disabled:opacity-50 transition-colors"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Hủy</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: LỊCH SỬ & TÍNH CÔNG ==================== */}
      {mainTab === 'HISTORY' && (
        <div className="space-y-5">
          {/* Filters Bar */}
          <div className="rounded-xl border border-[#e7dfd1] bg-[#FDFBF7] p-4 shadow-sm flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
              {/* Month Filter */}
              <div>
                <label
                  htmlFor="history-month-filter"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#171310]/60 mb-1.5"
                >
                  Tháng (YYYY-MM)
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="history-month-filter"
                    value={historyMonth}
                    onChange={(e) => setHistoryMonth(e.target.value)}
                    className="w-full rounded-lg border border-[#dfd5c3] bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30"
                  >
                    <option value="ALL">Tất cả các tháng</option>
                    {availableMonths.map((ym) => (
                      <option key={ym} value={ym}>
                        {formatMonthLabel(ym)} ({ym})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Staff Filter */}
              <div>
                <label
                  htmlFor="history-assignee-filter"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#171310]/60 mb-1.5"
                >
                  Nhân viên
                </label>
                <select
                  id="history-assignee-filter"
                  value={historyAssignee}
                  onChange={(e) => setHistoryAssignee(e.target.value)}
                  className="w-full rounded-lg border border-[#dfd5c3] bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30"
                >
                  <option value="ALL">Tất cả nhân viên</option>
                  {historyAssigneeOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Type Filter */}
              <div>
                <label
                  htmlFor="history-type-filter"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#171310]/60 mb-1.5"
                >
                  Loại dọn
                </label>
                <select
                  id="history-type-filter"
                  value={historyType}
                  onChange={(e) => setHistoryType(e.target.value)}
                  className="w-full rounded-lg border border-[#dfd5c3] bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30"
                >
                  <option value="ALL">Tất cả loại dọn</option>
                  <option value="STAYOVER">Dọn lưu</option>
                  <option value="CHECKOUT">Dọn trả phòng</option>
                  <option value="DEEP">Dọn sâu</option>
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#171310]/75 select-none cursor-pointer pb-2">
              <input
                type="checkbox"
                checked={includeCancelled}
                onChange={(e) => setIncludeCancelled(e.target.checked)}
                className="rounded border-[#dfd5c3] text-[#cba858] focus:ring-[#cba858]"
              />
              <span>Hiện cả ticket đã hủy</span>
            </label>
          </div>

          {/* Total Monthly Payout Highlight Banner */}
          <div className="rounded-2xl bg-[#171310] text-[#FDFBF7] p-5 shadow-md border border-[#cba858]/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#cba858]">
                Tổng kết tiền công •{' '}
                {historyMonth === 'ALL'
                  ? 'Tất cả thời gian'
                  : formatMonthLabel(historyMonth)}
              </p>
              <p className="text-3xl font-bold tracking-tight mt-1 text-[#FDFBF7]">
                {formatVnd(historyTotals.totalFee)}
              </p>
              <p className="text-xs text-[#FDFBF7]/70 mt-1">
                Chỉ tính trên các ticket ở trạng thái Hoàn thành
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-center min-w-[92px]">
                <p className="text-[11px] uppercase tracking-wide text-[#FDFBF7]/60">
                  Tổng lượt
                </p>
                <p className="text-xl font-bold text-[#cba858] mt-0.5">
                  {historyTotals.totalCount}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-center min-w-[92px]">
                <p className="text-[11px] uppercase tracking-wide text-[#FDFBF7]/60">
                  Dọn lưu
                </p>
                <p className="text-xl font-bold text-[#FDFBF7] mt-0.5">
                  {historyTotals.stayoverCount}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-center min-w-[92px]">
                <p className="text-[11px] uppercase tracking-wide text-[#FDFBF7]/60">
                  Trả phòng
                </p>
                <p className="text-xl font-bold text-[#FDFBF7] mt-0.5">
                  {historyTotals.checkoutCount}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-center min-w-[92px]">
                <p className="text-[11px] uppercase tracking-wide text-[#FDFBF7]/60">
                  Dọn sâu
                </p>
                <p className="text-xl font-bold text-[#FDFBF7] mt-0.5">
                  {historyTotals.deepCount}
                </p>
              </div>
            </div>
          </div>

          {/* Per-Staff Payout Summary Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#171310]">
                Bảng tổng hợp theo nhân viên
              </h3>
              {historyAssignee !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setHistoryAssignee('ALL')}
                  className="text-xs font-semibold text-[#a37f29] hover:underline"
                >
                  Xem tất cả nhân viên
                </button>
              )}
            </div>

            {staffSummaries.length === 0 ? (
              <div className="rounded-xl border border-[#e7dfd1] bg-[#FDFBF7] p-8 text-center text-sm text-[#171310]/60">
                Chưa có lượt dọn hoàn thành nào trong khoảng lọc này.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {staffSummaries.map((staff) => {
                  const isSelected = historyAssignee === staff.key;
                  return (
                    <button
                      key={staff.key}
                      type="button"
                      onClick={() =>
                        setHistoryAssignee(isSelected ? 'ALL' : staff.key)
                      }
                      className={`text-left rounded-2xl border p-4 transition-all shadow-sm hover:shadow-md ${
                        isSelected
                          ? 'border-[#cba858] bg-[#FDFBF7] ring-2 ring-[#cba858]/35'
                          : 'border-[#e7dfd1] bg-white hover:border-[#cba858]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-9 w-9 rounded-full bg-[#171310] text-[#cba858] flex items-center justify-center font-bold text-sm shrink-0">
                            {staff.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-[#171310] truncate">
                              {staff.name}
                            </p>
                            <p className="text-xs text-[#171310]/60">
                              {staff.totalCount} lượt dọn hoàn thành
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-[11px] uppercase tracking-wide text-[#171310]/50">
                            Tổng tiền công
                          </p>
                          <p className="text-base font-bold text-[#8f6c1a]">
                            {formatVnd(staff.totalFee)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3.5 pt-3 border-t border-[#efe9de] flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center rounded-full bg-[#cba858]/15 px-2.5 py-0.5 font-semibold text-[#7a5d17]">
                          Dọn lưu: {staff.stayoverCount}
                        </span>
                        <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-800">
                          Trả phòng: {staff.checkoutCount}
                        </span>
                        <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-800">
                          Dọn sâu: {staff.deepCount}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* History Table */}
          <div className="rounded-2xl border border-[#e7dfd1] bg-white shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#efe9de] bg-[#FDFBF7] flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#171310]">
                Chi tiết lịch sử dọn phòng ({filteredHistoryRows.length})
              </h3>
            </div>

            {filteredHistoryRows.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#171310]/60">
                Không có bản ghi nào khớp với bộ lọc hiện tại.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[#efe9de] text-sm">
                  <thead className="bg-[#FDFBF7] text-left text-xs font-semibold uppercase tracking-wider text-[#171310]/60">
                    <tr>
                      <th className="px-4 py-3">Hoàn thành (VN)</th>
                      <th className="px-4 py-3">Phòng & Cơ sở</th>
                      <th className="px-4 py-3">Loại dọn</th>
                      <th className="px-4 py-3">Nhân viên</th>
                      <th className="px-4 py-3 text-right">Tiền công</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3">Ghi chú</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efe9de]">
                    {filteredHistoryRows.map((ticket) => {
                      const typeMeta = getTicketTypeMeta(ticket.type);
                      const statusMeta = getTicketStatusMeta(ticket.status);
                      const isBusy =
                        isPending && updatingTicketId === ticket.id;
                      const refDate =
                        ticket.completedAt ??
                        ticket.updatedAt ??
                        ticket.createdAt;

                      return (
                        <tr
                          key={ticket.id}
                          className="hover:bg-[#FDFBF7]/80 transition-colors"
                        >
                          <td className="px-4 py-3 whitespace-nowrap text-xs text-[#171310]">
                            <div className="font-medium">
                              {formatVietnamDateTime(new Date(refDate), 'vi')}
                            </div>
                            {ticket.scheduledAt && (
                              <div className="text-[11px] text-[#171310]/50">
                                Hẹn:{' '}
                                {formatVietnamDateTime(
                                  new Date(ticket.scheduledAt),
                                  'vi'
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-semibold text-[#171310]">
                              {ticket.roomName}
                            </div>
                            <div className="text-xs text-[#171310]/55">
                              {ticket.propertyName}
                            </div>
                            {ticket.bookingGuestName && (
                              <div className="text-[11px] text-[#7a5d17]">
                                Khách: {ticket.bookingGuestName}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${typeMeta.badgeClass}`}
                            >
                              {typeMeta.shortLabel}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-[#171310]">
                            {ticket.assignee?.trim() || (
                              <span className="text-[#171310]/40 italic">
                                Chưa phân công
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right font-semibold text-[#171310]">
                            {ticket.fee > 0 ? formatVnd(ticket.fee) : '0 ₫'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 max-w-[220px] text-xs text-[#171310]/70">
                            <span className="line-clamp-2">
                              {ticket.note || '—'}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleTicketStatusChange(
                                    ticket,
                                    'PENDING',
                                    'Đã mở lại ticket'
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[#dfd5c3] bg-[#FDFBF7] px-2.5 py-1 text-xs font-medium text-[#171310] hover:bg-[#cba858]/20 disabled:opacity-40 transition-colors"
                                title="Mở lại về Chờ dọn"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Mở lại</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleTicketDelete(ticket)}
                                className="rounded-lg p-1.5 text-[#171310]/45 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 transition-colors"
                                aria-label="Xóa ticket"
                                title="Xóa ticket"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== CREATE TICKET MODAL ==================== */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171310]/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-ticket-modal-title"
        >
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#cba858]/40 bg-[#FDFBF7] shadow-2xl">
            {/* Modal Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-[#171310] px-6 py-4 text-[#FDFBF7]">
              <div>
                <h3
                  id="create-ticket-modal-title"
                  className="text-lg font-heading uppercase tracking-wider text-[#FDFBF7]"
                >
                  Tạo Ticket Dọn Phòng
                </h3>
                <p className="text-xs text-[#cba858] mt-0.5">
                  Tự động gửi thông báo Telegram tới nhóm vận hành
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1.5 text-[#FDFBF7]/70 hover:bg-white/10 hover:text-white transition-colors"
                aria-label="Đóng hộp thoại"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateTicketSubmit}
              className="p-6 space-y-5"
            >
              {modalError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {modalError}
                </div>
              )}

              {/* Room Select */}
              <div>
                <label
                  htmlFor="ticket-room-select"
                  className="block text-xs font-bold uppercase tracking-wider text-[#171310]/70 mb-1.5"
                >
                  Phòng *
                </label>
                <select
                  id="ticket-room-select"
                  required
                  value={formRoomId}
                  onChange={(e) => handleRoomSelectionChange(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#dfd5c3] bg-white px-3.5 py-2.5 text-base md:text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30"
                >
                  {roomsByProperty.map((group) => (
                    <optgroup
                      key={group.propertyName}
                      label={group.propertyName}
                    >
                      {group.rooms.map((room) => (
                        <option key={room.id} value={room.id}>
                          {room.name} —{' '}
                          {STATUS_META[
                            (room.status in STATUS_META
                              ? room.status
                              : 'AVAILABLE') as RoomStatus
                          ].label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {/* Ticket Type Pills */}
              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-[#171310]/70 mb-2">
                  Loại dọn *
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(['STAYOVER', 'CHECKOUT', 'DEEP'] as const).map((tKey) => {
                    const meta = TICKET_TYPE_META[tKey];
                    const selected = formType === tKey;
                    return (
                      <button
                        key={tKey}
                        type="button"
                        onClick={() => handleTypeSelectionChange(tKey)}
                        className={`rounded-xl border p-3 text-left transition-all ${
                          selected
                            ? 'border-[#cba858] bg-[#171310] text-[#FDFBF7] shadow-sm'
                            : 'border-[#dfd5c3] bg-white text-[#171310] hover:border-[#cba858]/70'
                        }`}
                      >
                        <div className="text-xs font-bold">
                          {tKey === 'STAYOVER'
                            ? 'Dọn lưu — khách đang ở'
                            : meta.label}
                        </div>
                        <div
                          className={`text-[11px] mt-1 leading-snug ${
                            selected
                              ? 'text-[#FDFBF7]/75'
                              : 'text-[#171310]/55'
                          }`}
                        >
                          {meta.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Linked Booking */}
              {bookingsForSelectedRoom.length > 0 && (
                <div>
                  <label
                    htmlFor="ticket-booking-select"
                    className="block text-xs font-bold uppercase tracking-wider text-[#171310]/70 mb-1.5"
                  >
                    Liên kết khách đang lưu trú / sắp nhận phòng (tuỳ chọn)
                  </label>
                  <select
                    id="ticket-booking-select"
                    value={formBookingId}
                    onChange={(e) => setFormBookingId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#dfd5c3] bg-white px-3.5 py-2.5 text-base md:text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30"
                  >
                    <option value="">Không liên kết booking</option>
                    {bookingsForSelectedRoom.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.status === 'CHECKED_OUT'
                          ? 'Đã trả phòng: '
                          : b.isCurrentlyStaying
                            ? '● Đang ở: '
                            : 'Sắp tới: '}
                        {b.guestName} (
                        {formatVietnamDateTime(new Date(b.checkIn), 'vi')} →{' '}
                        {formatVietnamDateTime(new Date(b.checkOut), 'vi')})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Staff Assignee + Quick-Pick Chips */}
              <div>
                <label
                  htmlFor="ticket-assignee-input"
                  className="block text-xs font-bold uppercase tracking-wider text-[#171310]/70 mb-1.5"
                >
                  Nhân viên dọn
                </label>
                <input
                  id="ticket-assignee-input"
                  type="text"
                  value={formAssignee}
                  onChange={(e) => setFormAssignee(e.target.value)}
                  placeholder="VD: Cô Lan, Chị Hương..."
                  className="w-full min-h-[44px] rounded-xl border border-[#dfd5c3] bg-white px-3.5 py-2.5 text-base md:text-sm text-[#171310] placeholder:text-[#171310]/35 focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30"
                />
                {knownAssignees.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#171310]/50 mr-1">
                      Chọn nhanh:
                    </span>
                    {knownAssignees.slice(0, 8).map((name) => {
                      const active =
                        formAssignee.trim().toLowerCase() ===
                        name.toLowerCase();
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => setFormAssignee(name)}
                          className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#cba858] text-[#171310] font-semibold'
                              : 'bg-white border border-[#dfd5c3] text-[#171310]/80 hover:border-[#cba858]'
                          }`}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Fee & Scheduled Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="ticket-fee-input"
                    className="block text-xs font-bold uppercase tracking-wider text-[#171310]/70 mb-1.5"
                  >
                    Tiền công (₫) — tuỳ chọn
                  </label>
                  <input
                    id="ticket-fee-input"
                    type="number"
                    min="0"
                    step="1000"
                    value={formFee}
                    onChange={(e) => setFormFee(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[44px] rounded-xl border border-[#dfd5c3] bg-white px-3.5 py-2.5 text-base md:text-sm text-[#171310] placeholder:text-[#171310]/35 focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_FEE_OPTIONS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setFormFee(String(amt))}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                          formFee === String(amt)
                            ? 'bg-[#cba858] text-[#171310] font-semibold'
                            : 'bg-white border border-[#dfd5c3] text-[#171310]/70 hover:border-[#cba858]'
                        }`}
                      >
                        {amt / 1000}k
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="ticket-scheduled-input"
                    className="block text-xs font-bold uppercase tracking-wider text-[#171310]/70 mb-1.5"
                  >
                    Giờ hẹn (VN) — tuỳ chọn
                  </label>
                  <input
                    id="ticket-scheduled-input"
                    type="datetime-local"
                    value={formScheduledAt}
                    onChange={(e) => setFormScheduledAt(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#dfd5c3] bg-white px-3.5 py-2.5 text-base md:text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setFormScheduledAt(getVietnamNowDateTimeLocal())
                      }
                      className="rounded-full bg-white border border-[#dfd5c3] px-2.5 py-0.5 text-[11px] font-medium text-[#171310]/70 hover:border-[#cba858]"
                    >
                      Bây giờ
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFormScheduledAt(`${selectedDate}T11:00`)
                      }
                      className="rounded-full bg-white border border-[#dfd5c3] px-2.5 py-0.5 text-[11px] font-medium text-[#171310]/70 hover:border-[#cba858]"
                    >
                      {selectedDate === todayVnStr
                        ? 'Hôm nay 11:00'
                        : `${formatShortVnDate(selectedDate)} 11:00`}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFormScheduledAt(`${selectedDate}T14:00`)
                      }
                      className="rounded-full bg-white border border-[#dfd5c3] px-2.5 py-0.5 text-[11px] font-medium text-[#171310]/70 hover:border-[#cba858]"
                    >
                      {selectedDate === todayVnStr
                        ? 'Hôm nay 14:00'
                        : `${formatShortVnDate(selectedDate)} 14:00`}
                    </button>
                  </div>
                </div>
              </div>

              {/* Note */}
              <div>
                <label
                  htmlFor="ticket-note-input"
                  className="block text-xs font-bold uppercase tracking-wider text-[#171310]/70 mb-1.5"
                >
                  Ghi chú
                </label>
                <textarea
                  id="ticket-note-input"
                  rows={3}
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                  placeholder="VD: Thay ga gối, thêm 2 chai nước suối, dọn khi khách ra ngoài lúc 11h..."
                  className="w-full rounded-xl border border-[#dfd5c3] bg-white px-3.5 py-2.5 text-base md:text-sm text-[#171310] placeholder:text-[#171310]/35 focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/30"
                />
              </div>

              {/* Submit Buttons */}
              <div className="pt-2 border-t border-[#efe9de] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-[#dfd5c3] bg-white px-4 py-2.5 text-sm font-semibold text-[#171310]/80 hover:bg-[#171310]/5 transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#cba858] px-5 py-2.5 text-sm font-semibold text-[#171310] hover:bg-[#b99646] disabled:opacity-50 transition-colors shadow-sm"
                >
                  <Plus className="h-4 w-4" />
                  <span>{isPending ? 'Đang tạo...' : 'Tạo ticket dọn'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
