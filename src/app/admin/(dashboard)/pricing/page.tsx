import React from 'react';
import { prisma } from '@/lib/prisma';
import { getVietnamTodayStr } from '@/lib/booking';
import { getSiteSettings } from '@/lib/settings';
import PricingManagerClient, {
  type PricingComboItem,
  type PricingPropertyOption,
  type PricingRoomItem,
  type SpecialDateRuleItem,
} from './PricingManagerClient';

export const dynamic = 'force-dynamic';

export default async function AdminPricingPage() {
  const [combosRaw, specialRulesRaw, propertiesRaw, roomsRaw, settings] =
    await Promise.all([
      prisma.pricingCombo.findMany({
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.specialDateRule.findMany({
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.property.findMany({
        select: {
          id: true,
          name: true,
          slug: true,
        },
        orderBy: { name: 'asc' },
      }),
      prisma.room.findMany({
        include: {
          property: {
            select: {
              id: true,
              name: true,
            },
          },
          comboOverrides: {
            select: {
              id: true,
              roomId: true,
              comboId: true,
              weekdayPrice: true,
              weekendPrice: true,
            },
          },
        },
        orderBy: [
          { property: { name: 'asc' } },
          { sortOrder: 'asc' },
          { name: 'asc' },
        ],
      }),
      getSiteSettings(),
    ]);

  const combos: PricingComboItem[] = combosRaw.map((c) => ({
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

  const specialRules: SpecialDateRuleItem[] = specialRulesRaw.map((r) => ({
    id: r.id,
    name: r.name,
    startDate: r.startDate.toISOString(),
    endDate: r.endDate.toISOString(),
    multiplier: r.multiplier,
    fixedOverridePrice: r.fixedOverridePrice,
    propertyId: r.propertyId,
    roomType: r.roomType,
    roomId: r.roomId,
    isActive: r.isActive,
    createdAt: r.createdAt.toISOString(),
  }));

  const properties: PricingPropertyOption[] = propertiesRaw.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
  }));

  const rooms: PricingRoomItem[] = roomsRaw.map((r) => ({
    id: r.id,
    propertyId: r.propertyId,
    name: r.name,
    nameEn: r.nameEn,
    roomType: r.roomType,
    status: r.status,
    price: r.price,
    price2h: r.price2h,
    price4h: r.price4h,
    priceDaytime: r.priceDaytime,
    priceOvernight: r.priceOvernight,
    weekendMultiplier: r.weekendMultiplier,
    hourlyRate: r.hourlyRate,
    weekendHourlyRate: r.weekendHourlyRate,
    property: {
      id: r.property.id,
      name: r.property.name,
    },
    comboOverrides: r.comboOverrides.map((o) => ({
      id: o.id,
      roomId: o.roomId,
      comboId: o.comboId,
      weekdayPrice: o.weekdayPrice,
      weekendPrice: o.weekendPrice,
    })),
  }));

  const todayStr = getVietnamTodayStr();

  return (
    <PricingManagerClient
      combos={combos}
      specialRules={specialRules}
      properties={properties}
      rooms={rooms}
      todayStr={todayStr}
      settings={{
        slotStepMinutes: settings.slotStepMinutes,
        weekendDays: settings.weekendDays,
        hourlyOvertimeRate: settings.hourlyOvertimeRate,
        cleaningBufferMinutes: settings.cleaningBufferMinutes,
      }}
    />
  );
}
