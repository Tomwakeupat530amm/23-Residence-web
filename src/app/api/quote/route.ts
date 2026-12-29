import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSiteSettings } from '@/lib/settings';
import { calculateOptimalComboQuote } from '@/lib/combo-engine';
import { VIETNAM_OFFSET } from '@/lib/booking';

export const dynamic = 'force-dynamic';

const NAIVE_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const MAX_QUOTE_RANGE_MS = 60 * 24 * 60 * 60 * 1000; // 60 days

function parseDateInput(raw: unknown): Date | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let date: Date;
  if (NAIVE_DATETIME_REGEX.test(trimmed)) {
    const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
    date = new Date(`${withSeconds}${VIETNAM_OFFSET}`);
  } else {
    date = new Date(trimmed);
  }

  return Number.isNaN(date.getTime()) ? null : date;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json(
      { success: false, error: 'Request body must be a JSON object.' },
      { status: 400 }
    );
  }

  const { roomId, startAt, endAt } = body as {
    roomId?: unknown;
    startAt?: unknown;
    endAt?: unknown;
  };

  if (typeof roomId !== 'string' || !roomId.trim()) {
    return NextResponse.json(
      { success: false, error: 'roomId is required.' },
      { status: 400 }
    );
  }

  const startDate = parseDateInput(startAt);
  const endDate = parseDateInput(endAt);

  if (!startDate || !endDate) {
    return NextResponse.json(
      { success: false, error: 'startAt and endAt must be valid ISO date strings.' },
      { status: 400 }
    );
  }

  const durationMs = endDate.getTime() - startDate.getTime();
  if (durationMs <= 0) {
    return NextResponse.json(
      { success: false, error: 'endAt must be strictly after startAt.' },
      { status: 400 }
    );
  }

  if (durationMs > MAX_QUOTE_RANGE_MS) {
    return NextResponse.json(
      { success: false, error: 'Requested booking duration exceeds maximum allowed range (60 days).' },
      { status: 400 }
    );
  }

  try {
    const room = await prisma.room.findUnique({
      where: { id: roomId.trim() },
      select: {
        id: true,
        propertyId: true,
        roomType: true,
        price: true,
        price2h: true,
        price4h: true,
        priceDaytime: true,
        priceOvernight: true,
        weekendMultiplier: true,
        hourlyRate: true,
        weekendHourlyRate: true,
      },
    });

    if (!room) {
      return NextResponse.json(
        { success: false, error: 'Room not found.' },
        { status: 404 }
      );
    }

    const [settings, combos, overrides, specialDateRules] = await Promise.all([
      getSiteSettings(),
      prisma.pricingCombo.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.roomPricingOverride.findMany({
        where: { roomId: room.id },
      }),
      prisma.specialDateRule.findMany({
        where: { isActive: true },
      }),
    ]);

    const quote = calculateOptimalComboQuote({
      room,
      startAt: startDate,
      endAt: endDate,
      combos,
      overrides,
      specialDateRules,
      settings,
    });

    return NextResponse.json({ success: true, quote });
  } catch (error) {
    console.error('Error calculating quote:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to calculate quote.' },
      { status: 500 }
    );
  }
}
