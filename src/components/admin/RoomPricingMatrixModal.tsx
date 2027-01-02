'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  TableProperties,
  X,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  Copy,
  Globe,
  EyeOff,
  Trash2,
  ArrowUp,
  ArrowDown,
  AlertTriangle,
} from 'lucide-react';
import {
  updateRoomPricingMatrix,
  duplicateRoom,
  toggleRoomOnline,
  deleteRoom,
  reorderRooms,
} from '@/app/admin/deep.actions';

export interface PricingComboItem {
  id: string;
  code: string;
  name: string;
  nameEn?: string | null;
  kind: string;
  durationMinutes?: number | null;
  startTime?: string | null;
  endTime?: string | null;
  crossDay?: boolean;
  weekdayMultiplier?: number | null;
  weekendMultiplier?: number | null;
  defaultWeekdayPrice?: number | null;
  defaultWeekendPrice?: number | null;
  propertyId?: string | null;
  roomType?: string | null;
  roomId?: string | null;
}

export interface RoomPricingOverrideItem {
  comboId: string;
  weekdayPrice: number;
  weekendPrice: number;
}

export interface RoomPricingMatrixRoom {
  id: string;
  name: string;
  propertyId: string;
  roomType: string;
  price: number;
  price2h?: number | null;
  price4h?: number | null;
  priceDaytime?: number | null;
  priceOvernight?: number | null;
  weekendMultiplier?: number | null;
  hourlyRate?: number | null;
  weekendHourlyRate?: number | null;
  cleaningBufferMinutes?: number | null;
}

export interface RoomPricingMatrixModalProps {
  room: RoomPricingMatrixRoom;
  combos: PricingComboItem[];
  overrides: RoomPricingOverrideItem[];
  defaultCleaningBufferMinutes?: number;
}

interface MatrixRowState {
  comboId: string;
  code: string;
  name: string;
  subtitle: string;
  hasOverride: boolean;
  weekdayInput: string;
  weekendInput: string;
}

function formatNumberInput(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '';
  return new Intl.NumberFormat('vi-VN').format(Math.round(value));
}

function sanitizeNumberInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  return new Intl.NumberFormat('vi-VN').format(parseInt(digits, 10));
}

function parseNumberInput(raw: string): number | null {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const parsed = parseInt(digits, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

function formatComboSubtitle(combo: PricingComboItem): string {
  if (combo.kind === 'FIXED_WINDOW' && combo.startTime && combo.endTime) {
    return `${combo.startTime} – ${combo.endTime}${combo.crossDay ? ' (hôm sau)' : ''}`;
  }
  if (combo.durationMinutes && combo.durationMinutes > 0) {
    const hours = combo.durationMinutes / 60;
    return Number.isInteger(hours)
      ? `${hours} giờ liên tiếp`
      : `${combo.durationMinutes} phút`;
  }
  return combo.code;
}

function computeInitialComboPrices(
  combo: PricingComboItem,
  room: RoomPricingMatrixRoom,
  override?: RoomPricingOverrideItem
): { weekday: number; weekend: number } {
  if (override) {
    return {
      weekday: Math.round(override.weekdayPrice),
      weekend: Math.round(override.weekendPrice),
    };
  }

  const wkMult =
    room.weekendMultiplier && room.weekendMultiplier > 1
      ? room.weekendMultiplier
      : 1.0;

  let legacyWeekday: number | null = null;
  if (combo.code === '2_HOURS' && room.price2h != null) {
    legacyWeekday = room.price2h;
  } else if (combo.code === '4_HOURS' && room.price4h != null) {
    legacyWeekday = room.price4h;
  } else if (combo.code === 'DAYTIME' && room.priceDaytime != null) {
    legacyWeekday = room.priceDaytime;
  } else if (combo.code === 'OVERNIGHT' && room.priceOvernight != null) {
    legacyWeekday = room.priceOvernight;
  }

  const weekday =
    combo.defaultWeekdayPrice && combo.defaultWeekdayPrice > 0
      ? Math.round(combo.defaultWeekdayPrice)
      : legacyWeekday != null && legacyWeekday > 0
        ? Math.round(legacyWeekday)
        : combo.weekdayMultiplier && combo.weekdayMultiplier > 0
          ? Math.round(room.price * combo.weekdayMultiplier)
          : Math.round(room.price);

  const weekend =
    combo.defaultWeekendPrice && combo.defaultWeekendPrice > 0
      ? Math.round(combo.defaultWeekendPrice)
      : legacyWeekday != null && legacyWeekday > 0
        ? Math.round(legacyWeekday * wkMult)
        : combo.weekendMultiplier && combo.weekendMultiplier > 0
          ? Math.round(room.price * combo.weekendMultiplier)
          : Math.round(weekday * wkMult);

  return { weekday, weekend };
}

function buildInitialRows(
  room: RoomPricingMatrixRoom,
  combos: PricingComboItem[],
  overrides: RoomPricingOverrideItem[]
): MatrixRowState[] {
  const overrideMap = new Map(overrides.map((o) => [o.comboId, o]));

  const applicableCombos = combos.filter((c) => {
    if (c.roomId && c.roomId !== room.id) return false;
    if (c.propertyId && c.propertyId !== room.propertyId) return false;
    if (c.roomType && c.roomType !== room.roomType) return false;
    return true;
  });

  return applicableCombos.map((combo) => {
    const existing = overrideMap.get(combo.id);
    const { weekday, weekend } = computeInitialComboPrices(
      combo,
      room,
      existing
    );

    return {
      comboId: combo.id,
      code: combo.code,
      name: combo.name,
      subtitle: formatComboSubtitle(combo),
      hasOverride: Boolean(existing),
      weekdayInput: formatNumberInput(weekday),
      weekendInput: formatNumberInput(weekend),
    };
  });
}

export default function RoomPricingMatrixModal({
  room,
  combos,
  overrides,
  defaultCleaningBufferMinutes = 60,
}: RoomPricingMatrixModalProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [rows, setRows] = useState<MatrixRowState[]>(() =>
    buildInitialRows(room, combos, overrides)
  );
  const [hourlyRateInput, setHourlyRateInput] = useState<string>(() =>
    formatNumberInput(room.hourlyRate)
  );
  const [weekendHourlyRateInput, setWeekendHourlyRateInput] = useState<string>(
    () => formatNumberInput(room.weekendHourlyRate)
  );
  const [cleaningBufferInput, setCleaningBufferInput] = useState<string>(() =>
    room.cleaningBufferMinutes != null ? String(room.cleaningBufferMinutes) : ''
  );
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSaving]);

  const handleOpen = () => {
    setRows(buildInitialRows(room, combos, overrides));
    setHourlyRateInput(formatNumberInput(room.hourlyRate));
    setWeekendHourlyRateInput(formatNumberInput(room.weekendHourlyRate));
    setCleaningBufferInput(
      room.cleaningBufferMinutes != null
        ? String(room.cleaningBufferMinutes)
        : ''
    );
    setToast(null);
    setIsOpen(true);
  };

  const handleClose = () => {
    if (isSaving) return;
    setIsOpen(false);
  };

  const handleRowChange = (
    comboId: string,
    field: 'weekdayInput' | 'weekendInput',
    rawValue: string
  ) => {
    const formatted = sanitizeNumberInput(rawValue);
    setRows((prev) =>
      prev.map((row) =>
        row.comboId === comboId ? { ...row, [field]: formatted } : row
      )
    );
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setToast(null);

    const parsedOverrides: {
      comboId: string;
      weekdayPrice: number;
      weekendPrice: number;
    }[] = [];

    for (const row of rows) {
      const weekdayPrice = parseNumberInput(row.weekdayInput);
      const weekendPrice = parseNumberInput(row.weekendInput);

      if (weekdayPrice === null || weekdayPrice < 0) {
        setToast({
          type: 'error',
          message: `Vui lòng nhập giá Thứ 2 – Thứ 5 hợp lệ cho "${row.name}".`,
        });
        return;
      }
      if (weekendPrice === null || weekendPrice < 0) {
        setToast({
          type: 'error',
          message: `Vui lòng nhập giá Thứ 6 – Chủ Nhật hợp lệ cho "${row.name}".`,
        });
        return;
      }

      parsedOverrides.push({
        comboId: row.comboId,
        weekdayPrice,
        weekendPrice,
      });
    }

    const hourlyRate = parseNumberInput(hourlyRateInput);
    const weekendHourlyRate = parseNumberInput(weekendHourlyRateInput);

    let cleaningBufferMinutes: number | null = null;
    const trimmedBuffer = cleaningBufferInput.trim();
    if (trimmedBuffer !== '') {
      const parsedBuffer = Number(trimmedBuffer);
      if (
        !Number.isInteger(parsedBuffer) ||
        parsedBuffer < 0 ||
        parsedBuffer > 720
      ) {
        setToast({
          type: 'error',
          message:
            'Thời gian dọn phòng riêng phải là số nguyên từ 0 đến 720 phút.',
        });
        return;
      }
      cleaningBufferMinutes = parsedBuffer;
    }

    setIsSaving(true);
    try {
      const res = await updateRoomPricingMatrix(room.id, {
        hourlyRate,
        weekendHourlyRate,
        cleaningBufferMinutes,
        overrides: parsedOverrides,
      });

      if (!res?.success) {
        setToast({
          type: 'error',
          message: res?.error || 'Không thể lưu bảng giá. Vui lòng thử lại.',
        });
        return;
      }

      setRows((prev) => prev.map((r) => ({ ...r, hasOverride: true })));
      setToast({
        type: 'success',
        message: `Đã lưu bảng giá cho ${room.name} thành công!`,
      });
      router.refresh();
    } catch (err) {
      setToast({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Đã xảy ra lỗi khi lưu bảng giá.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#cba858]/60 bg-[#171310] px-2.5 py-1.5 text-xs font-semibold text-[#cba858] shadow-xs transition-colors hover:bg-[#cba858] hover:text-[#171310] cursor-pointer"
        title={`Mở bảng giá chi tiết của ${room.name}`}
      >
        <TableProperties className="h-3.5 w-3.5" />
        <span>Bảng giá</span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171310]/70 p-4 backdrop-blur-xs text-left"
          role="dialog"
          aria-modal="true"
          aria-label={`Bảng giá — ${room.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#cba858]/50 bg-[#FDFBF7] shadow-2xl">
            {/* Boutique Phòng 501 Dark Espresso + Gold Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#cba858]/35 bg-[#171310] px-6 py-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-[#cba858]" />
                  <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#e8cf8f]/85">
                    23 Residence • Ma trận giá linh hoạt
                  </span>
                </div>
                <h2 className="mt-1 truncate font-heading text-xl font-semibold tracking-wider text-[#cba858]">
                  BẢNG GIÁ — {room.name.toUpperCase()}
                </h2>
                <p className="mt-1 text-xs text-stone-400">
                  Thiết lập giá riêng cho từng gói dịch vụ (T2–T5 &amp; T6–CN),
                  giá giờ lẻ và thời gian dọn phòng.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                disabled={isSaving}
                aria-label="Đóng bảng giá"
                className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form Body */}
            <form
              id={`pricing-matrix-form-${room.id}`}
              onSubmit={handleSubmit}
              className="flex-1 space-y-6 overflow-y-auto p-6"
            >
              {/* Toast / Alert Banner */}
              {toast && (
                <div
                  role="status"
                  className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
                    toast.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {toast.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  )}
                  <span className="flex-1">{toast.message}</span>
                  <button
                    type="button"
                    onClick={() => setToast(null)}
                    className="opacity-60 hover:opacity-100 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Precedence Helper Note */}
              <p className="rounded-lg border border-[#cba858]/35 bg-[#FDFBF7] px-3.5 py-2 text-xs text-[#6f5821]">
                Giá gói riêng lưu trong bảng này luôn được ưu tiên áp dụng thay
                cho các mức giá gói mặc định trên thông tin phòng.
              </p>

              {/* Boutique Matrix Table */}
              <div className="overflow-hidden rounded-xl border border-[#cba858]/40 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#171310] text-left text-[11px] font-semibold uppercase tracking-[0.14em] text-[#cba858]">
                        <th className="px-4 py-3.5">DỊCH VỤ</th>
                        <th className="px-4 py-3.5 text-right">
                          THỨ 2 – THỨ 5
                        </th>
                        <th className="px-4 py-3.5 text-right">
                          THỨ 6 – CHỦ NHẬT
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#cba858]/15">
                      {rows.map((row, idx) => (
                        <tr
                          key={row.comboId}
                          className={
                            idx % 2 === 0 ? 'bg-white' : 'bg-[#FDFBF7]/90'
                          }
                        >
                          <td className="px-4 py-3.5 align-middle">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[#171310]">
                                {row.name}
                              </span>
                              {row.hasOverride ? (
                                <span className="rounded-full border border-[#cba858]/40 bg-[#cba858]/15 px-2 py-0.5 text-[10px] font-semibold text-[#8c6f2b]">
                                  Giá riêng
                                </span>
                              ) : (
                                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-500">
                                  Mặc định
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-xs text-stone-500">
                              {row.subtitle}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <div className="relative ml-auto max-w-[170px]">
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label={`${row.name} — Thứ 2 đến Thứ 5`}
                                value={row.weekdayInput}
                                onChange={(e) =>
                                  handleRowChange(
                                    row.comboId,
                                    'weekdayInput',
                                    e.target.value
                                  )
                                }
                                placeholder="0"
                                required
                                className="w-full rounded-lg border border-stone-200 bg-white py-2 pl-3 pr-8 text-right font-semibold text-[#171310] tabular-nums outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
                              />
                              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-stone-400">
                                ₫
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <div className="relative ml-auto max-w-[170px]">
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label={`${row.name} — Thứ 6 đến Chủ Nhật`}
                                value={row.weekendInput}
                                onChange={(e) =>
                                  handleRowChange(
                                    row.comboId,
                                    'weekendInput',
                                    e.target.value
                                  )
                                }
                                placeholder="0"
                                required
                                className="w-full rounded-lg border border-[#cba858]/45 bg-[#FDFBF7] py-2 pl-3 pr-8 text-right font-semibold text-[#8c6f2b] tabular-nums outline-none transition-all focus:border-[#cba858] focus:bg-white focus:ring-2 focus:ring-[#cba858]/25"
                              />
                              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#a68536]">
                                ₫
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}

                      {rows.length === 0 && (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-4 py-8 text-center text-sm text-stone-500"
                          >
                            Chưa có gói dịch vụ (PricingCombo) nào đang hoạt
                            động. Hãy tạo gói trong mục Cài đặt giá.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Deep Hourly & Buffer Fields */}
              <div className="rounded-xl border border-[#cba858]/30 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center gap-2 border-b border-stone-100 pb-3">
                  <Clock className="h-4 w-4 text-[#cba858]" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#171310]">
                      Giá giờ lẻ &amp; Thời gian dọn phòng riêng
                    </h3>
                    <p className="text-xs text-stone-500">
                      Áp dụng khi khách đặt thêm giờ ngoài combo hoặc cần đệm
                      dọn dẹp riêng cho phòng này.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor={`hourlyRate-${room.id}`}
                      className="mb-1.5 block text-xs font-semibold text-stone-700"
                    >
                      Giá giờ lẻ T2–T5 (VNĐ)
                    </label>
                    <div className="relative">
                      <input
                        id={`hourlyRate-${room.id}`}
                        type="text"
                        inputMode="numeric"
                        value={hourlyRateInput}
                        onChange={(e) =>
                          setHourlyRateInput(
                            sanitizeNumberInput(e.target.value)
                          )
                        }
                        placeholder="Mặc định hệ thống"
                        className="w-full rounded-lg border border-stone-200 bg-[#FDFBF7] py-2 pl-3 pr-7 text-right text-sm font-semibold text-[#171310] tabular-nums outline-none transition-all focus:border-[#cba858] focus:bg-white focus:ring-2 focus:ring-[#cba858]/25"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-stone-400">
                        ₫
                      </span>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`weekendHourlyRate-${room.id}`}
                      className="mb-1.5 block text-xs font-semibold text-stone-700"
                    >
                      Giá giờ lẻ T6–CN (VNĐ)
                    </label>
                    <div className="relative">
                      <input
                        id={`weekendHourlyRate-${room.id}`}
                        type="text"
                        inputMode="numeric"
                        value={weekendHourlyRateInput}
                        onChange={(e) =>
                          setWeekendHourlyRateInput(
                            sanitizeNumberInput(e.target.value)
                          )
                        }
                        placeholder="Mặc định hệ thống"
                        className="w-full rounded-lg border border-[#cba858]/40 bg-[#FDFBF7] py-2 pl-3 pr-7 text-right text-sm font-semibold text-[#8c6f2b] tabular-nums outline-none transition-all focus:border-[#cba858] focus:bg-white focus:ring-2 focus:ring-[#cba858]/25"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#a68536]">
                        ₫
                      </span>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`cleaningBuffer-${room.id}`}
                      className="mb-1.5 block text-xs font-semibold text-stone-700"
                    >
                      Thời gian dọn phòng (phút)
                    </label>
                    <input
                      id={`cleaningBuffer-${room.id}`}
                      type="number"
                      min={0}
                      max={720}
                      step={5}
                      value={cleaningBufferInput}
                      onChange={(e) => setCleaningBufferInput(e.target.value)}
                      placeholder={`Mặc định ${defaultCleaningBufferMinutes}p`}
                      className="w-full rounded-lg border border-stone-200 bg-[#FDFBF7] px-3 py-2 text-right text-sm font-semibold text-[#171310] tabular-nums outline-none transition-all focus:border-[#cba858] focus:bg-white focus:ring-2 focus:ring-[#cba858]/25"
                    />
                    <p className="mt-1 text-[11px] text-stone-500">
                      Để trống = dùng mặc định hệ thống (
                      {defaultCleaningBufferMinutes}p)
                    </p>
                  </div>
                </div>
              </div>
            </form>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 bg-white px-6 py-4">
              <p className="text-xs text-stone-500">
                Giá đêm cơ bản hiện tại:{' '}
                <span className="font-semibold text-[#171310] tabular-nums">
                  {room.price.toLocaleString('vi-VN')} ₫
                </span>
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={isSaving}
                  className="rounded-lg border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  form={`pricing-matrix-form-${room.id}`}
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#171310] px-5 py-2 text-sm font-semibold text-[#cba858] shadow-xs transition-colors hover:bg-[#cba858] hover:text-[#171310] disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      <span>Lưu bảng giá</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export interface RoomRowControlsProps {
  roomId: string;
  roomName: string;
  allowOnlineBooking: boolean;
  bookingCount: number;
  orderedRoomIds: string[];
  index: number;
}

export function RoomRowControls({
  roomId,
  roomName,
  allowOnlineBooking,
  bookingCount,
  orderedRoomIds,
  index,
}: RoomRowControlsProps) {
  const router = useRouter();

  const [prevOnline, setPrevOnline] = useState(allowOnlineBooking);
  const [isOnline, setIsOnline] = useState(allowOnlineBooking);
  if (allowOnlineBooking !== prevOnline) {
    setPrevOnline(allowOnlineBooking);
    setIsOnline(allowOnlineBooking);
  }

  const [busyAction, setBusyAction] = useState<
    'online' | 'duplicate' | 'reorder' | 'delete' | null
  >(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    if (!showDeleteModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && busyAction !== 'delete') {
        setShowDeleteModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDeleteModal, busyAction]);

  const handleToggleOnline = async () => {
    if (busyAction) return;
    const nextValue = !isOnline;
    setIsOnline(nextValue);
    setBusyAction('online');
    setInlineError(null);

    try {
      const res = await toggleRoomOnline(roomId, nextValue);
      if (!res?.success) {
        setIsOnline(!nextValue);
        setInlineError(res?.error || 'Không thể cập nhật trạng thái đặt online.');
      } else {
        router.refresh();
      }
    } catch (err) {
      setIsOnline(!nextValue);
      setInlineError(
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật trạng thái đặt online.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDuplicate = async () => {
    if (busyAction) return;
    setBusyAction('duplicate');
    setInlineError(null);

    try {
      const res = await duplicateRoom(roomId);
      if (!res?.success) {
        setInlineError(res?.error || 'Không thể nhân bản phòng.');
      } else {
        router.refresh();
      }
    } catch (err) {
      setInlineError(
        err instanceof Error ? err.message : 'Không thể nhân bản phòng.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleMove = async (direction: -1 | 1) => {
    if (busyAction) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= orderedRoomIds.length) return;

    const nextIds = [...orderedRoomIds];
    const [moved] = nextIds.splice(index, 1);
    nextIds.splice(targetIdx, 0, moved);

    setBusyAction('reorder');
    setInlineError(null);

    try {
      const res = await reorderRooms(nextIds);
      if (!res?.success) {
        setInlineError(res?.error || 'Không thể sắp xếp lại thứ tự phòng.');
      } else {
        router.refresh();
      }
    } catch (err) {
      setInlineError(
        err instanceof Error
          ? err.message
          : 'Không thể sắp xếp lại thứ tự phòng.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async () => {
    if (busyAction) return;
    setBusyAction('delete');
    setDeleteError(null);

    try {
      const res = await deleteRoom(roomId);
      if (!res?.success) {
        setDeleteError(
          res?.error ||
            'Không thể xóa phòng này. Vui lòng kiểm tra các đơn đặt phòng liên quan.'
        );
      } else {
        setShowDeleteModal(false);
        router.refresh();
      }
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Đã xảy ra lỗi khi xóa phòng.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <>
      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
        {/* Reorder buttons */}
        {orderedRoomIds.length > 1 && (
          <div className="inline-flex items-center rounded-lg border border-stone-200 bg-white">
            <button
              type="button"
              onClick={() => handleMove(-1)}
              disabled={index === 0 || busyAction !== null}
              title="Di chuyển lên"
              aria-label={`Di chuyển ${roomName} lên`}
              className="p-1.5 text-stone-500 transition-colors hover:bg-stone-100 hover:text-[#171310] disabled:opacity-30 cursor-pointer"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleMove(1)}
              disabled={
                index === orderedRoomIds.length - 1 || busyAction !== null
              }
              title="Di chuyển xuống"
              aria-label={`Di chuyển ${roomName} xuống`}
              className="border-l border-stone-200 p-1.5 text-stone-500 transition-colors hover:bg-stone-100 hover:text-[#171310] disabled:opacity-30 cursor-pointer"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Online / Hidden Toggle */}
        <button
          type="button"
          onClick={handleToggleOnline}
          disabled={busyAction !== null}
          title={
            isOnline
              ? 'Đang mở đặt online trên web — nhấn để ẩn'
              : 'Đang ẩn trên web — nhấn để mở đặt online'
          }
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer ${
            isOnline
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              : 'border-stone-200 bg-stone-100 text-stone-600 hover:bg-stone-200'
          }`}
        >
          {busyAction === 'online' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : isOnline ? (
            <Globe className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <EyeOff className="h-3.5 w-3.5 text-stone-500" />
          )}
          <span>{isOnline ? 'Nhận online' : 'Ẩn web'}</span>
        </button>

        {/* Duplicate */}
        <button
          type="button"
          onClick={handleDuplicate}
          disabled={busyAction !== null}
          title={`Nhân bản ${roomName}`}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-[#cba858] hover:bg-[#FDFBF7] hover:text-[#171310] disabled:opacity-50 cursor-pointer"
        >
          {busyAction === 'duplicate' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#cba858]" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-stone-500" />
          )}
          <span>Nhân bản</span>
        </button>

        {/* Safe Delete */}
        <button
          type="button"
          onClick={() => {
            setDeleteError(null);
            setShowDeleteModal(true);
          }}
          disabled={busyAction !== null}
          title={`Xóa an toàn ${roomName}`}
          className="inline-flex items-center gap-1 rounded-lg border border-rose-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Xóa</span>
        </button>
      </div>

      {inlineError && (
        <div className="mt-1.5 flex items-center justify-end gap-1.5 text-xs text-rose-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{inlineError}</span>
        </div>
      )}

      {/* Safe Delete Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171310]/65 p-4 backdrop-blur-xs text-left"
          role="dialog"
          aria-modal="true"
          aria-label={`Xác nhận xóa phòng ${roomName}`}
          onClick={(e) => {
            if (e.target === e.currentTarget && busyAction !== 'delete') {
              setShowDeleteModal(false);
            }
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#cba858]/35 bg-[#FDFBF7] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#cba858]/25 bg-[#171310] px-5 py-4">
              <div className="flex items-center gap-2 text-rose-400">
                <AlertTriangle className="h-4 w-4" />
                <h3 className="font-heading text-base font-semibold tracking-wide text-white">
                  Xác nhận xóa phòng
                </h3>
              </div>
              <button
                type="button"
                disabled={busyAction === 'delete'}
                onClick={() => setShowDeleteModal(false)}
                aria-label="Đóng"
                className="rounded-lg p-1 text-stone-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5">
              <p className="text-sm text-[#171310]">
                Bạn có chắc chắn muốn xóa phòng{' '}
                <span className="font-semibold">{roomName}</span>? Thao tác này
                không thể hoàn tác.
              </p>

              {bookingCount > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  Phòng này hiện có{' '}
                  <strong className="tabular-nums">{bookingCount}</strong> lượt
                  đặt phòng trong lịch sử. Hệ thống sẽ chặn xóa an toàn nếu còn
                  đơn đặt phòng liên quan.
                </div>
              )}

              {deleteError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{deleteError}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-stone-200 bg-white px-5 py-3.5">
              <button
                type="button"
                disabled={busyAction === 'delete'}
                onClick={() => setShowDeleteModal(false)}
                className="rounded-lg border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busyAction === 'delete'}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'delete' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    <span>Xóa phòng</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
