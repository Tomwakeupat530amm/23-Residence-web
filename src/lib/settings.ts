import { prisma } from './prisma';
import { DEFAULT_HOTLINE } from './booking';

export interface SiteSettingsDTO {
  id: string;
  hotline: string;
  zaloPhone: string;
  email: string;
  address: string;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  instagramUrl: string | null;
  customQrUrl: string | null;
  mapEmbedUrl: string | null;
  vietqrBankId: string | null;
  vietqrAccountNo: string | null;
  vietqrAccountName: string | null;
  holdMinutes: number;
  cleaningBufferMinutes: number;
  slotStepMinutes: number;
  weekendDays: number[];
  hourlyOvertimeRate: number;
  extraHourPrice: number;
  losDiscount3NightsPct: number;
  losDiscount7NightsPct: number;
  openHour: number;
  closeHour: number;
  cancellationPolicy: string | null;
  cancellationPolicyEn: string | null;
  lastDayladauSyncAt?: Date | null;
  lastDayladauSyncStatus?: string | null;
  lastDayladauSyncSummary?: unknown;
}

export const DEFAULT_SITE_SETTINGS: SiteSettingsDTO = {
  id: 'default',
  hotline: DEFAULT_HOTLINE,
  zaloPhone: process.env.NEXT_PUBLIC_ZALO_PHONE || DEFAULT_HOTLINE,
  email: '23residence.business@gmail.com',
  address: 'Số 92, Đào Tấn, Ba Đình, Hà Nội',
  facebookUrl: null,
  tiktokUrl: null,
  instagramUrl: null,
  customQrUrl: null,
  mapEmbedUrl: null,
  vietqrBankId: process.env.VIETQR_BANK_ID || null,
  vietqrAccountNo: process.env.VIETQR_ACCOUNT_NO || null,
  vietqrAccountName: process.env.VIETQR_ACCOUNT_NAME || null,
  holdMinutes: 30,
  cleaningBufferMinutes: 60,
  slotStepMinutes: 60,
  weekendDays: [5, 6, 0], // Fri - Sun
  hourlyOvertimeRate: 0.15,
  extraHourPrice: 80000,
  losDiscount3NightsPct: 0,
  losDiscount7NightsPct: 0,
  openHour: 0,
  closeHour: 24,
  cancellationPolicy: null,
  cancellationPolicyEn: null,
};

function clampLosDiscountPct(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(50, Math.max(0, value));
}

export async function getSiteSettings(): Promise<SiteSettingsDTO> {
  try {
    const row = await prisma.siteSetting.findUnique({
      where: { id: 'default' },
    });
    if (!row) return DEFAULT_SITE_SETTINGS;
    const rowWithLos = row as typeof row & {
      losDiscount3NightsPct?: number | null;
      losDiscount7NightsPct?: number | null;
    };
    return {
      ...DEFAULT_SITE_SETTINGS,
      ...row,
      losDiscount3NightsPct: clampLosDiscountPct(
        rowWithLos.losDiscount3NightsPct
      ),
      losDiscount7NightsPct: clampLosDiscountPct(
        rowWithLos.losDiscount7NightsPct
      ),
      vietqrBankId: row.vietqrBankId || process.env.VIETQR_BANK_ID || null,
      vietqrAccountNo:
        row.vietqrAccountNo || process.env.VIETQR_ACCOUNT_NO || null,
      vietqrAccountName:
        row.vietqrAccountName || process.env.VIETQR_ACCOUNT_NAME || null,
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}
