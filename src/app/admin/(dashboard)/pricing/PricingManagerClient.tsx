'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BedDouble,
  Building2,
  Calculator,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  Lightbulb,
  Loader2,
  Moon,
  Pencil,
  Plus,
  Receipt,
  Sparkles,
  Tag,
  Trash2,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  createCombo,
  createSpecialDateRule,
  deleteCombo,
  deleteSpecialDateRule,
  toggleComboActive,
  updateCombo,
} from '@/app/admin/deep.actions';
import {
  addDaysToDateStr,
  formatVietnamDate,
  getVietnamDateParts,
  parseVietnamDateTime,
} from '@/lib/booking';
import {
  calculateOptimalComboQuote,
  type ComboDefinition,
  type QuoteResult,
  type RoomComboOverride,
  type SpecialDateRuleInput,
} from '@/lib/combo-engine';

export interface PricingComboItem {
  id: string;
  code: string;
  name: string;
  nameEn: string | null;
  kind: string;
  durationMinutes: number | null;
  startTime: string | null;
  endTime: string | null;
  crossDay: boolean;
  weekdayMultiplier: number | null;
  weekendMultiplier: number | null;
  defaultWeekdayPrice: number | null;
  defaultWeekendPrice: number | null;
  propertyId: string | null;
  roomType: string | null;
  roomId: string | null;
  dayMask: number[];
  allowCombine: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface SpecialDateRuleItem {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  multiplier: number;
  fixedOverridePrice: number | null;
  propertyId: string | null;
  roomType: string | null;
  roomId: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface PricingPropertyOption {
  id: string;
  name: string;
  slug: string;
}

export interface PricingRoomOverrideItem {
  id: string;
  roomId: string;
  comboId: string;
  weekdayPrice: number;
  weekendPrice: number;
}

export interface PricingRoomItem {
  id: string;
  propertyId: string;
  name: string;
  nameEn: string | null;
  roomType: string;
  status: string;
  price: number;
  price2h: number | null;
  price4h: number | null;
  priceDaytime: number | null;
  priceOvernight: number | null;
  weekendMultiplier: number;
  hourlyRate: number | null;
  weekendHourlyRate: number | null;
  property: {
    id: string;
    name: string;
  };
  comboOverrides: PricingRoomOverrideItem[];
}

export interface PricingSettingsSummary {
  slotStepMinutes: number;
  weekendDays: number[];
  hourlyOvertimeRate: number;
  cleaningBufferMinutes: number;
}

export interface PricingManagerClientProps {
  combos: PricingComboItem[];
  specialRules: SpecialDateRuleItem[];
  properties: PricingPropertyOption[];
  rooms: PricingRoomItem[];
  todayStr: string;
  settings: PricingSettingsSummary;
}

type ActiveTab = 'combos' | 'holidays' | 'simulator';

type ComboFormState = {
  code: string;
  name: string;
  nameEn: string;
  kind: 'FIXED_DURATION' | 'FIXED_WINDOW';
  durationMinutes: string;
  startTime: string;
  endTime: string;
  crossDay: boolean;
  defaultWeekdayPrice: string;
  defaultWeekendPrice: string;
  propertyId: string;
  roomType: string;
  roomId: string;
  dayMask: number[];
  allowCombine: boolean;
  isActive: boolean;
  sortOrder: string;
};

type HolidayFormState = {
  name: string;
  startDate: string;
  endDate: string;
  multiplier: string;
  fixedOverridePrice: string;
  propertyId: string;
  roomType: string;
  roomId: string;
};

const DAY_LABELS: { value: number; short: string; full: string }[] = [
  { value: 1, short: 'T2', full: 'Thứ 2' },
  { value: 2, short: 'T3', full: 'Thứ 3' },
  { value: 3, short: 'T4', full: 'Thứ 4' },
  { value: 4, short: 'T5', full: 'Thứ 5' },
  { value: 5, short: 'T6', full: 'Thứ 6' },
  { value: 6, short: 'T7', full: 'Thứ 7' },
  { value: 0, short: 'CN', full: 'Chủ nhật' },
];

const DEFAULT_ROOM_TYPES = ['STANDARD', 'STUDIO', 'DELUXE', 'SUITE', 'VIP'];

const ROOM_TYPE_LABELS: Record<string, string> = {
  STANDARD: 'Tiêu chuẩn (Standard)',
  STUDIO: 'Studio',
  DELUXE: 'Deluxe',
  SUITE: 'Suite',
  VIP: 'VIP',
};

const MULTIPLIER_PRESETS = [
  { label: '+15%', value: '1.15' },
  { label: '+20%', value: '1.2' },
  { label: '+25%', value: '1.25' },
  { label: '+30%', value: '1.3' },
  { label: '+50%', value: '1.5' },
];

const MAX_SIMULATION_MS = 30 * 24 * 60 * 60 * 1000;

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))}₫`;
}

function formatDurationMinutes(minutes: number): string {
  if (minutes <= 0) return '0 phút';
  const days = Math.floor(minutes / 1440);
  const remAfterDays = minutes % 1440;
  const hours = Math.floor(remAfterDays / 60);
  const mins = remAfterDays % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} ngày`);
  if (hours > 0) parts.push(`${hours} giờ`);
  if (mins > 0) parts.push(`${mins} phút`);
  return parts.join(' ');
}

function formatDayMaskSummary(days: number[]): string {
  if (!days || days.length === 0) return 'Tất cả các ngày';
  return DAY_LABELS.filter((d) => days.includes(d.value))
    .map((d) => d.short)
    .join(', ');
}

function formatMultiplierBadge(multiplier: number): {
  text: string;
  tone: 'surcharge' | 'discount' | 'neutral';
} {
  const diffPct = Math.round((multiplier - 1) * 100);
  if (diffPct > 0) {
    return { text: `×${multiplier} (+${diffPct}%)`, tone: 'surcharge' };
  }
  if (diffPct < 0) {
    return { text: `×${multiplier} (${diffPct}%)`, tone: 'discount' };
  }
  return { text: `×${multiplier} (0%)`, tone: 'neutral' };
}

function getNextDateForDow(baseDateStr: string, targetDow: number): string {
  for (let offset = 0; offset < 7; offset += 1) {
    const candidate = addDaysToDateStr(baseDateStr, offset);
    const dt = parseVietnamDateTime(candidate, '12:00');
    if (getVietnamDateParts(dt).dayOfWeek === targetDow) {
      return candidate;
    }
  }
  return baseDateStr;
}

function buildEmptyComboForm(nextSortOrder: number): ComboFormState {
  return {
    code: '',
    name: '',
    nameEn: '',
    kind: 'FIXED_DURATION',
    durationMinutes: '180',
    startTime: '11:00',
    endTime: '20:00',
    crossDay: false,
    defaultWeekdayPrice: '',
    defaultWeekendPrice: '',
    propertyId: '',
    roomType: '',
    roomId: '',
    dayMask: [],
    allowCombine: true,
    isActive: true,
    sortOrder: String(nextSortOrder),
  };
}

function comboToFormState(combo: PricingComboItem): ComboFormState {
  return {
    code: combo.code,
    name: combo.name,
    nameEn: combo.nameEn ?? '',
    kind: combo.kind === 'FIXED_WINDOW' ? 'FIXED_WINDOW' : 'FIXED_DURATION',
    durationMinutes:
      combo.durationMinutes != null ? String(combo.durationMinutes) : '180',
    startTime: combo.startTime ?? '11:00',
    endTime: combo.endTime ?? '20:00',
    crossDay: Boolean(combo.crossDay),
    defaultWeekdayPrice:
      combo.defaultWeekdayPrice != null
        ? String(combo.defaultWeekdayPrice)
        : '',
    defaultWeekendPrice:
      combo.defaultWeekendPrice != null
        ? String(combo.defaultWeekendPrice)
        : '',
    propertyId: combo.propertyId ?? '',
    roomType: combo.roomType ?? '',
    roomId: combo.roomId ?? '',
    dayMask: Array.isArray(combo.dayMask) ? [...combo.dayMask] : [],
    allowCombine: combo.allowCombine,
    isActive: combo.isActive,
    sortOrder: String(combo.sortOrder ?? 0),
  };
}

function formatRoomTypeLabel(roomType: string): string {
  return ROOM_TYPE_LABELS[roomType] ?? roomType;
}

export default function PricingManagerClient({
  combos,
  specialRules,
  properties,
  rooms,
  todayStr,
  settings,
}: PricingManagerClientProps) {
  const router = useRouter();
  const tomorrowStr = useMemo(() => addDaysToDateStr(todayStr, 1), [todayStr]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('combos');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Tab 1: Combos state
  const [comboStatusFilter, setComboStatusFilter] = useState<
    'all' | 'active' | 'inactive'
  >('all');
  const [comboKindFilter, setComboKindFilter] = useState<
    'all' | 'FIXED_DURATION' | 'FIXED_WINDOW'
  >('all');
  const [togglingComboId, setTogglingComboId] = useState<string | null>(null);
  const [comboModalMode, setComboModalMode] = useState<
    'create' | 'edit' | null
  >(null);
  const [editingCombo, setEditingCombo] = useState<PricingComboItem | null>(
    null
  );
  const [comboForm, setComboForm] = useState<ComboFormState>(() =>
    buildEmptyComboForm(combos.length + 1)
  );
  const [comboFormError, setComboFormError] = useState<string | null>(null);
  const [comboSubmitting, setComboSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'combo'; id: string; label: string }
    | { kind: 'holiday'; id: string; label: string }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  // Tab 2: Holiday rules state
  const [holidayForm, setHolidayForm] = useState<HolidayFormState>(() => ({
    name: '',
    startDate: todayStr,
    endDate: tomorrowStr,
    multiplier: '1.25',
    fixedOverridePrice: '',
    propertyId: '',
    roomType: '',
    roomId: '',
  }));
  const [holidaySubmitting, setHolidaySubmitting] = useState(false);
  const [holidayFormError, setHolidayFormError] = useState<string | null>(null);

  // Tab 3: Simulator state
  const [simRoomId, setSimRoomId] = useState<string>(rooms[0]?.id ?? '');
  const [simStartDate, setSimStartDate] = useState<string>(todayStr);
  const [simStartTime, setSimStartTime] = useState<string>('14:00');
  const [simEndDate, setSimEndDate] = useState<string>(tomorrowStr);
  const [simEndTime, setSimEndTime] = useState<string>('11:00');
  const [simIncludeHolidays, setSimIncludeHolidays] = useState<boolean>(true);

  const propertyMap = useMemo(
    () => new Map(properties.map((p) => [p.id, p])),
    [properties]
  );

  const roomMap = useMemo(
    () => new Map(rooms.map((r) => [r.id, r])),
    [rooms]
  );

  const roomTypeOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_ROOM_TYPES);
    for (const r of rooms) {
      if (r.roomType) set.add(r.roomType);
    }
    return Array.from(set);
  }, [rooms]);

  const roomsByProperty = useMemo(() => {
    const grouped = new Map<
      string,
      { propertyName: string; rooms: PricingRoomItem[] }
    >();
    for (const room of rooms) {
      const existing = grouped.get(room.propertyId);
      if (existing) {
        existing.rooms.push(room);
      } else {
        grouped.set(room.propertyId, {
          propertyName: room.property.name,
          rooms: [room],
        });
      }
    }
    return Array.from(grouped.entries()).map(([propertyId, value]) => ({
      propertyId,
      propertyName: value.propertyName,
      rooms: value.rooms,
    }));
  }, [rooms]);

  const filteredCombos = useMemo(() => {
    return combos.filter((c) => {
      if (comboStatusFilter === 'active' && !c.isActive) return false;
      if (comboStatusFilter === 'inactive' && c.isActive) return false;
      if (comboKindFilter !== 'all' && c.kind !== comboKindFilter) return false;
      return true;
    });
  }, [combos, comboStatusFilter, comboKindFilter]);

  const activeCombosCount = useMemo(
    () => combos.filter((c) => c.isActive).length,
    [combos]
  );

  const activeHolidaysCount = useMemo(
    () => specialRules.filter((r) => r.isActive).length,
    [specialRules]
  );

  const comboModalRooms = useMemo(() => {
    if (!comboForm.propertyId) return rooms;
    return rooms.filter((r) => r.propertyId === comboForm.propertyId);
  }, [rooms, comboForm.propertyId]);

  const holidayFormRooms = useMemo(() => {
    if (!holidayForm.propertyId) return rooms;
    return rooms.filter((r) => r.propertyId === holidayForm.propertyId);
  }, [rooms, holidayForm.propertyId]);

  // Live Simulator Calculation
  const selectedSimRoom = useMemo(
    () => rooms.find((r) => r.id === simRoomId) ?? rooms[0] ?? null,
    [rooms, simRoomId]
  );

  const simulation = useMemo<{
    quote: QuoteResult | null;
    error: string | null;
  }>(() => {
    if (!selectedSimRoom) {
      return {
        quote: null,
        error: 'Chưa có phòng nào để chạy giả lập giá.',
      };
    }

    if (!simStartDate || !simEndDate || !simStartTime || !simEndTime) {
      return {
        quote: null,
        error: 'Vui lòng chọn đầy đủ ngày và giờ nhận / trả phòng.',
      };
    }

    try {
      const startAt = parseVietnamDateTime(simStartDate, simStartTime);
      const endAt = parseVietnamDateTime(simEndDate, simEndTime);
      const diffMs = endAt.getTime() - startAt.getTime();

      if (diffMs <= 0) {
        return {
          quote: null,
          error: 'Thời điểm trả phòng phải sau thời điểm nhận phòng.',
        };
      }

      if (diffMs > MAX_SIMULATION_MS) {
        return {
          quote: null,
          error: 'Bộ giả lập hỗ trợ tối đa 30 ngày cho mỗi lượt tính giá.',
        };
      }

      const comboDefs: ComboDefinition[] = combos.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        nameEn: c.nameEn,
        kind: c.kind,
        durationMinutes: c.durationMinutes,
        startTime: c.startTime,
        endTime: c.endTime,
        crossDay: c.crossDay,
        weekdayMultiplier: c.weekdayMultiplier,
        weekendMultiplier: c.weekendMultiplier,
        defaultWeekdayPrice: c.defaultWeekdayPrice,
        defaultWeekendPrice: c.defaultWeekendPrice,
        propertyId: c.propertyId,
        roomType: c.roomType,
        roomId: c.roomId,
        dayMask: c.dayMask,
        allowCombine: c.allowCombine,
        isActive: c.isActive,
        sortOrder: c.sortOrder,
      }));

      const overrides: RoomComboOverride[] = selectedSimRoom.comboOverrides.map(
        (o) => ({
          roomId: o.roomId,
          comboId: o.comboId,
          weekdayPrice: o.weekdayPrice,
          weekendPrice: o.weekendPrice,
        })
      );

      const rulesInput: SpecialDateRuleInput[] = simIncludeHolidays
        ? specialRules.map((r) => ({
            id: r.id,
            name: r.name,
            startDate: r.startDate,
            endDate: r.endDate,
            multiplier: r.multiplier,
            fixedOverridePrice: r.fixedOverridePrice,
            propertyId: r.propertyId,
            roomType: r.roomType,
            roomId: r.roomId,
            isActive: r.isActive,
          }))
        : [];

      const quote = calculateOptimalComboQuote({
        room: {
          id: selectedSimRoom.id,
          propertyId: selectedSimRoom.propertyId,
          roomType: selectedSimRoom.roomType,
          price: selectedSimRoom.price,
          price2h: selectedSimRoom.price2h,
          price4h: selectedSimRoom.price4h,
          priceDaytime: selectedSimRoom.priceDaytime,
          priceOvernight: selectedSimRoom.priceOvernight,
          weekendMultiplier: selectedSimRoom.weekendMultiplier,
          hourlyRate: selectedSimRoom.hourlyRate,
          weekendHourlyRate: selectedSimRoom.weekendHourlyRate,
        },
        startAt,
        endAt,
        combos: comboDefs,
        overrides,
        specialDateRules: rulesInput,
        settings: {
          slotStepMinutes: settings.slotStepMinutes,
          weekendDays: settings.weekendDays,
          hourlyOvertimeRate: settings.hourlyOvertimeRate,
        },
      });

      return {
        quote,
        error: null,
      };
    } catch {
      return {
        quote: null,
        error: 'Ngày hoặc giờ nhập vào không hợp lệ.',
      };
    }
  }, [
    selectedSimRoom,
    simStartDate,
    simStartTime,
    simEndDate,
    simEndTime,
    simIncludeHolidays,
    combos,
    specialRules,
    settings,
  ]);

  function openCreateComboModal() {
    const maxSort = combos.reduce(
      (max, c) => (c.sortOrder > max ? c.sortOrder : max),
      0
    );
    setEditingCombo(null);
    setComboForm(buildEmptyComboForm(maxSort + 1));
    setComboFormError(null);
    setComboModalMode('create');
  }

  function openEditComboModal(combo: PricingComboItem) {
    setEditingCombo(combo);
    setComboForm(comboToFormState(combo));
    setComboFormError(null);
    setComboModalMode('edit');
  }

  function closeComboModal() {
    if (comboSubmitting) return;
    setComboModalMode(null);
    setEditingCombo(null);
    setComboFormError(null);
  }

  function toggleDayMaskValue(day: number) {
    setComboForm((prev) => {
      const exists = prev.dayMask.includes(day);
      return {
        ...prev,
        dayMask: exists
          ? prev.dayMask.filter((d) => d !== day)
          : [...prev.dayMask, day],
      };
    });
  }

  async function handleComboSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setComboFormError(null);

    const code = comboForm.code.trim().toUpperCase().replace(/\s+/g, '_');
    const name = comboForm.name.trim();

    if (!code || !name) {
      setComboFormError('Vui lòng nhập đầy đủ Mã combo và Tên hiển thị.');
      return;
    }

    if (comboForm.kind === 'FIXED_DURATION') {
      const mins = Number(comboForm.durationMinutes);
      if (!Number.isFinite(mins) || mins <= 0) {
        setComboFormError('Thời lượng combo phải là số phút lớn hơn 0.');
        return;
      }
    } else {
      if (
        !/^([01]\d|2[0-3]):([0-5]\d)$/.test(comboForm.startTime) ||
        !/^([01]\d|2[0-3]):([0-5]\d)$/.test(comboForm.endTime)
      ) {
        setComboFormError(
          'Vui lòng chọn khung giờ bắt đầu và kết thúc hợp lệ (HH:mm).'
        );
        return;
      }
    }

    const fd = new FormData();
    fd.set('code', code);
    fd.set('name', name);
    fd.set('nameEn', comboForm.nameEn.trim());
    fd.set('kind', comboForm.kind);

    if (comboForm.kind === 'FIXED_DURATION') {
      fd.set('durationMinutes', comboForm.durationMinutes.trim());
      fd.set('startTime', '');
      fd.set('endTime', '');
    } else {
      fd.set('durationMinutes', '');
      fd.set('startTime', comboForm.startTime.trim());
      fd.set('endTime', comboForm.endTime.trim());
      if (comboForm.crossDay) {
        fd.set('crossDay', 'true');
      }
    }

    fd.set('defaultWeekdayPrice', comboForm.defaultWeekdayPrice.trim());
    fd.set('defaultWeekendPrice', comboForm.defaultWeekendPrice.trim());
    fd.set('propertyId', comboForm.propertyId);
    fd.set('roomType', comboForm.roomType);
    fd.set('roomId', comboForm.roomId);
    fd.set('allowCombine', comboForm.allowCombine ? 'true' : 'false');
    fd.set('isActive', comboForm.isActive ? 'true' : 'false');
    fd.set('sortOrder', comboForm.sortOrder.trim() || '0');
    fd.set(
      'dayMask',
      comboForm.dayMask.length > 0 ? comboForm.dayMask.join(',') : ''
    );

    setComboSubmitting(true);
    try {
      const res =
        comboModalMode === 'edit' && editingCombo
          ? await updateCombo(editingCombo.id, fd)
          : await createCombo(fd);

      if (!res.success) {
        setComboFormError(
          res.error || 'Không thể lưu combo. Vui lòng kiểm tra lại.'
        );
        return;
      }

      setComboModalMode(null);
      setEditingCombo(null);
      setFeedback({
        type: 'success',
        message:
          comboModalMode === 'edit'
            ? `Đã cập nhật combo "${name}" thành công.`
            : `Đã thêm combo "${name}" thành công.`,
      });
      router.refresh();
    } catch (err: unknown) {
      setComboFormError(
        err instanceof Error ? err.message : 'Đã xảy ra lỗi khi lưu combo.'
      );
    } finally {
      setComboSubmitting(false);
    }
  }

  async function handleToggleCombo(combo: PricingComboItem) {
    setTogglingComboId(combo.id);
    setFeedback(null);
    try {
      const res = await toggleComboActive(combo.id, !combo.isActive);
      if (!res.success) {
        setFeedback({
          type: 'error',
          message: res.error || 'Không thể đổi trạng thái combo.',
        });
        return;
      }
      setFeedback({
        type: 'success',
        message: !combo.isActive
          ? `Đã bật combo "${combo.name}".`
          : `Đã tạm tắt combo "${combo.name}".`,
      });
      router.refresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Lỗi hệ thống khi cập nhật trạng thái.',
      });
    } finally {
      setTogglingComboId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res =
        deleteTarget.kind === 'combo'
          ? await deleteCombo(deleteTarget.id)
          : await deleteSpecialDateRule(deleteTarget.id);

      if (!res.success) {
        setFeedback({
          type: 'error',
          message: res.error || 'Không thể xóa mục đã chọn.',
        });
      } else {
        setFeedback({
          type: 'success',
          message:
            deleteTarget.kind === 'combo'
              ? `Đã xóa combo "${deleteTarget.label}".`
              : `Đã xóa quy tắc ngày lễ "${deleteTarget.label}".`,
        });
        router.refresh();
      }
      setDeleteTarget(null);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Đã xảy ra lỗi khi xóa.',
      });
    } finally {
      setDeleting(false);
    }
  }

  async function handleHolidaySubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setHolidayFormError(null);

    const name = holidayForm.name.trim();
    if (!name) {
      setHolidayFormError('Vui lòng nhập tên dịp lễ hoặc sự kiện.');
      return;
    }
    if (!holidayForm.startDate || !holidayForm.endDate) {
      setHolidayFormError('Vui lòng chọn ngày bắt đầu và kết thúc.');
      return;
    }
    if (holidayForm.endDate < holidayForm.startDate) {
      setHolidayFormError('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.');
      return;
    }
    const mult = Number(holidayForm.multiplier);
    if (!Number.isFinite(mult) || mult <= 0) {
      setHolidayFormError('Hệ số nhân phải là số dương (VD: 1.25 = +25%).');
      return;
    }

    const fd = new FormData();
    fd.set('name', name);
    fd.set('startDate', holidayForm.startDate);
    fd.set('endDate', holidayForm.endDate);
    fd.set('multiplier', holidayForm.multiplier.trim());
    fd.set('fixedOverridePrice', holidayForm.fixedOverridePrice.trim());
    fd.set('propertyId', holidayForm.propertyId);
    fd.set('roomType', holidayForm.roomType);
    fd.set('roomId', holidayForm.roomId);

    setHolidaySubmitting(true);
    try {
      const res = await createSpecialDateRule(fd);
      if (!res.success) {
        setHolidayFormError(
          res.error || 'Không thể thêm quy tắc ngày lễ. Vui lòng thử lại.'
        );
        return;
      }

      setHolidayForm({
        name: '',
        startDate: todayStr,
        endDate: tomorrowStr,
        multiplier: '1.25',
        fixedOverridePrice: '',
        propertyId: '',
        roomType: '',
        roomId: '',
      });
      setFeedback({
        type: 'success',
        message: `Đã thêm quy tắc ngày lễ "${name}".`,
      });
      router.refresh();
    } catch (err: unknown) {
      setHolidayFormError(
        err instanceof Error
          ? err.message
          : 'Đã xảy ra lỗi khi thêm quy tắc ngày lễ.'
      );
    } finally {
      setHolidaySubmitting(false);
    }
  }

  function applySimulatorPreset(
    preset: '3h_wd' | 'daytime_wd' | 'overnight_we' | 'daily_wd' | 'smart_tip'
  ) {
    const nextTue = getNextDateForDow(todayStr, 2);
    const nextFri = getNextDateForDow(todayStr, 5);
    const nextSat = addDaysToDateStr(nextFri, 1);

    if (preset === '3h_wd') {
      setSimStartDate(nextTue);
      setSimStartTime('10:00');
      setSimEndDate(nextTue);
      setSimEndTime('13:00');
    } else if (preset === 'daytime_wd') {
      setSimStartDate(nextTue);
      setSimStartTime('11:00');
      setSimEndDate(nextTue);
      setSimEndTime('20:00');
    } else if (preset === 'overnight_we') {
      setSimStartDate(nextFri);
      setSimStartTime('22:00');
      setSimEndDate(nextSat);
      setSimEndTime('10:00');
    } else if (preset === 'daily_wd') {
      setSimStartDate(nextTue);
      setSimStartTime('14:00');
      setSimEndDate(addDaysToDateStr(nextTue, 1));
      setSimEndTime('11:00');
    } else if (preset === 'smart_tip') {
      setSimStartDate(nextTue);
      setSimStartTime('10:00');
      setSimEndDate(nextTue);
      setSimEndTime('20:00');
    }
  }

  function renderScopeBadges(scope: {
    propertyId: string | null;
    roomType: string | null;
    roomId: string | null;
  }) {
    const badges: string[] = [];
    if (scope.propertyId) {
      const prop = propertyMap.get(scope.propertyId);
      badges.push(prop ? prop.name : 'Cơ sở riêng');
    }
    if (scope.roomType) {
      badges.push(formatRoomTypeLabel(scope.roomType));
    }
    if (scope.roomId) {
      const room = roomMap.get(scope.roomId);
      badges.push(room ? room.name : 'Phòng riêng');
    }

    if (badges.length === 0) {
      return (
        <span className="inline-flex items-center rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
          Toàn hệ thống
        </span>
      );
    }

    return (
      <div className="flex flex-wrap gap-1">
        {badges.map((label, idx) => (
          <span
            key={`${label}-${idx}`}
            className="inline-flex items-center rounded-full bg-[#cba858]/15 px-2.5 py-0.5 text-xs font-medium text-[#7c6122] ring-1 ring-[#cba858]/30"
          >
            {label}
          </span>
        ))}
      </div>
    );
  }

  const weekendSummary = formatDayMaskSummary(settings.weekendDays);

  const holidayMultiplierPreview = useMemo(() => {
    const parsed = Number(holidayForm.multiplier);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return formatMultiplierBadge(parsed);
  }, [holidayForm.multiplier]);

  return (
    <div className="space-y-6">
      {/* Boutique Espresso + Champagne Gold Header */}
      <section className="relative overflow-hidden rounded-2xl bg-[#171310] text-[#FDFBF7] border border-[#cba858]/25 shadow-lg">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#cba858]/15 blur-3xl"
        />
        <div className="relative px-6 py-6 sm:px-8 sm:py-7 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#cba858]/35 bg-[#cba858]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#e3c882]">
              <Sparkles className="h-3.5 w-3.5 text-[#cba858]" />
              <span>23 Residence · Dynamic Pricing CMS</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-heading font-semibold tracking-tight text-[#FDFBF7]">
              Bảng giá Combo, Ngày lễ &amp; Giả lập báo giá
            </h1>
            <p className="text-xs sm:text-sm text-[#FDFBF7]/70 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Cuối tuần:{' '}
                <strong className="text-[#e3c882] font-semibold">
                  {weekendSummary}
                </strong>
              </span>
              <span className="text-[#cba858]/40">•</span>
              <span>
                Bước slot:{' '}
                <strong className="text-[#FDFBF7] font-semibold">
                  {settings.slotStepMinutes} phút
                </strong>
              </span>
              <span className="text-[#cba858]/40">•</span>
              <span>
                Giờ phụ trội:{' '}
                <strong className="text-[#FDFBF7] font-semibold">
                  {Math.round(settings.hourlyOvertimeRate * 100)}% giá đêm
                </strong>
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2">
                <div className="text-lg font-semibold text-[#e3c882] tabular-nums">
                  {activeCombosCount}
                  <span className="text-xs text-[#FDFBF7]/50 font-normal">
                    /{combos.length}
                  </span>
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#FDFBF7]/60">
                  Combo bật
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2">
                <div className="text-lg font-semibold text-[#FDFBF7] tabular-nums">
                  {activeHolidaysCount}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#FDFBF7]/60">
                  Ngày lễ
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2">
                <div className="text-lg font-semibold text-[#FDFBF7] tabular-nums">
                  {rooms.length}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#FDFBF7]/60">
                  Phòng
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={openCreateComboModal}
              className="inline-flex items-center gap-2 rounded-xl bg-[#cba858] px-4 py-2.5 text-sm font-semibold text-[#171310] shadow-sm hover:bg-[#d8b86a] transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm combo</span>
            </button>
          </div>
        </div>
      </section>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Đóng thông báo"
            className="rounded-md p-1 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 3 Tabs Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/90 pb-3">
        <div
          role="tablist"
          aria-label="Quản lý bảng giá"
          className="inline-flex flex-wrap rounded-xl bg-stone-200/70 p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'combos'}
            onClick={() => setActiveTab('combos')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all cursor-pointer ${
              activeTab === 'combos'
                ? 'bg-[#171310] text-[#FDFBF7] shadow-xs'
                : 'text-stone-600 hover:text-[#171310]'
            }`}
          >
            <Layers
              className={`h-4 w-4 ${
                activeTab === 'combos' ? 'text-[#cba858]' : 'text-stone-500'
              }`}
            />
            <span>Combo &amp; Gói giờ</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                activeTab === 'combos'
                  ? 'bg-[#cba858]/20 text-[#e3c882]'
                  : 'bg-white text-stone-600'
              }`}
            >
              {combos.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'holidays'}
            onClick={() => setActiveTab('holidays')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all cursor-pointer ${
              activeTab === 'holidays'
                ? 'bg-[#171310] text-[#FDFBF7] shadow-xs'
                : 'text-stone-600 hover:text-[#171310]'
            }`}
          >
            <CalendarDays
              className={`h-4 w-4 ${
                activeTab === 'holidays' ? 'text-[#cba858]' : 'text-stone-500'
              }`}
            />
            <span>Ngày lễ / Phụ thu đặc biệt</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                activeTab === 'holidays'
                  ? 'bg-[#cba858]/20 text-[#e3c882]'
                  : 'bg-white text-stone-600'
              }`}
            >
              {specialRules.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'simulator'}
            onClick={() => setActiveTab('simulator')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all cursor-pointer ${
              activeTab === 'simulator'
                ? 'bg-[#171310] text-[#FDFBF7] shadow-xs'
                : 'text-stone-600 hover:text-[#171310]'
            }`}
          >
            <Calculator
              className={`h-4 w-4 ${
                activeTab === 'simulator' ? 'text-[#cba858]' : 'text-stone-500'
              }`}
            />
            <span>Thử tính giá (Simulator)</span>
          </button>
        </div>
      </div>

      {/* TAB 1: COMBO & GÓI GIỜ */}
      {activeTab === 'combos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5 text-xs">
                {(
                  [
                    { key: 'all', label: 'Tất cả' },
                    { key: 'active', label: 'Đang bật' },
                    { key: 'inactive', label: 'Đang tắt' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setComboStatusFilter(item.key)}
                    className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                      comboStatusFilter === item.key
                        ? 'bg-[#171310] text-[#FDFBF7]'
                        : 'text-stone-600 hover:text-[#171310]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5 text-xs">
                {(
                  [
                    { key: 'all', label: 'Mọi loại' },
                    { key: 'FIXED_DURATION', label: 'Theo thời lượng' },
                    { key: 'FIXED_WINDOW', label: 'Khung giờ cố định' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setComboKindFilter(item.key)}
                    className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                      comboKindFilter === item.key
                        ? 'bg-[#cba858]/20 text-[#6e541c]'
                        : 'text-stone-600 hover:text-[#171310]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={openCreateComboModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#171310] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#FDFBF7] hover:bg-[#cba858] hover:text-[#171310] transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm combo</span>
            </button>
          </div>

          <div className="rounded-2xl border border-stone-200/90 bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FDFBF7] text-stone-500 uppercase text-[11px] tracking-wider border-b border-stone-200/80">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Mã &amp; Tên gói</th>
                    <th className="px-5 py-3.5 font-semibold">Loại / Khung giờ</th>
                    <th className="px-5 py-3.5 font-semibold text-right">
                      Giá T2–T5
                    </th>
                    <th className="px-5 py-3.5 font-semibold text-right">
                      Giá T6–CN
                    </th>
                    <th className="px-5 py-3.5 font-semibold">Phạm vi</th>
                    <th className="px-5 py-3.5 font-semibold text-center">
                      Kích hoạt
                    </th>
                    <th className="px-5 py-3.5 font-semibold text-right">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredCombos.map((combo) => {
                    const isWindow = combo.kind === 'FIXED_WINDOW';
                    const isToggling = togglingComboId === combo.id;

                    return (
                      <tr
                        key={combo.id}
                        className={`transition-colors hover:bg-[#FDFBF7]/90 ${
                          !combo.isActive ? 'opacity-65 bg-stone-50/40' : ''
                        }`}
                      >
                        <td className="px-5 py-4 align-top">
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-stone-100 px-1.5 text-[11px] font-semibold text-stone-500 tabular-nums">
                              #{combo.sortOrder}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-[#171310]">
                                  {combo.name}
                                </span>
                                <span className="rounded bg-[#171310] px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide text-[#e3c882]">
                                  {combo.code}
                                </span>
                              </div>
                              {combo.nameEn && (
                                <div className="text-xs text-stone-500 mt-0.5">
                                  {combo.nameEn}
                                </div>
                              )}
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {combo.dayMask.length > 0 && (
                                  <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 border border-amber-200/70">
                                    Ngày: {formatDayMaskSummary(combo.dayMask)}
                                  </span>
                                )}
                                {!combo.allowCombine && (
                                  <span className="inline-flex items-center rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                                    Không ghép chuỗi
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-4 align-top">
                          {isWindow ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                                <Clock className="h-3 w-3" />
                                Khung giờ cố định
                              </span>
                              <div className="flex items-center gap-1.5 text-xs font-medium text-[#171310]">
                                <span className="font-mono">
                                  {combo.startTime || '--:--'} –{' '}
                                  {combo.endTime || '--:--'}
                                </span>
                                {combo.crossDay && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-[#171310] px-1.5 py-0.5 text-[10px] font-medium text-[#e3c882]">
                                    <Moon className="h-2.5 w-2.5" />
                                    Qua ngày
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#cba858]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#7c6122]">
                                <Layers className="h-3 w-3" />
                                Theo thời lượng
                              </span>
                              <div className="text-xs font-medium text-[#171310]">
                                {combo.durationMinutes
                                  ? `${combo.durationMinutes} phút (${formatDurationMinutes(combo.durationMinutes)})`
                                  : 'Chưa thiết lập'}
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="px-5 py-4 align-top text-right tabular-nums">
                          {combo.defaultWeekdayPrice != null ? (
                            <span className="font-semibold text-[#171310]">
                              {formatVnd(combo.defaultWeekdayPrice)}
                            </span>
                          ) : (
                            <span className="text-xs text-stone-400">
                              {combo.weekdayMultiplier
                                ? `×${combo.weekdayMultiplier} giá phòng`
                                : 'Theo phòng'}
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4 align-top text-right tabular-nums">
                          {combo.defaultWeekendPrice != null ? (
                            <span className="font-semibold text-[#8c6b21]">
                              {formatVnd(combo.defaultWeekendPrice)}
                            </span>
                          ) : (
                            <span className="text-xs text-stone-400">
                              {combo.weekendMultiplier
                                ? `×${combo.weekendMultiplier} giá phòng`
                                : 'Theo phòng'}
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4 align-top">
                          {renderScopeBadges({
                            propertyId: combo.propertyId,
                            roomType: combo.roomType,
                            roomId: combo.roomId,
                          })}
                        </td>

                        <td className="px-5 py-4 align-top text-center">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={combo.isActive}
                            aria-label={`Bật hoặc tắt combo ${combo.name}`}
                            disabled={isToggling}
                            onClick={() => handleToggleCombo(combo)}
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                              combo.isActive ? 'bg-[#cba858]' : 'bg-stone-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                combo.isActive
                                  ? 'translate-x-6'
                                  : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </td>

                        <td className="px-5 py-4 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditComboModal(combo)}
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:border-[#cba858] hover:text-[#171310] transition-colors cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'combo',
                                  id: combo.id,
                                  label: combo.name,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Xóa</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredCombos.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-6 py-12 text-center text-stone-500"
                      >
                        <div className="mx-auto max-w-sm space-y-2">
                          <Layers className="mx-auto h-8 w-8 text-stone-300" />
                          <p className="font-medium text-stone-700">
                            Chưa có combo nào phù hợp bộ lọc
                          </p>
                          <p className="text-xs text-stone-500">
                            Tạo các gói giờ (2 giờ tặng 1, 4 giờ, Trong ngày,
                            Qua đêm, Ngày đêm) để hệ thống tự động ghép giá tối
                            ưu.
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: NGÀY LỄ / PHỤ THU ĐẶC BIỆT */}
      {activeTab === 'holidays' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Add Special Date Rule Form */}
          <section className="lg:col-span-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs overflow-hidden">
            <div className="bg-[#171310] px-5 py-4 text-[#FDFBF7] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#cba858]/20 text-[#cba858]">
                  <Tag className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">
                    Thêm quy tắc ngày lễ / sự kiện
                  </h2>
                  <p className="text-[11px] text-[#FDFBF7]/65">
                    Áp dụng hệ số nhân tự động lên các khung giờ trong khoảng
                    ngày
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleHolidaySubmit} className="p-5 space-y-4">
              {holidayFormError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{holidayFormError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="holiday-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                >
                  Tên dịp lễ / sự kiện <span className="text-rose-500">*</span>
                </label>
                <input
                  id="holiday-name"
                  type="text"
                  required
                  value={holidayForm.name}
                  onChange={(e) =>
                    setHolidayForm((prev) => ({
                      ...prev,
                      name: e.target.value,
                    }))
                  }
                  placeholder="VD: Lễ 30/4 - 1/5, Tết Dương lịch, Quốc khánh 2/9"
                  className="w-full rounded-xl border border-stone-200 bg-[#FDFBF7]/50 px-3.5 py-2.5 text-sm text-[#171310] focus:border-[#cba858] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="holiday-start"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Từ ngày <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="holiday-start"
                    type="date"
                    required
                    value={holidayForm.startDate}
                    onChange={(e) =>
                      setHolidayForm((prev) => ({
                        ...prev,
                        startDate: e.target.value,
                        endDate:
                          prev.endDate < e.target.value
                            ? e.target.value
                            : prev.endDate,
                      }))
                    }
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="holiday-end"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Đến ngày <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="holiday-end"
                    type="date"
                    required
                    min={holidayForm.startDate}
                    value={holidayForm.endDate}
                    onChange={(e) =>
                      setHolidayForm((prev) => ({
                        ...prev,
                        endDate: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="holiday-multiplier"
                      className="text-xs font-semibold uppercase tracking-wider text-stone-600"
                    >
                      Hệ số nhân <span className="text-rose-500">*</span>
                    </label>
                    {holidayMultiplierPreview && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          holidayMultiplierPreview.tone === 'surcharge'
                            ? 'bg-amber-100 text-amber-800'
                            : holidayMultiplierPreview.tone === 'discount'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {holidayMultiplierPreview.text}
                      </span>
                    )}
                  </div>
                  <input
                    id="holiday-multiplier"
                    type="number"
                    step="0.05"
                    min="0.1"
                    max="5"
                    required
                    value={holidayForm.multiplier}
                    onChange={(e) =>
                      setHolidayForm((prev) => ({
                        ...prev,
                        multiplier: e.target.value,
                      }))
                    }
                    placeholder="1.25"
                    className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-[#171310] tabular-nums focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="holiday-fixed-price"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Giá cố định (tùy chọn)
                  </label>
                  <input
                    id="holiday-fixed-price"
                    type="number"
                    min="0"
                    step="10000"
                    value={holidayForm.fixedOverridePrice}
                    onChange={(e) =>
                      setHolidayForm((prev) => ({
                        ...prev,
                        fixedOverridePrice: e.target.value,
                      }))
                    }
                    placeholder="Bỏ trống nếu dùng hệ số"
                    className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-[#171310] tabular-nums focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>
              </div>

              {/* Quick multiplier chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-stone-500 mr-1">
                  Chọn nhanh:
                </span>
                {MULTIPLIER_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() =>
                      setHolidayForm((prev) => ({
                        ...prev,
                        multiplier: preset.value,
                      }))
                    }
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
                      holidayForm.multiplier === preset.value
                        ? 'border-[#cba858] bg-[#cba858]/15 text-[#7c6122]'
                        : 'border-stone-200 bg-[#FDFBF7] text-stone-600 hover:border-[#cba858]/60'
                    }`}
                  >
                    {preset.label} ({preset.value})
                  </button>
                ))}
              </div>

              {/* Optional Scope */}
              <div className="rounded-xl border border-stone-200/80 bg-[#FDFBF7] p-3.5 space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Phạm vi áp dụng (để trống = toàn hệ thống)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    aria-label="Phạm vi cơ sở"
                    value={holidayForm.propertyId}
                    onChange={(e) =>
                      setHolidayForm((prev) => ({
                        ...prev,
                        propertyId: e.target.value,
                        roomId: '',
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-[#171310] focus:border-[#cba858] focus:outline-none"
                  >
                    <option value="">Tất cả cơ sở</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Phạm vi hạng phòng"
                    value={holidayForm.roomType}
                    onChange={(e) =>
                      setHolidayForm((prev) => ({
                        ...prev,
                        roomType: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-[#171310] focus:border-[#cba858] focus:outline-none"
                  >
                    <option value="">Tất cả hạng phòng</option>
                    {roomTypeOptions.map((rt) => (
                      <option key={rt} value={rt}>
                        {formatRoomTypeLabel(rt)}
                      </option>
                    ))}
                  </select>
                </div>

                <select
                  aria-label="Phạm vi phòng cụ thể"
                  value={holidayForm.roomId}
                  onChange={(e) =>
                    setHolidayForm((prev) => ({
                      ...prev,
                      roomId: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-[#171310] focus:border-[#cba858] focus:outline-none"
                >
                  <option value="">Tất cả phòng</option>
                  {holidayFormRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.property.name})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={holidaySubmitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#171310] px-4 py-2.5 text-sm font-semibold text-[#FDFBF7] hover:bg-[#cba858] hover:text-[#171310] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {holidaySubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>Thêm quy tắc ngày lễ</span>
              </button>
            </form>
          </section>

          {/* Right: Special Date Rules List */}
          <section className="lg:col-span-7 rounded-2xl border border-stone-200/90 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-stone-200/80 bg-[#FDFBF7] px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#171310]">
                  Danh sách quy tắc ngày lễ &amp; phụ thu
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Sắp xếp theo ngày bắt đầu mới nhất
                </p>
              </div>
              <span className="rounded-full bg-[#171310] px-2.5 py-0.5 text-xs font-semibold text-[#e3c882] tabular-nums">
                {specialRules.length} quy tắc
              </span>
            </div>

            {specialRules.length === 0 ? (
              <div className="px-6 py-12 text-center text-stone-500">
                <CalendarDays className="mx-auto h-8 w-8 text-stone-300 mb-2" />
                <p className="font-medium text-stone-700">
                  Chưa có quy tắc ngày lễ nào
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  Thêm phụ thu lễ Tết (VD: 30/4, 2/9, Valentine) để hệ thống tự
                  động nhân giá khi khách chọn khung giờ rơi vào dịp lễ.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {specialRules.map((rule) => {
                  const startObj = new Date(rule.startDate);
                  const endObj = new Date(rule.endDate);
                  const startVnStr = getVietnamDateParts(startObj).dateStr;
                  const endVnStr = getVietnamDateParts(endObj).dateStr;
                  const multBadge = formatMultiplierBadge(rule.multiplier);

                  let timingStatus: {
                    label: string;
                    className: string;
                  };
                  if (!rule.isActive) {
                    timingStatus = {
                      label: 'Tạm tắt',
                      className: 'bg-stone-100 text-stone-600',
                    };
                  } else if (todayStr >= startVnStr && todayStr <= endVnStr) {
                    timingStatus = {
                      label: 'Đang hiệu lực',
                      className: 'bg-emerald-100 text-emerald-800',
                    };
                  } else if (todayStr < startVnStr) {
                    timingStatus = {
                      label: 'Sắp tới',
                      className: 'bg-amber-100 text-amber-800',
                    };
                  } else {
                    timingStatus = {
                      label: 'Đã qua',
                      className: 'bg-stone-100 text-stone-500',
                    };
                  }

                  return (
                    <div
                      key={rule.id}
                      className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FDFBF7]/70 transition-colors"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#171310]">
                            {rule.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${timingStatus.className}`}
                          >
                            {timingStatus.label}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                              multBadge.tone === 'surcharge'
                                ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                                : multBadge.tone === 'discount'
                                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                                  : 'bg-stone-100 text-stone-700'
                            }`}
                          >
                            {multBadge.text}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                          <span className="inline-flex items-center gap-1 font-medium text-stone-700">
                            <CalendarDays className="h-3.5 w-3.5 text-[#cba858]" />
                            {formatVietnamDate(startObj)} –{' '}
                            {formatVietnamDate(endObj)}
                          </span>
                          {rule.fixedOverridePrice != null && (
                            <span className="text-[#8c6b21] font-medium">
                              Giá cố định: {formatVnd(rule.fixedOverridePrice)}
                            </span>
                          )}
                        </div>

                        <div>
                          {renderScopeBadges({
                            propertyId: rule.propertyId,
                            roomType: rule.roomType,
                            roomId: rule.roomId,
                          })}
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              kind: 'holiday',
                              id: rule.id,
                              label: rule.name,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: THỬ TÍNH GIÁ (SIMULATOR) */}
      {activeTab === 'simulator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Simulator Controls */}
          <section className="lg:col-span-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs overflow-hidden">
            <div className="bg-[#171310] px-5 py-4 text-[#FDFBF7]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#cba858]/20 text-[#cba858]">
                  <Calculator className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">
                    Tham số giả lập (Giờ Việt Nam)
                  </h2>
                  <p className="text-[11px] text-[#FDFBF7]/65">
                    Chạy trực tiếp thuật toán DP ghép combo tối ưu trên trình
                    duyệt
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 space-y-4">
              {/* Room Selector */}
              <div>
                <label
                  htmlFor="sim-room"
                  className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                >
                  Chọn phòng
                </label>
                <select
                  id="sim-room"
                  value={selectedSimRoom?.id ?? ''}
                  onChange={(e) => setSimRoomId(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-[#FDFBF7]/60 px-3.5 py-2.5 text-sm font-medium text-[#171310] focus:border-[#cba858] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                >
                  {roomsByProperty.map((group) => (
                    <optgroup key={group.propertyId} label={group.propertyName}>
                      {group.rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} · {formatVnd(r.price)}/đêm
                          {r.comboOverrides.length > 0
                            ? ` (${r.comboOverrides.length} giá riêng)`
                            : ''}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  {rooms.length === 0 && (
                    <option value="">Chưa có phòng nào</option>
                  )}
                </select>
              </div>

              {/* Quick Scenario Presets */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Kịch bản thử nhanh
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applySimulatorPreset('3h_wd')}
                    className="rounded-lg border border-stone-200 bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:border-[#cba858] hover:text-[#171310] transition-colors cursor-pointer"
                  >
                    3h ngày thường
                  </button>
                  <button
                    type="button"
                    onClick={() => applySimulatorPreset('daytime_wd')}
                    className="rounded-lg border border-stone-200 bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:border-[#cba858] hover:text-[#171310] transition-colors cursor-pointer"
                  >
                    Trong ngày (11h–20h)
                  </button>
                  <button
                    type="button"
                    onClick={() => applySimulatorPreset('overnight_we')}
                    className="rounded-lg border border-stone-200 bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:border-[#cba858] hover:text-[#171310] transition-colors cursor-pointer"
                  >
                    Qua đêm T6 (22h–10h)
                  </button>
                  <button
                    type="button"
                    onClick={() => applySimulatorPreset('daily_wd')}
                    className="rounded-lg border border-stone-200 bg-[#FDFBF7] px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:border-[#cba858] hover:text-[#171310] transition-colors cursor-pointer"
                  >
                    Ngày đêm (14h–11h)
                  </button>
                  <button
                    type="button"
                    onClick={() => applySimulatorPreset('smart_tip')}
                    className="rounded-lg border border-[#cba858]/50 bg-[#cba858]/10 px-2.5 py-1.5 text-xs font-medium text-[#7c6122] hover:bg-[#cba858]/20 transition-colors cursor-pointer"
                  >
                    Thử mẹo tiết kiệm (10h–20h)
                  </button>
                </div>
              </div>

              {/* Start Date & Time */}
              <div className="rounded-xl border border-stone-200/80 bg-[#FDFBF7] p-3.5 space-y-3">
                <div className="text-xs font-semibold text-[#171310]">
                  Thời điểm nhận phòng (Check-in)
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="sim-start-date"
                      className="block text-[11px] text-stone-500 mb-1"
                    >
                      Ngày nhận
                    </label>
                    <input
                      id="sim-start-date"
                      type="date"
                      value={simStartDate}
                      onChange={(e) => setSimStartDate(e.target.value)}
                      className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sim-start-time"
                      className="block text-[11px] text-stone-500 mb-1"
                    >
                      Giờ nhận
                    </label>
                    <input
                      id="sim-start-time"
                      type="time"
                      value={simStartTime}
                      onChange={(e) => setSimStartTime(e.target.value)}
                      className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* End Date & Time */}
              <div className="rounded-xl border border-stone-200/80 bg-[#FDFBF7] p-3.5 space-y-3">
                <div className="text-xs font-semibold text-[#171310]">
                  Thời điểm trả phòng (Check-out)
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="sim-end-date"
                      className="block text-[11px] text-stone-500 mb-1"
                    >
                      Ngày trả
                    </label>
                    <input
                      id="sim-end-date"
                      type="date"
                      value={simEndDate}
                      onChange={(e) => setSimEndDate(e.target.value)}
                      className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sim-end-time"
                      className="block text-[11px] text-stone-500 mb-1"
                    >
                      Giờ trả
                    </label>
                    <input
                      id="sim-end-time"
                      type="time"
                      value={simEndTime}
                      onChange={(e) => setSimEndTime(e.target.value)}
                      className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Include Holiday Toggle */}
              <label className="flex items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-white px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-stone-700">
                  Áp dụng quy tắc ngày lễ ({activeHolidaysCount} quy tắc)
                </span>
                <input
                  type="checkbox"
                  checked={simIncludeHolidays}
                  onChange={(e) => setSimIncludeHolidays(e.target.checked)}
                  className="h-4 w-4 accent-[#cba858] rounded"
                />
              </label>

              {/* Selected Room Snapshot */}
              {selectedSimRoom && (
                <div className="rounded-xl border border-[#cba858]/25 bg-[#171310] p-4 text-[#FDFBF7] space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#e3c882] flex items-center gap-1.5">
                      <BedDouble className="h-3.5 w-3.5" />
                      Thông số giá phòng đang chọn
                    </span>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wider">
                      {selectedSimRoom.roomType}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-[#FDFBF7]/80">
                    <div>
                      Giá đêm gốc:{' '}
                      <strong className="text-[#FDFBF7]">
                        {formatVnd(selectedSimRoom.price)}
                      </strong>
                    </div>
                    <div>
                      Hệ số cuối tuần:{' '}
                      <strong className="text-[#FDFBF7]">
                        ×{selectedSimRoom.weekendMultiplier || 1}
                      </strong>
                    </div>
                    <div>
                      Giờ lẻ T2–T5:{' '}
                      <strong className="text-[#FDFBF7]">
                        {selectedSimRoom.hourlyRate
                          ? formatVnd(selectedSimRoom.hourlyRate)
                          : 'Tự tính'}
                      </strong>
                    </div>
                    <div>
                      Giờ lẻ T6–CN:{' '}
                      <strong className="text-[#e3c882]">
                        {selectedSimRoom.weekendHourlyRate
                          ? formatVnd(selectedSimRoom.weekendHourlyRate)
                          : 'Tự tính'}
                      </strong>
                    </div>
                  </div>
                  <div className="pt-1 border-t border-white/10 text-[11px] text-[#FDFBF7]/65">
                    Override giá combo riêng:{' '}
                    <strong className="text-[#e3c882]">
                      {selectedSimRoom.comboOverrides.length} gói
                    </strong>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Right: Phòng 501-style Boutique Receipt Card */}
          <section className="lg:col-span-7">
            <div className="rounded-2xl border border-[#cba858]/35 bg-[#FDFBF7] shadow-md overflow-hidden">
              {/* Espresso Receipt Header */}
              <div className="relative bg-[#171310] px-6 py-5 text-[#FDFBF7] border-b border-[#cba858]/30">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#cba858]">
                      <Receipt className="h-3.5 w-3.5" />
                      <span>23 RESIDENCE · PHIẾU BÁO GIÁ TỰ ĐỘNG</span>
                    </div>
                    <h3 className="text-xl sm:text-2xl font-heading font-semibold text-[#FDFBF7]">
                      {selectedSimRoom
                        ? selectedSimRoom.name
                        : 'Chưa chọn phòng'}
                    </h3>
                    {selectedSimRoom && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#FDFBF7]/70">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="h-3.5 w-3.5 text-[#cba858]" />
                          {selectedSimRoom.property.name}
                        </span>
                        <span className="text-[#cba858]/40">•</span>
                        <span>
                          {formatRoomTypeLabel(selectedSimRoom.roomType)}
                        </span>
                      </div>
                    )}
                  </div>

                  {simulation.quote && (
                    <div className="text-right">
                      <div className="text-[11px] uppercase tracking-wider text-[#FDFBF7]/60">
                        Tổng thời lượng
                      </div>
                      <div className="mt-0.5 inline-flex items-center gap-1.5 rounded-full border border-[#cba858]/40 bg-[#cba858]/15 px-3 py-1 text-xs font-semibold text-[#e3c882]">
                        <Clock className="h-3.5 w-3.5" />
                        <span>
                          {formatDurationMinutes(
                            simulation.quote.durationMinutes
                          )}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Check-in -> Check-out strip */}
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl border border-white/10 bg-white/5 p-3 text-xs">
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-[#FDFBF7]/50">
                      Nhận phòng (VN)
                    </span>
                    <span className="font-mono font-semibold text-[#FDFBF7]">
                      {simStartDate} · {simStartTime}
                    </span>
                  </div>
                  <div className="sm:border-l sm:border-white/10 sm:pl-3">
                    <span className="block text-[10px] uppercase tracking-wider text-[#FDFBF7]/50">
                      Trả phòng (VN)
                    </span>
                    <span className="font-mono font-semibold text-[#FDFBF7]">
                      {simEndDate} · {simEndTime}
                    </span>
                  </div>
                </div>
              </div>

              {/* Receipt Body */}
              <div className="p-6 space-y-5">
                {simulation.error || !simulation.quote ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <p className="font-semibold">Không thể tính báo giá</p>
                      <p className="text-xs mt-0.5 text-amber-800">
                        {simulation.error ||
                          'Vui lòng kiểm tra lại phòng và khung giờ.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Matched Primary Plan Badge */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#cba858]/30 bg-white px-4 py-3">
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-400">
                          Phương án ghép tối ưu
                        </div>
                        <div className="text-sm font-semibold text-[#171310] mt-0.5">
                          {simulation.quote.primaryLabel}
                        </div>
                      </div>
                      <span className="rounded-md bg-[#171310] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#e3c882]">
                        {simulation.quote.primaryComboCode}
                      </span>
                    </div>

                    {/* Segments Breakdown */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                        <span>
                          Chi tiết từng chặng ({simulation.quote.segments.length}
                          )
                        </span>
                        <span>Thành tiền</span>
                      </div>

                      <div className="divide-y divide-dashed divide-stone-200 rounded-xl border border-stone-200/90 bg-white overflow-hidden">
                        {simulation.quote.segments.map((seg, index) => {
                          const hasHoliday = seg.specialMultiplier !== 1;
                          return (
                            <div
                              key={`${seg.startAt}-${seg.endAt}-${index}`}
                              className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                      seg.type === 'COMBO'
                                        ? 'bg-[#cba858]/20 text-[#7c6122]'
                                        : 'bg-stone-100 text-stone-600'
                                    }`}
                                  >
                                    {seg.type === 'COMBO' ? 'COMBO' : 'GIỜ LẺ'}
                                  </span>
                                  <span className="font-semibold text-sm text-[#171310]">
                                    {seg.label}
                                  </span>
                                  {seg.comboCode && (
                                    <span className="font-mono text-[10px] text-stone-400">
                                      ({seg.comboCode})
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                                  <span className="font-mono">
                                    {seg.displayStart} → {seg.displayEnd}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                      seg.isWeekend
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-stone-100 text-stone-600'
                                    }`}
                                  >
                                    {seg.isWeekend
                                      ? 'Cuối tuần (T6–CN)'
                                      : 'Ngày thường (T2–T5)'}
                                  </span>
                                  {hasHoliday && (
                                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                      {seg.specialRuleName || 'Ngày lễ'} (×
                                      {seg.specialMultiplier})
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="text-right shrink-0 tabular-nums">
                                {hasHoliday && (
                                  <div className="text-[11px] text-stone-400 line-through">
                                    {formatVnd(seg.basePrice)}
                                  </div>
                                )}
                                <div className="text-sm font-bold text-[#171310]">
                                  {formatVnd(seg.price)}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Totals Block */}
                    <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-2.5 text-sm">
                      <div className="flex items-center justify-between text-stone-600">
                        <span>Tạm tính (Combo &amp; giờ)</span>
                        <span className="font-medium tabular-nums">
                          {formatVnd(simulation.quote.subtotal)}
                        </span>
                      </div>

                      {simulation.quote.specialSurcharge > 0 && (
                        <div className="flex items-center justify-between text-rose-700">
                          <span>Phụ thu ngày lễ / sự kiện</span>
                          <span className="font-semibold tabular-nums">
                            +{formatVnd(simulation.quote.specialSurcharge)}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-xs text-stone-500">
                        <span>Giá tham chiếu nếu tính hoàn toàn theo giờ lẻ</span>
                        <span className="tabular-nums">
                          {formatVnd(simulation.quote.hourlyBaselinePrice)}
                        </span>
                      </div>

                      <div className="border-t border-dashed border-stone-300 pt-3 flex items-baseline justify-between">
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-stone-600">
                          Tổng giá đề xuất
                        </span>
                        <span className="text-2xl sm:text-3xl font-heading font-bold text-[#171310] tabular-nums">
                          {formatVnd(simulation.quote.totalPrice)}
                        </span>
                      </div>
                    </div>

                    {/* Savings Banner */}
                    {simulation.quote.savingsVsHourly > 0 && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-emerald-900">
                          <TrendingDown className="h-5 w-5 shrink-0 text-emerald-600" />
                          <div className="text-xs sm:text-sm">
                            <span className="font-semibold">
                              Tiết kiệm{' '}
                              {formatVnd(simulation.quote.savingsVsHourly)}
                            </span>{' '}
                            <span className="text-emerald-700">
                              so với tính giờ lẻ (
                              {simulation.quote.hourlyBaselinePrice > 0
                                ? `-${Math.round(
                                    (simulation.quote.savingsVsHourly /
                                      simulation.quote.hourlyBaselinePrice) *
                                      100
                                  )}%`
                                : '0%'}
                              )
                            </span>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          Tối ưu DP
                        </span>
                      </div>
                    )}

                    {/* Smart Tips */}
                    {simulation.quote.smartTips.length > 0 && (
                      <div className="rounded-xl border border-[#cba858]/50 bg-[#cba858]/10 p-4 space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#7c6122]">
                          <Lightbulb className="h-4 w-4 text-[#b38c34]" />
                          <span>Gợi ý thông minh cho khách</span>
                        </div>
                        <ul className="space-y-2">
                          {simulation.quote.smartTips.map((tip, idx) => (
                            <li
                              key={idx}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg bg-white/85 px-3 py-2.5 text-xs text-[#171310] border border-[#cba858]/25"
                            >
                              <span>{tip.message}</span>
                              <span className="shrink-0 inline-flex items-center rounded-full bg-[#171310] px-2.5 py-0.5 text-[11px] font-semibold text-[#e3c882] tabular-nums">
                                Tiết kiệm {formatVnd(tip.saving)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ADD / EDIT COMBO MODAL */}
      {comboModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171310]/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="combo-modal-title"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-[#cba858]/30 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-[#171310] px-6 py-4 text-[#FDFBF7] flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#cba858]">
                  23 Residence · Pricing Combo
                </p>
                <h2
                  id="combo-modal-title"
                  className="text-lg font-heading font-semibold"
                >
                  {comboModalMode === 'edit'
                    ? `Chỉnh sửa combo: ${editingCombo?.name ?? ''}`
                    : 'Thêm combo / gói giờ mới'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeComboModal}
                aria-label="Đóng hộp thoại"
                className="rounded-lg p-1.5 text-[#FDFBF7]/70 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              id="combo-editor-form"
              onSubmit={handleComboSubmit}
              className="p-6 overflow-y-auto space-y-5"
            >
              {comboFormError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{comboFormError}</span>
                </div>
              )}

              {/* Identity */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="combo-code"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Mã combo <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="combo-code"
                    type="text"
                    required
                    value={comboForm.code}
                    onChange={(e) =>
                      setComboForm((prev) => ({
                        ...prev,
                        code: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="VD: 2_HOURS"
                    className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm font-mono uppercase text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="combo-name"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Tên tiếng Việt <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="combo-name"
                    type="text"
                    required
                    value={comboForm.name}
                    onChange={(e) =>
                      setComboForm((prev) => ({
                        ...prev,
                        name: e.target.value,
                      }))
                    }
                    placeholder="VD: 2 giờ tặng 1 giờ"
                    className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="combo-name-en"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Tên tiếng Anh
                  </label>
                  <input
                    id="combo-name-en"
                    type="text"
                    value={comboForm.nameEn}
                    onChange={(e) =>
                      setComboForm((prev) => ({
                        ...prev,
                        nameEn: e.target.value,
                      }))
                    }
                    placeholder="VD: 2 Hours (+1 Free)"
                    className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>
              </div>

              {/* Kind & Timing */}
              <div className="rounded-xl border border-stone-200/90 bg-[#FDFBF7] p-4 space-y-4">
                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-2">
                    Loại gói giờ
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setComboForm((prev) => ({
                          ...prev,
                          kind: 'FIXED_DURATION',
                        }))
                      }
                      className={`rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                        comboForm.kind === 'FIXED_DURATION'
                          ? 'border-[#cba858] bg-[#171310] text-[#FDFBF7]'
                          : 'border-stone-200 bg-white text-stone-700 hover:border-[#cba858]/60'
                      }`}
                    >
                      <div className="text-xs font-semibold">
                        Theo thời lượng (FIXED_DURATION)
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          comboForm.kind === 'FIXED_DURATION'
                            ? 'text-[#FDFBF7]/70'
                            : 'text-stone-500'
                        }`}
                      >
                        VD: 3 giờ (180 phút), 4 giờ (240 phút)
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setComboForm((prev) => ({
                          ...prev,
                          kind: 'FIXED_WINDOW',
                        }))
                      }
                      className={`rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                        comboForm.kind === 'FIXED_WINDOW'
                          ? 'border-[#cba858] bg-[#171310] text-[#FDFBF7]'
                          : 'border-stone-200 bg-white text-stone-700 hover:border-[#cba858]/60'
                      }`}
                    >
                      <div className="text-xs font-semibold">
                        Khung giờ cố định (FIXED_WINDOW)
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          comboForm.kind === 'FIXED_WINDOW'
                            ? 'text-[#FDFBF7]/70'
                            : 'text-stone-500'
                        }`}
                      >
                        VD: 11:00–20:00 hoặc Qua đêm 22:00–10:00
                      </div>
                    </button>
                  </div>
                </div>

                {comboForm.kind === 'FIXED_DURATION' ? (
                  <div>
                    <label
                      htmlFor="combo-duration"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Thời lượng (phút) <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        id="combo-duration"
                        type="number"
                        min="30"
                        step="30"
                        required
                        value={comboForm.durationMinutes}
                        onChange={(e) =>
                          setComboForm((prev) => ({
                            ...prev,
                            durationMinutes: e.target.value,
                          }))
                        }
                        className="w-40 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm tabular-nums text-[#171310] focus:border-[#cba858] focus:outline-none"
                      />
                      <span className="text-xs text-stone-500">
                        {Number(comboForm.durationMinutes) > 0
                          ? `= ${formatDurationMinutes(Number(comboForm.durationMinutes))}`
                          : ''}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                      <label
                        htmlFor="combo-start-time"
                        className="block text-xs font-semibold text-stone-700 mb-1"
                      >
                        Giờ bắt đầu <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="combo-start-time"
                        type="time"
                        required
                        value={comboForm.startTime}
                        onChange={(e) =>
                          setComboForm((prev) => ({
                            ...prev,
                            startTime: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="combo-end-time"
                        className="block text-xs font-semibold text-stone-700 mb-1"
                      >
                        Giờ kết thúc <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="combo-end-time"
                        type="time"
                        required
                        value={comboForm.endTime}
                        onChange={(e) =>
                          setComboForm((prev) => ({
                            ...prev,
                            endTime: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-[#171310] focus:border-[#cba858] focus:outline-none"
                      />
                    </div>
                    <label className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs font-medium text-[#171310] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={comboForm.crossDay}
                        onChange={(e) =>
                          setComboForm((prev) => ({
                            ...prev,
                            crossDay: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 accent-[#cba858]"
                      />
                      <span>Qua ngày hôm sau</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Default Prices */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="combo-weekday-price"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Giá mặc định T2–T5 (₫)
                  </label>
                  <input
                    id="combo-weekday-price"
                    type="number"
                    min="0"
                    step="10000"
                    value={comboForm.defaultWeekdayPrice}
                    onChange={(e) =>
                      setComboForm((prev) => ({
                        ...prev,
                        defaultWeekdayPrice: e.target.value,
                      }))
                    }
                    placeholder="VD: 340000"
                    className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm tabular-nums text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="combo-weekend-price"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Giá mặc định T6–CN (₫)
                  </label>
                  <input
                    id="combo-weekend-price"
                    type="number"
                    min="0"
                    step="10000"
                    value={comboForm.defaultWeekendPrice}
                    onChange={(e) =>
                      setComboForm((prev) => ({
                        ...prev,
                        defaultWeekendPrice: e.target.value,
                      }))
                    }
                    placeholder="VD: 390000"
                    className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm tabular-nums text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="combo-sort-order"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Thứ tự hiển thị
                  </label>
                  <input
                    id="combo-sort-order"
                    type="number"
                    value={comboForm.sortOrder}
                    onChange={(e) =>
                      setComboForm((prev) => ({
                        ...prev,
                        sortOrder: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm tabular-nums text-[#171310] focus:border-[#cba858] focus:outline-none focus:ring-2 focus:ring-[#cba858]/25"
                  />
                </div>
              </div>

              {/* Scope */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="combo-property"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Cơ sở (tùy chọn)
                  </label>
                  <select
                    id="combo-property"
                    value={comboForm.propertyId}
                    onChange={(e) =>
                      setComboForm((prev) => ({
                        ...prev,
                        propertyId: e.target.value,
                        roomId: '',
                      }))
                    }
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-[#171310] focus:border-[#cba858] focus:outline-none"
                  >
                    <option value="">Tất cả cơ sở</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="combo-room-type"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Hạng phòng (tùy chọn)
                  </label>
                  <select
                    id="combo-room-type"
                    value={comboForm.roomType}
                    onChange={(e) =>
                      setComboForm((prev) => ({
                        ...prev,
                        roomType: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-[#171310] focus:border-[#cba858] focus:outline-none"
                  >
                    <option value="">Tất cả hạng phòng</option>
                    {roomTypeOptions.map((rt) => (
                      <option key={rt} value={rt}>
                        {formatRoomTypeLabel(rt)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="combo-room"
                    className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5"
                  >
                    Phòng riêng (tùy chọn)
                  </label>
                  <select
                    id="combo-room"
                    value={comboForm.roomId}
                    onChange={(e) =>
                      setComboForm((prev) => ({
                        ...prev,
                        roomId: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-[#171310] focus:border-[#cba858] focus:outline-none"
                  >
                    <option value="">Tất cả phòng</option>
                    {comboModalRooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.property.name})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Day Mask */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-stone-600">
                    Ngày áp dụng trong tuần
                  </span>
                  <span className="text-[11px] text-stone-500">
                    {comboForm.dayMask.length === 0
                      ? 'Đang áp dụng mọi ngày'
                      : formatDayMaskSummary(comboForm.dayMask)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DAY_LABELS.map((day) => {
                    const selected = comboForm.dayMask.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleDayMaskValue(day.value)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#cba858] bg-[#171310] text-[#e3c882]'
                            : 'border-stone-200 bg-white text-stone-600 hover:border-[#cba858]/60'
                        }`}
                      >
                        {selected && <Check className="h-3 w-3" />}
                        <span>{day.short}</span>
                      </button>
                    );
                  })}
                  {comboForm.dayMask.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setComboForm((prev) => ({ ...prev, dayMask: [] }))
                      }
                      className="rounded-lg px-2.5 py-1.5 text-xs text-stone-500 hover:text-[#171310] underline cursor-pointer"
                    >
                      Chọn tất cả
                    </button>
                  )}
                </div>
              </div>

              {/* Switches */}
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={comboForm.allowCombine}
                    onChange={(e) =>
                      setComboForm((prev) => ({
                        ...prev,
                        allowCombine: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#cba858]"
                  />
                  <span>Cho phép ghép với combo khác</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={comboForm.isActive}
                    onChange={(e) =>
                      setComboForm((prev) => ({
                        ...prev,
                        isActive: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#cba858]"
                  />
                  <span>Kích hoạt ngay</span>
                </label>
              </div>
            </form>

            <div className="border-t border-stone-200 bg-[#FDFBF7] px-6 py-3.5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={comboSubmitting}
                onClick={closeComboModal}
                className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                form="combo-editor-form"
                disabled={comboSubmitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#cba858] px-5 py-2 text-sm font-semibold text-[#171310] hover:bg-[#d8b86a] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {comboSubmitting && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                <span>
                  {comboModalMode === 'edit' ? 'Lưu thay đổi' : 'Tạo combo'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171310]/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-stone-200 overflow-hidden">
            <div className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                  <Trash2 className="h-5 w-5" />
                </span>
                <div>
                  <h3
                    id="delete-confirm-title"
                    className="text-base font-semibold text-[#171310]"
                  >
                    Xác nhận xóa
                  </h3>
                  <p className="text-xs text-stone-500">
                    Hành động này không thể hoàn tác
                  </p>
                </div>
              </div>
              <p className="text-sm text-stone-700">
                Bạn có chắc chắn muốn xóa{' '}
                {deleteTarget.kind === 'combo' ? 'combo' : 'quy tắc ngày lễ'}{' '}
                <strong className="text-[#171310]">
                  {deleteTarget.label}
                </strong>
                ?
              </p>
            </div>
            <div className="border-t border-stone-100 bg-[#FDFBF7] px-6 py-3.5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Xóa ngay</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
