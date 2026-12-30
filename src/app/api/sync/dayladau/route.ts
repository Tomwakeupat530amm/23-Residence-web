import { timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth';
import { syncDayladauToDb } from '@/lib/dayladau';

export const dynamic = 'force-dynamic';

function hasValidCronBearer(request: Request): boolean {
  const secret = (process.env.CRON_SECRET ?? '').trim();
  if (!secret) return false;

  const authHeader = request.headers.get('authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) return false;

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return false;

  const expectedBuf = Buffer.from(secret, 'utf8');
  const providedBuf = Buffer.from(token, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;

  return timingSafeEqual(expectedBuf, providedBuf);
}

async function hasValidAdminSession(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('admin_token')?.value;
    if (!token) return false;
    const session = await verifyToken(token);
    return Boolean(session && session.role === 'ADMIN');
  } catch {
    return false;
  }
}

function parseClampedInt(
  raw: string | null,
  defaultValue: number,
  min: number,
  max: number
): number {
  if (raw === null || raw.trim() === '') return defaultValue;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return defaultValue;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Dayladau sync failed';
  return raw
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(/x_access_token=[^&\s]+/gi, 'x_access_token=[REDACTED]')
    .slice(0, 200);
}

async function handleSync(request: Request) {
  const isCron = hasValidCronBearer(request);
  const isAdmin = isCron ? false : await hasValidAdminSession();

  if (!isCron && !isAdmin) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const daysBack = parseClampedInt(searchParams.get('daysBack'), 35, 0, 60);
    const daysAhead = parseClampedInt(
      searchParams.get('daysAhead'),
      60,
      1,
      120
    );

    const summary = await syncDayladauToDb({
      mode: isCron ? 'cron' : 'manual',
      daysBack,
      daysAhead,
    });

    return NextResponse.json({ ok: true, summary }, { status: 200 });
  } catch (err) {
    const message = sanitizeErrorMessage(err);
    console.error('Dayladau sync route failed:', message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return handleSync(request);
}

export async function POST(request: Request) {
  return handleSync(request);
}
