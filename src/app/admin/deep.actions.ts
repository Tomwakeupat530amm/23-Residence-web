'use server';

import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { VIETNAM_OFFSET, parseVietnamDateTime } from '@/lib/booking';
import { getSiteSettings } from '@/lib/settings';

const ALL_REVALIDATE_PATHS = [
  '/',
  '/search',
  '/checkout',
  '/thank-you',
  '/admin',
  '/admin/rooms',
  '/admin/properties',
  '/admin/pricing',
  '/admin/calendar',
  '/admin/settings',
] as const;

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_LOCAL_HM_REGEX = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/;
const DATETIME_LOCAL_HMS_REGEX = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}):(\d{2})$/;
const TIME_HM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function revalidateDeepPaths(paths: readonly string[] = ALL_REVALIDATE_PATHS) {
  revalidatePath('/admin', 'layout');
  for (const path of paths) {
    revalidatePath(path);
  }
}

function getPrismaErrorCode(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : null;
}

function getTrimmedString(formData: FormData, key: string): string {
  const val = formData.get(key);
  return typeof val === 'string' ? val.trim() : '';
}

function getOptionalString(formData: FormData, key: string): string | null {
  const trimmed = getTrimmedString(formData, key);
  if (!trimmed || trimmed.toUpperCase() === 'ALL') return null;
  return trimmed;
}

function getOptionalPlainString(
  formData: FormData,
  key: string
): string | null {
  const trimmed = getTrimmedString(formData, key);
  return trimmed || null;
}

function parseOptionalNumber(
  formData: FormData,
  key: string
): { value: number | null; invalid: boolean } {
  const raw = getTrimmedString(formData, key);
  if (!raw) return { value: null, invalid: false };
  const num = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(num)) return { value: null, invalid: true };
  return { value: num, invalid: false };
}

function parseOptionalInt(
  formData: FormData,
  key: string
): { value: number | null; invalid: boolean } {
  const raw = getTrimmedString(formData, key);
  if (!raw) return { value: null, invalid: false };
  const num = Number(raw.replace(/,/g, ''));
  if (!Number.isInteger(num)) return { value: null, invalid: true };
  return { value: num, invalid: false };
}

function parseBooleanField(
  formData: FormData,
  key: string,
  defaultValue: boolean
): boolean {
  if (!formData.has(key)) return defaultValue;
  const values = formData
    .getAll(key)
    .map((v) => (typeof v === 'string' ? v.trim().toLowerCase() : ''));
  if (values.length === 0) return defaultValue;
  const last = values[values.length - 1];
  if (last === 'true' || last === 'on' || last === '1' || last === 'yes') {
    return true;
  }
  if (last === 'false' || last === 'off' || last === '0' || last === 'no' || last === '') {
    return false;
  }
  return defaultValue;
}

function parseDayIntArray(
  formData: FormData,
  key: string
): { value: number[]; invalid: boolean } {
  const rawEntries = formData
    .getAll(key)
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim());

  if (rawEntries.length === 0) {
    return { value: [], invalid: false };
  }

  let tokens: string[] = [];
  if (rawEntries.length === 1) {
    const single = rawEntries[0];
    if (!single) {
      return { value: [], invalid: false };
    }
    if (single.startsWith('[')) {
      try {
        const parsed = JSON.parse(single);
        if (!Array.isArray(parsed)) {
          return { value: [], invalid: true };
        }
        tokens = parsed.map((item) => String(item).trim());
      } catch {
        return { value: [], invalid: true };
      }
    } else {
      tokens = single
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    }
  } else {
    tokens = rawEntries
      .flatMap((entry) => entry.split(','))
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  const result: number[] = [];
  const seen = new Set<number>();
  for (const token of tokens) {
    const n = Number(token);
    if (!Number.isInteger(n) || n < 0 || n > 6) {
      return { value: [], invalid: true };
    }
    if (!seen.has(n)) {
      seen.add(n);
      result.push(n);
    }
  }
  return { value: result, invalid: false };
}

function parseVietnamOrIsoDateTime(
  raw: string,
  endOfDayIfDateOnly: boolean = false
): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (DATE_ONLY_REGEX.test(trimmed)) {
    try {
      if (endOfDayIfDateOnly) {
        // Validate calendar date first via parseVietnamDateTime
        parseVietnamDateTime(trimmed, '00:00');
        return new Date(`${trimmed}T23:59:59.999${VIETNAM_OFFSET}`);
      }
      return parseVietnamDateTime(trimmed, '00:00');
    } catch {
      return null;
    }
  }

  const hmMatch = DATETIME_LOCAL_HM_REGEX.exec(trimmed);
  if (hmMatch) {
    try {
      return parseVietnamDateTime(hmMatch[1], hmMatch[2]);
    } catch {
      return null;
    }
  }

  const hmsMatch = DATETIME_LOCAL_HMS_REGEX.exec(trimmed);
  if (hmsMatch) {
    try {
      parseVietnamDateTime(hmsMatch[1], hmsMatch[2]);
      const sec = Number(hmsMatch[3]);
      if (!Number.isInteger(sec) || sec < 0 || sec > 59) return null;
      const dt = new Date(`${trimmed}${VIETNAM_OFFSET}`);
      return Number.isNaN(dt.getTime()) ? null : dt;
    } catch {
      return null;
    }
  }

  const dt = new Date(trimmed);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export async function deleteProperty(
  propertyId: string
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const id = propertyId?.trim();
  if (!id) {
    return { success: false, error: 'Thiếu mã cơ sở cần xóa.' };
  }

  try {
    const property = await prisma.property.findUnique({
      where: { id },
      select: { id: true, name: true },
    });

    if (!property) {
      return { success: false, error: 'Không tìm thấy cơ sở.' };
    }

    const result = await prisma.$transaction(async (tx) => {
      const bookingCount = await tx.booking.count({
        where: { room: { propertyId: id } },
      });

      if (bookingCount > 0) {
        return {
          blocked: true as const,
          bookingCount,
        };
      }

      await tx.room.deleteMany({ where: { propertyId: id } });
      await tx.property.delete({ where: { id } });
      return { blocked: false as const, bookingCount: 0 };
    });

    if (result.blocked) {
      return {
        success: false,
        error: `Không thể xóa cơ sở "${property.name}" vì đã có ${result.bookingCount} lịch sử đặt phòng. Vui lòng chuyển trạng thái cơ sở sang INACTIVE thay vì xóa.`,
      };
    }

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/properties',
      '/admin/rooms',
      '/admin/pricing',
      '/admin/calendar',
    ]);
    return { success: true };
  } catch (error) {
    console.error('Error deleting property:', error);
    return {
      success: false,
      error: 'Không thể xóa cơ sở. Vui lòng thử lại.',
    };
  }
}

export async function deleteRoom(
  roomId: string
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const id = roomId?.trim();
  if (!id) {
    return { success: false, error: 'Thiếu mã phòng cần xóa.' };
  }

  try {
    const room = await prisma.room.findUnique({
      where: { id },
      select: { id: true, name: true },
    });

    if (!room) {
      return { success: false, error: 'Không tìm thấy phòng.' };
    }

    const result = await prisma.$transaction(async (tx) => {
      const bookingCount = await tx.booking.count({
        where: { roomId: id },
      });

      if (bookingCount > 0) {
        return { blocked: true as const, bookingCount };
      }

      await tx.room.delete({ where: { id } });
      return { blocked: false as const, bookingCount: 0 };
    });

    if (result.blocked) {
      return {
        success: false,
        error: `Không thể xóa phòng "${room.name}" vì đã có ${result.bookingCount} lịch sử đặt phòng. Vui lòng chuyển trạng thái sang MAINTENANCE hoặc tắt đặt phòng trực tuyến thay vì xóa.`,
      };
    }

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/rooms',
      '/admin/properties',
      '/admin/pricing',
      '/admin/calendar',
    ]);
    return { success: true };
  } catch (error) {
    console.error('Error deleting room:', error);
    return {
      success: false,
      error: 'Không thể xóa phòng. Vui lòng thử lại.',
    };
  }
}

export async function duplicateRoom(
  roomId: string
): Promise<{ success: boolean; newRoomId?: string; error?: string }> {
  await requireAdmin();

  const id = roomId?.trim();
  if (!id) {
    return { success: false, error: 'Thiếu mã phòng cần nhân bản.' };
  }

  try {
    const sourceRoom = await prisma.room.findUnique({
      where: { id },
      include: { comboOverrides: true },
    });

    if (!sourceRoom) {
      return { success: false, error: 'Không tìm thấy phòng để nhân bản.' };
    }

    const createdRoom = await prisma.$transaction(async (tx) => {
      const cloned = await tx.room.create({
        data: {
          propertyId: sourceRoom.propertyId,
          name: `${sourceRoom.name} (Bản sao)`,
          nameEn: sourceRoom.nameEn ? `${sourceRoom.nameEn} (Copy)` : null,
          description: sourceRoom.description,
          descriptionEn: sourceRoom.descriptionEn,
          price: sourceRoom.price,
          capacity: sourceRoom.capacity,
          images: [...sourceRoom.images],
          status: 'AVAILABLE',
          roomType: sourceRoom.roomType,
          price2h: sourceRoom.price2h,
          price4h: sourceRoom.price4h,
          priceDaytime: sourceRoom.priceDaytime,
          priceOvernight: sourceRoom.priceOvernight,
          area: sourceRoom.area,
          bedType: sourceRoom.bedType,
          bedTypeEn: sourceRoom.bedTypeEn,
          amenities:
            sourceRoom.amenities === null
              ? Prisma.JsonNull
              : (sourceRoom.amenities as Prisma.InputJsonValue),
          weekendMultiplier: sourceRoom.weekendMultiplier,
          hourlyRate: sourceRoom.hourlyRate,
          weekendHourlyRate: sourceRoom.weekendHourlyRate,
          sortOrder: sourceRoom.sortOrder + 1,
          allowOnlineBooking: sourceRoom.allowOnlineBooking,
          cleaningBufferMinutes: sourceRoom.cleaningBufferMinutes,
        },
        select: { id: true },
      });

      if (sourceRoom.comboOverrides.length > 0) {
        await tx.roomPricingOverride.createMany({
          data: sourceRoom.comboOverrides.map((ov) => ({
            roomId: cloned.id,
            comboId: ov.comboId,
            weekdayPrice: ov.weekdayPrice,
            weekendPrice: ov.weekendPrice,
          })),
        });
      }

      return cloned;
    });

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/rooms',
      '/admin/properties',
      '/admin/pricing',
      '/admin/calendar',
    ]);
    return { success: true, newRoomId: createdRoom.id };
  } catch (error) {
    console.error('Error duplicating room:', error);
    return {
      success: false,
      error: 'Không thể nhân bản phòng. Vui lòng thử lại.',
    };
  }
}

export async function reorderRooms(
  orderedIds: string[]
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  if (!Array.isArray(orderedIds)) {
    return { success: false, error: 'Danh sách sắp xếp phòng không hợp lệ.' };
  }

  const cleanIds = Array.from(
    new Set(
      orderedIds
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter((id) => id.length > 0)
    )
  );

  if (cleanIds.length === 0) {
    return { success: true };
  }

  try {
    await prisma.$transaction(
      cleanIds.map((id, index) =>
        prisma.room.update({
          where: { id },
          data: { sortOrder: index },
        })
      )
    );

    revalidateDeepPaths([
      '/',
      '/search',
      '/admin',
      '/admin/rooms',
      '/admin/pricing',
      '/admin/calendar',
    ]);
    return { success: true };
  } catch (error) {
    console.error('Error reordering rooms:', error);
    return {
      success: false,
      error: 'Không thể cập nhật thứ tự phòng. Vui lòng thử lại.',
    };
  }
}

export async function toggleRoomOnline(
  roomId: string,
  allowOnlineBooking: boolean
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const id = roomId?.trim();
  if (!id) {
    return { success: false, error: 'Thiếu mã phòng.' };
  }

  try {
    await prisma.room.update({
      where: { id },
      data: { allowOnlineBooking: Boolean(allowOnlineBooking) },
    });

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/rooms',
      '/admin/calendar',
    ]);
    return { success: true };
  } catch (error) {
    if (getPrismaErrorCode(error) === 'P2025') {
      return { success: false, error: 'Không tìm thấy phòng.' };
    }
    console.error('Error toggling room online booking:', error);
    return {
      success: false,
      error: 'Không thể cập nhật trạng thái đặt trực tuyến.',
    };
  }
}

export async function updateRoomPricingMatrix(
  roomId: string,
  payload: {
    hourlyRate?: number | null;
    weekendHourlyRate?: number | null;
    cleaningBufferMinutes?: number | null;
    overrides: {
      comboId: string;
      weekdayPrice: number;
      weekendPrice: number;
    }[];
  }
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const id = roomId?.trim();
  if (!id) {
    return { success: false, error: 'Thiếu mã phòng.' };
  }

  if (!payload || !Array.isArray(payload.overrides)) {
    return { success: false, error: 'Dữ liệu bảng giá không hợp lệ.' };
  }

  if (
    payload.hourlyRate !== undefined &&
    payload.hourlyRate !== null &&
    (!Number.isFinite(payload.hourlyRate) || payload.hourlyRate < 0)
  ) {
    return { success: false, error: 'Giá theo giờ ngày thường không hợp lệ.' };
  }

  if (
    payload.weekendHourlyRate !== undefined &&
    payload.weekendHourlyRate !== null &&
    (!Number.isFinite(payload.weekendHourlyRate) ||
      payload.weekendHourlyRate < 0)
  ) {
    return { success: false, error: 'Giá theo giờ cuối tuần không hợp lệ.' };
  }

  if (
    payload.cleaningBufferMinutes !== undefined &&
    payload.cleaningBufferMinutes !== null &&
    (!Number.isInteger(payload.cleaningBufferMinutes) ||
      payload.cleaningBufferMinutes < 0 ||
      payload.cleaningBufferMinutes > 240)
  ) {
    return {
      success: false,
      error: 'Thời gian dọn phòng phải là số nguyên từ 0 đến 240 phút.',
    };
  }

  for (const ov of payload.overrides) {
    if (!ov || typeof ov.comboId !== 'string' || !ov.comboId.trim()) {
      return { success: false, error: 'Thiếu mã combo trong bảng giá.' };
    }
    if (
      !Number.isFinite(ov.weekdayPrice) ||
      ov.weekdayPrice < 0 ||
      !Number.isFinite(ov.weekendPrice) ||
      ov.weekendPrice < 0
    ) {
      return {
        success: false,
        error: 'Giá combo ngày thường và cuối tuần phải là số không âm.',
      };
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      const roomUpdate: {
        hourlyRate?: number | null;
        weekendHourlyRate?: number | null;
        cleaningBufferMinutes?: number | null;
      } = {};

      if (payload.hourlyRate !== undefined) {
        roomUpdate.hourlyRate = payload.hourlyRate;
      }
      if (payload.weekendHourlyRate !== undefined) {
        roomUpdate.weekendHourlyRate = payload.weekendHourlyRate;
      }
      if (payload.cleaningBufferMinutes !== undefined) {
        roomUpdate.cleaningBufferMinutes = payload.cleaningBufferMinutes;
      }

      if (Object.keys(roomUpdate).length > 0) {
        await tx.room.update({
          where: { id },
          data: roomUpdate,
        });
      } else {
        const exists = await tx.room.findUnique({
          where: { id },
          select: { id: true },
        });
        if (!exists) {
          throw new Error('ROOM_NOT_FOUND');
        }
      }

      for (const ov of payload.overrides) {
        const comboId = ov.comboId.trim();
        await tx.roomPricingOverride.upsert({
          where: {
            roomId_comboId: { roomId: id, comboId },
          },
          create: {
            roomId: id,
            comboId,
            weekdayPrice: ov.weekdayPrice,
            weekendPrice: ov.weekendPrice,
          },
          update: {
            weekdayPrice: ov.weekdayPrice,
            weekendPrice: ov.weekendPrice,
          },
        });
      }
    });

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/rooms',
      '/admin/pricing',
    ]);
    return { success: true };
  } catch (error) {
    if (
      (error instanceof Error && error.message === 'ROOM_NOT_FOUND') ||
      getPrismaErrorCode(error) === 'P2025'
    ) {
      return { success: false, error: 'Không tìm thấy phòng.' };
    }
    if (getPrismaErrorCode(error) === 'P2003') {
      return { success: false, error: 'Một trong các gói combo không tồn tại.' };
    }
    console.error('Error updating room pricing matrix:', error);
    return {
      success: false,
      error: 'Không thể lưu bảng giá phòng. Vui lòng thử lại.',
    };
  }
}

function parseComboPayload(
  formData: FormData,
  existing?: {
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
):
  | {
      ok: true;
      data: {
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
      };
    }
  | { ok: false; error: string } {
  const rawCode = formData.has('code')
    ? getTrimmedString(formData, 'code').toUpperCase().replace(/\s+/g, '_')
    : existing?.code ?? '';

  if (!rawCode) {
    return { ok: false, error: 'Vui lòng nhập mã gói combo.' };
  }

  const name = formData.has('name')
    ? getTrimmedString(formData, 'name')
    : existing?.name ?? '';

  if (!name) {
    return { ok: false, error: 'Vui lòng nhập tên gói combo.' };
  }

  const nameEn = formData.has('nameEn')
    ? getOptionalPlainString(formData, 'nameEn')
    : existing?.nameEn ?? null;

  const kind = formData.has('kind')
    ? getTrimmedString(formData, 'kind') || 'FIXED_DURATION'
    : existing?.kind ?? 'FIXED_DURATION';

  if (kind !== 'FIXED_DURATION' && kind !== 'FIXED_WINDOW') {
    return {
      ok: false,
      error: 'Loại combo phải là FIXED_DURATION hoặc FIXED_WINDOW.',
    };
  }

  let durationMinutes = existing?.durationMinutes ?? null;
  if (formData.has('durationMinutes')) {
    const parsed = parseOptionalInt(formData, 'durationMinutes');
    if (parsed.invalid) {
      return { ok: false, error: 'Thời lượng combo (phút) không hợp lệ.' };
    }
    durationMinutes = parsed.value;
  }

  let startTime = existing?.startTime ?? null;
  if (formData.has('startTime')) {
    startTime = getOptionalPlainString(formData, 'startTime');
  }

  let endTime = existing?.endTime ?? null;
  if (formData.has('endTime')) {
    endTime = getOptionalPlainString(formData, 'endTime');
  }

  if (kind === 'FIXED_DURATION') {
    if (!durationMinutes || durationMinutes <= 0) {
      return {
        ok: false,
        error: 'Combo theo thời lượng phải có số phút lớn hơn 0.',
      };
    }
    startTime = null;
    endTime = null;
  } else {
    if (!startTime || !TIME_HM_REGEX.test(startTime)) {
      return {
        ok: false,
        error: 'Giờ bắt đầu khung cố định phải đúng định dạng HH:mm.',
      };
    }
    if (!endTime || !TIME_HM_REGEX.test(endTime)) {
      return {
        ok: false,
        error: 'Giờ kết thúc khung cố định phải đúng định dạng HH:mm.',
      };
    }
    durationMinutes = null;
  }

  const crossDay =
    kind === 'FIXED_WINDOW'
      ? formData.has('crossDay')
        ? parseBooleanField(formData, 'crossDay', false)
        : formData.has('kind') || formData.has('startTime')
          ? false
          : existing?.crossDay ?? false
      : false;

  let defaultWeekdayPrice = existing?.defaultWeekdayPrice ?? null;
  if (formData.has('defaultWeekdayPrice')) {
    const parsed = parseOptionalNumber(formData, 'defaultWeekdayPrice');
    if (parsed.invalid || (parsed.value !== null && parsed.value < 0)) {
      return { ok: false, error: 'Giá mặc định ngày thường không hợp lệ.' };
    }
    defaultWeekdayPrice = parsed.value;
  }

  let defaultWeekendPrice = existing?.defaultWeekendPrice ?? null;
  if (formData.has('defaultWeekendPrice')) {
    const parsed = parseOptionalNumber(formData, 'defaultWeekendPrice');
    if (parsed.invalid || (parsed.value !== null && parsed.value < 0)) {
      return { ok: false, error: 'Giá mặc định cuối tuần không hợp lệ.' };
    }
    defaultWeekendPrice = parsed.value;
  }

  let weekdayMultiplier = existing?.weekdayMultiplier ?? null;
  if (formData.has('weekdayMultiplier')) {
    const parsed = parseOptionalNumber(formData, 'weekdayMultiplier');
    if (parsed.invalid || (parsed.value !== null && parsed.value <= 0)) {
      return { ok: false, error: 'Hệ số ngày thường phải lớn hơn 0.' };
    }
    weekdayMultiplier = parsed.value;
  }

  let weekendMultiplier = existing?.weekendMultiplier ?? null;
  if (formData.has('weekendMultiplier')) {
    const parsed = parseOptionalNumber(formData, 'weekendMultiplier');
    if (parsed.invalid || (parsed.value !== null && parsed.value <= 0)) {
      return { ok: false, error: 'Hệ số cuối tuần phải lớn hơn 0.' };
    }
    weekendMultiplier = parsed.value;
  }

  const propertyId = formData.has('propertyId')
    ? getOptionalString(formData, 'propertyId')
    : existing?.propertyId ?? null;
  const roomType = formData.has('roomType')
    ? getOptionalString(formData, 'roomType')
    : existing?.roomType ?? null;
  const roomId = formData.has('roomId')
    ? getOptionalString(formData, 'roomId')
    : existing?.roomId ?? null;

  let dayMask = existing?.dayMask ?? [];
  if (formData.has('dayMask')) {
    const parsedMask = parseDayIntArray(formData, 'dayMask');
    if (parsedMask.invalid) {
      return {
        ok: false,
        error: 'Danh sách ngày áp dụng (dayMask) phải gồm các số nguyên từ 0 đến 6.',
      };
    }
    dayMask = parsedMask.value;
  }

  const allowCombine = formData.has('allowCombine')
    ? parseBooleanField(formData, 'allowCombine', true)
    : existing?.allowCombine ?? true;

  const isActive = formData.has('isActive')
    ? parseBooleanField(formData, 'isActive', true)
    : existing?.isActive ?? true;

  let sortOrder = existing?.sortOrder ?? 0;
  if (formData.has('sortOrder')) {
    const parsed = parseOptionalInt(formData, 'sortOrder');
    if (parsed.invalid) {
      return { ok: false, error: 'Thứ tự hiển thị (sortOrder) không hợp lệ.' };
    }
    sortOrder = parsed.value ?? 0;
  }

  return {
    ok: true,
    data: {
      code: rawCode,
      name,
      nameEn,
      kind,
      durationMinutes,
      startTime,
      endTime,
      crossDay,
      weekdayMultiplier,
      weekendMultiplier,
      defaultWeekdayPrice,
      defaultWeekendPrice,
      propertyId,
      roomType,
      roomId,
      dayMask,
      allowCombine,
      isActive,
      sortOrder,
    },
  };
}

export async function createCombo(
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const parsed = parseComboPayload(formData);
  if (!parsed.ok) {
    return { success: false, error: parsed.error };
  }

  try {
    await prisma.pricingCombo.create({
      data: parsed.data,
    });

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/pricing',
      '/admin/rooms',
    ]);
    return { success: true };
  } catch (error) {
    if (getPrismaErrorCode(error) === 'P2002') {
      return {
        success: false,
        error: `Mã combo "${parsed.data.code}" đã tồn tại.`,
      };
    }
    console.error('Error creating combo:', error);
    return {
      success: false,
      error: 'Không thể tạo gói combo. Vui lòng thử lại.',
    };
  }
}

export async function updateCombo(
  id: string,
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const comboId = id?.trim();
  if (!comboId) {
    return { success: false, error: 'Thiếu mã gói combo cần cập nhật.' };
  }

  try {
    const existing = await prisma.pricingCombo.findUnique({
      where: { id: comboId },
    });

    if (!existing) {
      return { success: false, error: 'Không tìm thấy gói combo.' };
    }

    const parsed = parseComboPayload(formData, existing);
    if (!parsed.ok) {
      return { success: false, error: parsed.error };
    }

    await prisma.pricingCombo.update({
      where: { id: comboId },
      data: parsed.data,
    });

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/pricing',
      '/admin/rooms',
    ]);
    return { success: true };
  } catch (error) {
    if (getPrismaErrorCode(error) === 'P2002') {
      return { success: false, error: 'Mã combo đã được sử dụng bởi gói khác.' };
    }
    console.error('Error updating combo:', error);
    return {
      success: false,
      error: 'Không thể cập nhật gói combo. Vui lòng thử lại.',
    };
  }
}

export async function deleteCombo(
  id: string
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const comboId = id?.trim();
  if (!comboId) {
    return { success: false, error: 'Thiếu mã gói combo cần xóa.' };
  }

  try {
    await prisma.pricingCombo.delete({
      where: { id: comboId },
    });

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/pricing',
      '/admin/rooms',
    ]);
    return { success: true };
  } catch (error) {
    if (getPrismaErrorCode(error) === 'P2025') {
      return { success: false, error: 'Không tìm thấy gói combo.' };
    }
    console.error('Error deleting combo:', error);
    return {
      success: false,
      error: 'Không thể xóa gói combo. Vui lòng thử lại.',
    };
  }
}

export async function toggleComboActive(
  id: string,
  isActive: boolean
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const comboId = id?.trim();
  if (!comboId) {
    return { success: false, error: 'Thiếu mã gói combo.' };
  }

  try {
    await prisma.pricingCombo.update({
      where: { id: comboId },
      data: { isActive: Boolean(isActive) },
    });

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/pricing',
      '/admin/rooms',
    ]);
    return { success: true };
  } catch (error) {
    if (getPrismaErrorCode(error) === 'P2025') {
      return { success: false, error: 'Không tìm thấy gói combo.' };
    }
    console.error('Error toggling combo active state:', error);
    return {
      success: false,
      error: 'Không thể cập nhật trạng thái gói combo.',
    };
  }
}

export async function createSpecialDateRule(
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const name = getTrimmedString(formData, 'name');
  const startRaw = getTrimmedString(formData, 'startDate');
  const endRaw = getTrimmedString(formData, 'endDate');

  if (!name || !startRaw || !endRaw) {
    return {
      success: false,
      error: 'Vui lòng nhập đầy đủ tên dịp lễ, ngày bắt đầu và ngày kết thúc.',
    };
  }

  const startDate = parseVietnamOrIsoDateTime(startRaw, false);
  const endDate = parseVietnamOrIsoDateTime(endRaw, true);

  if (!startDate || !endDate) {
    return {
      success: false,
      error: 'Định dạng ngày bắt đầu hoặc kết thúc không hợp lệ.',
    };
  }

  if (endDate.getTime() < startDate.getTime()) {
    return {
      success: false,
      error: 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.',
    };
  }

  const multParsed = parseOptionalNumber(formData, 'multiplier');
  if (
    multParsed.invalid ||
    (multParsed.value !== null &&
      (multParsed.value <= 0 || multParsed.value > 10))
  ) {
    return {
      success: false,
      error: 'Hệ số giá dịp lễ phải nằm trong khoảng (0, 10].',
    };
  }

  const fixedParsed = parseOptionalNumber(formData, 'fixedOverridePrice');
  if (
    fixedParsed.invalid ||
    (fixedParsed.value !== null && fixedParsed.value < 0)
  ) {
    return {
      success: false,
      error: 'Giá cố định áp dụng cho dịp lễ không hợp lệ.',
    };
  }

  const propertyId = getOptionalString(formData, 'propertyId');
  const roomType = getOptionalString(formData, 'roomType');
  const roomId = getOptionalString(formData, 'roomId');
  const isActive = parseBooleanField(formData, 'isActive', true);

  try {
    await prisma.specialDateRule.create({
      data: {
        name,
        startDate,
        endDate,
        multiplier: multParsed.value ?? 1.0,
        fixedOverridePrice: fixedParsed.value,
        propertyId,
        roomType,
        roomId,
        isActive,
      },
    });

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/pricing',
    ]);
    return { success: true };
  } catch (error) {
    console.error('Error creating special date rule:', error);
    return {
      success: false,
      error: 'Không thể tạo quy tắc ngày đặc biệt. Vui lòng thử lại.',
    };
  }
}

export async function deleteSpecialDateRule(
  id: string
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const ruleId = id?.trim();
  if (!ruleId) {
    return { success: false, error: 'Thiếu mã quy tắc cần xóa.' };
  }

  try {
    await prisma.specialDateRule.delete({
      where: { id: ruleId },
    });

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/pricing',
    ]);
    return { success: true };
  } catch (error) {
    if (getPrismaErrorCode(error) === 'P2025') {
      return { success: false, error: 'Không tìm thấy quy tắc ngày đặc biệt.' };
    }
    console.error('Error deleting special date rule:', error);
    return {
      success: false,
      error: 'Không thể xóa quy tắc ngày đặc biệt. Vui lòng thử lại.',
    };
  }
}

export async function createRoomBlock(
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const roomId = getTrimmedString(formData, 'roomId');
  const startRaw = getTrimmedString(formData, 'startAt');
  const endRaw = getTrimmedString(formData, 'endAt');
  const reason = getOptionalPlainString(formData, 'reason');

  if (!roomId || !startRaw || !endRaw) {
    return {
      success: false,
      error: 'Vui lòng chọn phòng và nhập đầy đủ thời gian bắt đầu, kết thúc.',
    };
  }

  const startAt = parseVietnamOrIsoDateTime(startRaw, false);
  const endAt = parseVietnamOrIsoDateTime(endRaw, true);

  if (!startAt || !endAt) {
    return {
      success: false,
      error: 'Định dạng thời gian chặn lịch không hợp lệ.',
    };
  }

  if (endAt.getTime() <= startAt.getTime()) {
    return {
      success: false,
      error: 'Thời gian kết thúc phải sau thời gian bắt đầu.',
    };
  }

  try {
    const room = await prisma.room.findUnique({
      where: { id: roomId },
      select: { id: true },
    });

    if (!room) {
      return { success: false, error: 'Không tìm thấy phòng.' };
    }

    await prisma.roomBlock.create({
      data: {
        roomId,
        startAt,
        endAt,
        reason,
      },
    });

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/calendar',
      '/admin/rooms',
    ]);
    return { success: true };
  } catch (error) {
    console.error('Error creating room block:', error);
    return {
      success: false,
      error: 'Không thể tạo lịch chặn phòng. Vui lòng thử lại.',
    };
  }
}

export async function deleteRoomBlock(
  id: string
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const blockId = id?.trim();
  if (!blockId) {
    return { success: false, error: 'Thiếu mã lịch chặn cần xóa.' };
  }

  try {
    await prisma.roomBlock.delete({
      where: { id: blockId },
    });

    revalidateDeepPaths([
      '/',
      '/search',
      '/checkout',
      '/admin',
      '/admin/calendar',
      '/admin/rooms',
    ]);
    return { success: true };
  } catch (error) {
    if (getPrismaErrorCode(error) === 'P2025') {
      return { success: false, error: 'Không tìm thấy lịch chặn phòng.' };
    }
    console.error('Error deleting room block:', error);
    return {
      success: false,
      error: 'Không thể xóa lịch chặn phòng. Vui lòng thử lại.',
    };
  }
}

export async function updateSiteSettings(
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  await requireAdmin();

  const current = await getSiteSettings();

  const hotline = formData.has('hotline')
    ? getTrimmedString(formData, 'hotline') || current.hotline
    : current.hotline;
  const zaloPhone = formData.has('zaloPhone')
    ? getTrimmedString(formData, 'zaloPhone') || current.zaloPhone
    : current.zaloPhone;
  const email = formData.has('email')
    ? getTrimmedString(formData, 'email') || current.email
    : current.email;
  const address = formData.has('address')
    ? getTrimmedString(formData, 'address') || current.address
    : current.address;

  const facebookUrl = formData.has('facebookUrl')
    ? getOptionalPlainString(formData, 'facebookUrl')
    : current.facebookUrl;
  const tiktokUrl = formData.has('tiktokUrl')
    ? getOptionalPlainString(formData, 'tiktokUrl')
    : current.tiktokUrl;
  const instagramUrl = formData.has('instagramUrl')
    ? getOptionalPlainString(formData, 'instagramUrl')
    : current.instagramUrl;
  if (instagramUrl) {
    if (!/^https?:\/\//i.test(instagramUrl)) {
      return {
        success: false,
        error: 'Link Instagram nhận bill phải bắt đầu bằng https:// hoặc http://.',
      };
    }
    try {
      new URL(instagramUrl);
    } catch {
      return {
        success: false,
        error: 'Link Instagram nhận bill không đúng định dạng URL.',
      };
    }
  }

  const customQrUrl = formData.has('customQrUrl')
    ? getOptionalPlainString(formData, 'customQrUrl')
    : current.customQrUrl;
  if (customQrUrl) {
    const isHttpUrl = /^https?:\/\//i.test(customQrUrl);
    const isLocalImage = customQrUrl.startsWith('/images/');
    if (!isHttpUrl && !isLocalImage) {
      return {
        success: false,
        error:
          'Ảnh QR thanh toán tĩnh phải bắt đầu bằng https://, http:// hoặc /images/.',
      };
    }
    if (isHttpUrl) {
      try {
        new URL(customQrUrl);
      } catch {
        return {
          success: false,
          error: 'Đường dẫn ảnh QR thanh toán tĩnh không đúng định dạng URL.',
        };
      }
    }
  }

  const mapEmbedUrl = formData.has('mapEmbedUrl')
    ? getOptionalPlainString(formData, 'mapEmbedUrl')
    : current.mapEmbedUrl;

  const vietqrBankId = formData.has('vietqrBankId')
    ? getOptionalPlainString(formData, 'vietqrBankId')
    : current.vietqrBankId;
  const vietqrAccountNo = formData.has('vietqrAccountNo')
    ? getOptionalPlainString(formData, 'vietqrAccountNo')
    : current.vietqrAccountNo;
  const vietqrAccountName = formData.has('vietqrAccountName')
    ? getOptionalPlainString(formData, 'vietqrAccountName')
    : current.vietqrAccountName;

  const cancellationPolicy = formData.has('cancellationPolicy')
    ? getOptionalPlainString(formData, 'cancellationPolicy')
    : current.cancellationPolicy;
  const cancellationPolicyEn = formData.has('cancellationPolicyEn')
    ? getOptionalPlainString(formData, 'cancellationPolicyEn')
    : current.cancellationPolicyEn;

  let slotStepMinutes = current.slotStepMinutes;
  if (formData.has('slotStepMinutes')) {
    const parsed = parseOptionalInt(formData, 'slotStepMinutes');
    if (
      parsed.invalid ||
      (parsed.value !== 30 && parsed.value !== 60)
    ) {
      return {
        success: false,
        error: 'Bước khung giờ (slotStepMinutes) chỉ chấp nhận 30 hoặc 60 phút.',
      };
    }
    slotStepMinutes = parsed.value;
  }

  let cleaningBufferMinutes = current.cleaningBufferMinutes;
  if (formData.has('cleaningBufferMinutes')) {
    const parsed = parseOptionalInt(formData, 'cleaningBufferMinutes');
    if (
      parsed.invalid ||
      parsed.value === null ||
      parsed.value < 0 ||
      parsed.value > 240
    ) {
      return {
        success: false,
        error: 'Thời gian dọn phòng mặc định phải là số nguyên từ 0 đến 240 phút.',
      };
    }
    cleaningBufferMinutes = parsed.value;
  }

  let holdMinutes = current.holdMinutes;
  if (formData.has('holdMinutes')) {
    const parsed = parseOptionalInt(formData, 'holdMinutes');
    if (
      parsed.invalid ||
      parsed.value === null ||
      parsed.value < 5 ||
      parsed.value > 240
    ) {
      return {
        success: false,
        error: 'Thời gian giữ chỗ (holdMinutes) phải là số nguyên từ 5 đến 240 phút.',
      };
    }
    holdMinutes = parsed.value;
  }

  let weekendDays = current.weekendDays;
  if (formData.has('weekendDays')) {
    const parsed = parseDayIntArray(formData, 'weekendDays');
    if (parsed.invalid) {
      return {
        success: false,
        error: 'Ngày cuối tuần (weekendDays) phải là danh sách số nguyên từ 0 đến 6.',
      };
    }
    weekendDays = parsed.value;
  }

  let hourlyOvertimeRate = current.hourlyOvertimeRate;
  if (formData.has('hourlyOvertimeRate')) {
    const parsed = parseOptionalNumber(formData, 'hourlyOvertimeRate');
    if (
      parsed.invalid ||
      parsed.value === null ||
      parsed.value <= 0 ||
      parsed.value > 5
    ) {
      return {
        success: false,
        error: 'Tỉ lệ giờ phụ trội (hourlyOvertimeRate) phải lớn hơn 0 và nhỏ hơn hoặc bằng 5.',
      };
    }
    hourlyOvertimeRate = parsed.value;
  }

  let extraHourPrice =
    typeof current.extraHourPrice === 'number' &&
    Number.isFinite(current.extraHourPrice) &&
    current.extraHourPrice > 0
      ? current.extraHourPrice
      : 80000;
  if (formData.has('extraHourPrice')) {
    const rawExtraHourPrice = getTrimmedString(formData, 'extraHourPrice');
    if (!rawExtraHourPrice) {
      extraHourPrice = 80000;
    } else {
      const parsed = parseOptionalNumber(formData, 'extraHourPrice');
      if (
        parsed.invalid ||
        parsed.value === null ||
        !Number.isFinite(parsed.value) ||
        parsed.value <= 0
      ) {
        return {
          success: false,
          error: 'Giá giờ thêm cố định phải là số dương hợp lệ (VNĐ/giờ).',
        };
      }
      extraHourPrice = Math.round(parsed.value);
    }
  }

  const currentWithLos = current as typeof current & {
    losDiscount3NightsPct?: number;
    losDiscount7NightsPct?: number;
  };

  let losDiscount3NightsPct =
    typeof currentWithLos.losDiscount3NightsPct === 'number' &&
    Number.isFinite(currentWithLos.losDiscount3NightsPct) &&
    currentWithLos.losDiscount3NightsPct >= 0 &&
    currentWithLos.losDiscount3NightsPct <= 50
      ? currentWithLos.losDiscount3NightsPct
      : 0;
  if (formData.has('losDiscount3NightsPct')) {
    const rawLos3 = getTrimmedString(formData, 'losDiscount3NightsPct');
    if (!rawLos3) {
      losDiscount3NightsPct = 0;
    } else {
      const parsed = parseOptionalNumber(formData, 'losDiscount3NightsPct');
      if (
        parsed.invalid ||
        parsed.value === null ||
        !Number.isFinite(parsed.value) ||
        parsed.value < 0 ||
        parsed.value > 50
      ) {
        return {
          success: false,
          error: 'Mức giảm giá ở từ 3 đêm phải là số hợp lệ từ 0% đến 50%.',
        };
      }
      losDiscount3NightsPct = Math.round(parsed.value * 100) / 100;
    }
  }

  let losDiscount7NightsPct =
    typeof currentWithLos.losDiscount7NightsPct === 'number' &&
    Number.isFinite(currentWithLos.losDiscount7NightsPct) &&
    currentWithLos.losDiscount7NightsPct >= 0 &&
    currentWithLos.losDiscount7NightsPct <= 50
      ? currentWithLos.losDiscount7NightsPct
      : 0;
  if (formData.has('losDiscount7NightsPct')) {
    const rawLos7 = getTrimmedString(formData, 'losDiscount7NightsPct');
    if (!rawLos7) {
      losDiscount7NightsPct = 0;
    } else {
      const parsed = parseOptionalNumber(formData, 'losDiscount7NightsPct');
      if (
        parsed.invalid ||
        parsed.value === null ||
        !Number.isFinite(parsed.value) ||
        parsed.value < 0 ||
        parsed.value > 50
      ) {
        return {
          success: false,
          error: 'Mức giảm giá ở từ 7 đêm phải là số hợp lệ từ 0% đến 50%.',
        };
      }
      losDiscount7NightsPct = Math.round(parsed.value * 100) / 100;
    }
  }

  let openHour = current.openHour;
  if (formData.has('openHour')) {
    const parsed = parseOptionalInt(formData, 'openHour');
    if (
      parsed.invalid ||
      parsed.value === null ||
      parsed.value < 0 ||
      parsed.value > 23
    ) {
      return {
        success: false,
        error: 'Giờ mở cửa (openHour) phải là số nguyên từ 0 đến 23.',
      };
    }
    openHour = parsed.value;
  }

  let closeHour = current.closeHour;
  if (formData.has('closeHour')) {
    const parsed = parseOptionalInt(formData, 'closeHour');
    if (
      parsed.invalid ||
      parsed.value === null ||
      parsed.value < 1 ||
      parsed.value > 24
    ) {
      return {
        success: false,
        error: 'Giờ đóng cửa (closeHour) phải là số nguyên từ 1 đến 24.',
      };
    }
    closeHour = parsed.value;
  }

  if (closeHour <= openHour) {
    return {
      success: false,
      error: 'Giờ đóng cửa phải lớn hơn giờ mở cửa.',
    };
  }

  const data = {
    hotline,
    zaloPhone,
    email,
    address,
    facebookUrl,
    tiktokUrl,
    instagramUrl,
    customQrUrl,
    mapEmbedUrl,
    vietqrBankId,
    vietqrAccountNo,
    vietqrAccountName,
    holdMinutes,
    cleaningBufferMinutes,
    slotStepMinutes,
    weekendDays,
    hourlyOvertimeRate,
    extraHourPrice,
    losDiscount3NightsPct,
    losDiscount7NightsPct,
    openHour,
    closeHour,
    cancellationPolicy,
    cancellationPolicyEn,
  };

  try {
    await prisma.siteSetting.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        ...data,
      },
      update: data,
    });

    revalidateDeepPaths();
    return { success: true };
  } catch (error) {
    console.error('Error updating site settings:', error);
    return {
      success: false,
      error: 'Không thể lưu cài đặt hệ thống. Vui lòng thử lại.',
    };
  }
}
