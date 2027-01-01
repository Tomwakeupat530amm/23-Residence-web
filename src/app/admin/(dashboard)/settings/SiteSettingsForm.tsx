'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Percent,
  QrCode,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import type { SiteSettingsDTO } from '@/lib/settings';
import { updateSiteSettings } from '@/app/admin/deep.actions';

export type SiteSettingsFormInitial = Omit<
  SiteSettingsDTO,
  'losDiscount3NightsPct' | 'losDiscount7NightsPct'
> & {
  losDiscount3NightsPct?: number;
  losDiscount7NightsPct?: number;
};

export interface SiteSettingsFormProps {
  initialSettings: SiteSettingsFormInitial;
}

const LOS_PREVIEW_NIGHTLY_RATE = 770_000;

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}₫`;
}

function parseLosDiscountPreview(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const num = Number(trimmed.replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0 || num > 50) return null;
  return num;
}

function formatPctLabel(pct: number): string {
  return Number.isInteger(pct) ? `${pct}%` : `${pct}%`;
}

const WEEKDAY_OPTIONS: { day: number; short: string; label: string }[] = [
  { day: 1, short: 'T2', label: 'Thứ 2' },
  { day: 2, short: 'T3', label: 'Thứ 3' },
  { day: 3, short: 'T4', label: 'Thứ 4' },
  { day: 4, short: 'T5', label: 'Thứ 5' },
  { day: 5, short: 'T6', label: 'Thứ 6' },
  { day: 6, short: 'T7', label: 'Thứ 7' },
  { day: 0, short: 'CN', label: 'Chủ Nhật' },
];

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function normalizeWeekendDays(days?: number[] | null): number[] {
  if (!Array.isArray(days)) return [5, 6, 0];
  const valid = new Set(
    days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  );
  return WEEKDAY_ORDER.filter((d) => valid.has(d));
}

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return false;
  try {
    new URL(trimmed);
    return true;
  } catch {
    return false;
  }
}

function isValidQrUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/images/')) {
    return trimmed.length > '/images/'.length;
  }
  return isValidHttpUrl(trimmed);
}

const inputBaseClass =
  'w-full px-3.5 py-2 border border-stone-300 rounded-lg text-sm text-[#171310] bg-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#cba858]/35 focus:border-[#cba858] transition-colors';

const labelBaseClass = 'block text-sm font-medium text-[#2C261F] mb-1.5';

export default function SiteSettingsForm({
  initialSettings,
}: SiteSettingsFormProps) {
  const router = useRouter();

  // Section 1: Liên hệ & Thương hiệu
  const [hotline, setHotline] = useState(initialSettings.hotline || '');
  const [zaloPhone, setZaloPhone] = useState(initialSettings.zaloPhone || '');
  const [email, setEmail] = useState(initialSettings.email || '');
  const [address, setAddress] = useState(initialSettings.address || '');
  const [facebookUrl, setFacebookUrl] = useState(
    initialSettings.facebookUrl || ''
  );
  const [tiktokUrl, setTiktokUrl] = useState(initialSettings.tiktokUrl || '');
  const [instagramUrl, setInstagramUrl] = useState(
    initialSettings.instagramUrl || ''
  );
  const [mapEmbedUrl, setMapEmbedUrl] = useState(
    initialSettings.mapEmbedUrl || ''
  );

  // Section 2: Thanh toán VietQR & QR tĩnh
  const [vietqrBankId, setVietqrBankId] = useState(
    initialSettings.vietqrBankId || ''
  );
  const [vietqrAccountNo, setVietqrAccountNo] = useState(
    initialSettings.vietqrAccountNo || ''
  );
  const [vietqrAccountName, setVietqrAccountName] = useState(
    initialSettings.vietqrAccountName || ''
  );
  const [customQrUrl, setCustomQrUrl] = useState(
    initialSettings.customQrUrl || ''
  );
  const [qrPreviewFailedUrl, setQrPreviewFailedUrl] = useState<string | null>(
    null
  );

  // Section 3: Quy tắc đặt phòng & Lưới giờ
  const [slotStepMinutes, setSlotStepMinutes] = useState<number>(
    initialSettings.slotStepMinutes === 30 ? 30 : 60
  );
  const [cleaningBufferMinutes, setCleaningBufferMinutes] = useState(
    String(initialSettings.cleaningBufferMinutes ?? 60)
  );
  const [holdMinutes, setHoldMinutes] = useState(
    String(initialSettings.holdMinutes ?? 30)
  );
  const [weekendDays, setWeekendDays] = useState<number[]>(() =>
    normalizeWeekendDays(initialSettings.weekendDays)
  );
  const [extraHourPrice, setExtraHourPrice] = useState(
    String(initialSettings.extraHourPrice ?? 80000)
  );
  const [hourlyOvertimeRate, setHourlyOvertimeRate] = useState(
    String(initialSettings.hourlyOvertimeRate ?? 0.15)
  );
  const [openHour, setOpenHour] = useState(
    String(initialSettings.openHour ?? 0)
  );
  const [closeHour, setCloseHour] = useState(
    String(initialSettings.closeHour ?? 24)
  );

  // Section 4: Ưu đãi ở dài ngày (Length-of-Stay)
  const [losDiscount3NightsPct, setLosDiscount3NightsPct] = useState(
    String(initialSettings.losDiscount3NightsPct ?? 0)
  );
  const [losDiscount7NightsPct, setLosDiscount7NightsPct] = useState(
    String(initialSettings.losDiscount7NightsPct ?? 0)
  );

  // Section 5: Chính sách hủy (VI / EN)
  const [cancellationPolicy, setCancellationPolicy] = useState(
    initialSettings.cancellationPolicy || ''
  );
  const [cancellationPolicyEn, setCancellationPolicyEn] = useState(
    initialSettings.cancellationPolicyEn || ''
  );

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function toggleWeekendDay(day: number) {
    setWeekendDays((prev) => {
      const next = prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day];
      return WEEKDAY_ORDER.filter((d) => next.includes(d));
    });
  }

  function handleReset() {
    setHotline(initialSettings.hotline || '');
    setZaloPhone(initialSettings.zaloPhone || '');
    setEmail(initialSettings.email || '');
    setAddress(initialSettings.address || '');
    setFacebookUrl(initialSettings.facebookUrl || '');
    setTiktokUrl(initialSettings.tiktokUrl || '');
    setInstagramUrl(initialSettings.instagramUrl || '');
    setMapEmbedUrl(initialSettings.mapEmbedUrl || '');
    setVietqrBankId(initialSettings.vietqrBankId || '');
    setVietqrAccountNo(initialSettings.vietqrAccountNo || '');
    setVietqrAccountName(initialSettings.vietqrAccountName || '');
    setCustomQrUrl(initialSettings.customQrUrl || '');
    setQrPreviewFailedUrl(null);
    setSlotStepMinutes(initialSettings.slotStepMinutes === 30 ? 30 : 60);
    setCleaningBufferMinutes(
      String(initialSettings.cleaningBufferMinutes ?? 60)
    );
    setHoldMinutes(String(initialSettings.holdMinutes ?? 30));
    setWeekendDays(normalizeWeekendDays(initialSettings.weekendDays));
    setExtraHourPrice(String(initialSettings.extraHourPrice ?? 80000));
    setHourlyOvertimeRate(String(initialSettings.hourlyOvertimeRate ?? 0.15));
    setOpenHour(String(initialSettings.openHour ?? 0));
    setCloseHour(String(initialSettings.closeHour ?? 24));
    setLosDiscount3NightsPct(
      String(initialSettings.losDiscount3NightsPct ?? 0)
    );
    setLosDiscount7NightsPct(
      String(initialSettings.losDiscount7NightsPct ?? 0)
    );
    setCancellationPolicy(initialSettings.cancellationPolicy || '');
    setCancellationPolicyEn(initialSettings.cancellationPolicyEn || '');
    setError(null);
    setSuccess(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!hotline.trim() || !zaloPhone.trim() || !email.trim() || !address.trim()) {
      setError(
        'Vui lòng điền đầy đủ Hotline, Số Zalo, Email và Địa chỉ cơ sở chính.'
      );
      return;
    }

    const parsedCleaning = Number.parseInt(cleaningBufferMinutes, 10);
    if (!Number.isFinite(parsedCleaning) || parsedCleaning < 0 || parsedCleaning > 360) {
      setError('Thời gian nghỉ dọn phòng phải nằm trong khoảng 0 đến 360 phút.');
      return;
    }

    const parsedHold = Number.parseInt(holdMinutes, 10);
    if (!Number.isFinite(parsedHold) || parsedHold < 5 || parsedHold > 1440) {
      setError('Thời gian giữ chỗ đơn PENDING phải từ 5 đến 1440 phút.');
      return;
    }

    if (instagramUrl.trim() && !isValidHttpUrl(instagramUrl)) {
      setError('Link Instagram nhận bill phải bắt đầu bằng https:// hoặc http://.');
      return;
    }

    if (customQrUrl.trim() && !isValidQrUrl(customQrUrl)) {
      setError(
        'Ảnh QR thanh toán tĩnh phải bắt đầu bằng https://, http:// hoặc /images/.'
      );
      return;
    }

    const parsedExtraHourPrice = Number(extraHourPrice.replace(/,/g, '').trim());
    if (!Number.isFinite(parsedExtraHourPrice) || parsedExtraHourPrice <= 0) {
      setError('Giá giờ thêm cố định phải là số dương hợp lệ (VNĐ/giờ).');
      return;
    }

    const parsedOvertime = Number.parseFloat(hourlyOvertimeRate);
    if (!Number.isFinite(parsedOvertime) || parsedOvertime < 0 || parsedOvertime > 2) {
      setError('Hệ số giờ lẻ mặc định phải nằm trong khoảng 0 đến 2 (vd: 0.15 = 15%).');
      return;
    }

    const parsedOpen = Number.parseInt(openHour, 10);
    const parsedClose = Number.parseInt(closeHour, 10);
    if (
      !Number.isFinite(parsedOpen) ||
      parsedOpen < 0 ||
      parsedOpen > 23 ||
      !Number.isFinite(parsedClose) ||
      parsedClose < 1 ||
      parsedClose > 24
    ) {
      setError('Giờ mở cửa phải từ 0–23 và giờ đóng cửa phải từ 1–24.');
      return;
    }

    if (parsedOpen >= parsedClose) {
      setError('Giờ đóng cửa phải lớn hơn giờ mở cửa.');
      return;
    }

    const trimmedLos3 = losDiscount3NightsPct.trim();
    const parsedLos3 =
      trimmedLos3 === '' ? 0 : Number(trimmedLos3.replace(/,/g, ''));
    if (!Number.isFinite(parsedLos3) || parsedLos3 < 0 || parsedLos3 > 50) {
      setError('Mức giảm giá ở từ 3 đêm phải là số hợp lệ từ 0% đến 50%.');
      return;
    }

    const trimmedLos7 = losDiscount7NightsPct.trim();
    const parsedLos7 =
      trimmedLos7 === '' ? 0 : Number(trimmedLos7.replace(/,/g, ''));
    if (!Number.isFinite(parsedLos7) || parsedLos7 < 0 || parsedLos7 > 50) {
      setError('Mức giảm giá ở từ 7 đêm phải là số hợp lệ từ 0% đến 50%.');
      return;
    }

    setIsSaving(true);
    try {
      const formData = new FormData();
      formData.set('hotline', hotline.trim());
      formData.set('zaloPhone', zaloPhone.trim());
      formData.set('email', email.trim());
      formData.set('address', address.trim());
      formData.set('facebookUrl', facebookUrl.trim());
      formData.set('tiktokUrl', tiktokUrl.trim());
      formData.set('instagramUrl', instagramUrl.trim());
      formData.set('mapEmbedUrl', mapEmbedUrl.trim());

      formData.set('vietqrBankId', vietqrBankId.trim().toUpperCase());
      formData.set(
        'vietqrAccountNo',
        vietqrAccountNo.replace(/\s+/g, '').trim()
      );
      formData.set('vietqrAccountName', vietqrAccountName.trim());
      formData.set('customQrUrl', customQrUrl.trim());

      formData.set('slotStepMinutes', String(slotStepMinutes));
      formData.set('cleaningBufferMinutes', String(parsedCleaning));
      formData.set('holdMinutes', String(parsedHold));
      formData.set('weekendDays', weekendDays.join(','));
      formData.set('extraHourPrice', String(Math.round(parsedExtraHourPrice)));
      formData.set('hourlyOvertimeRate', String(parsedOvertime));
      formData.set('openHour', String(parsedOpen));
      formData.set('closeHour', String(parsedClose));
      formData.set('losDiscount3NightsPct', String(parsedLos3));
      formData.set('losDiscount7NightsPct', String(parsedLos7));

      formData.set('cancellationPolicy', cancellationPolicy.trim());
      formData.set('cancellationPolicyEn', cancellationPolicyEn.trim());

      const res = await updateSiteSettings(formData);
      if (!res.success) {
        setError(res.error || 'Không thể lưu cài đặt hệ thống.');
        return;
      }

      setSuccess(
        'Đã lưu cài đặt thành công! Thông tin thương hiệu, VietQR và quy tắc đặt phòng đã được áp dụng ngay.'
      );
      router.refresh();
    } catch (err) {
      console.error(err);
      setError('Đã xảy ra lỗi kết nối khi lưu cài đặt. Vui lòng thử lại.');
    } finally {
      setIsSaving(false);
    }
  }

  const parsedOvertimePreview = Number.parseFloat(hourlyOvertimeRate);
  const overtimePercentLabel = Number.isFinite(parsedOvertimePreview)
    ? `${Math.round(parsedOvertimePreview * 100)}%`
    : '—';

  const parsedExtraHourPreview = Number(extraHourPrice.replace(/,/g, '').trim());
  const extraHourPreviewLabel =
    Number.isFinite(parsedExtraHourPreview) && parsedExtraHourPreview > 0
      ? `${Math.round(parsedExtraHourPreview).toLocaleString('vi-VN')}₫`
      : '—';

  const los3PreviewPct = parseLosDiscountPreview(losDiscount3NightsPct);
  const los7PreviewPct = parseLosDiscountPreview(losDiscount7NightsPct);
  const effectiveLos7Pct =
    los7PreviewPct === null
      ? null
      : Math.max(los7PreviewPct, los3PreviewPct ?? 0);
  const los3BaseTotal = LOS_PREVIEW_NIGHTLY_RATE * 3;
  const los3DiscountAmount =
    los3PreviewPct !== null && los3PreviewPct > 0
      ? Math.round((los3BaseTotal * los3PreviewPct) / 100)
      : 0;
  const los3FinalTotal = los3BaseTotal - los3DiscountAmount;

  const los7BaseTotal = LOS_PREVIEW_NIGHTLY_RATE * 7;
  const los7DiscountAmount =
    effectiveLos7Pct !== null && effectiveLos7Pct > 0
      ? Math.round((los7BaseTotal * effectiveLos7Pct) / 100)
      : 0;
  const los7FinalTotal = los7BaseTotal - los7DiscountAmount;
  const hasAnyLosDiscount =
    (los3PreviewPct !== null && los3PreviewPct > 0) ||
    (los7PreviewPct !== null && los7PreviewPct > 0);

  const trimmedCustomQrUrl = customQrUrl.trim();
  const hasValidCustomQrPreview = isValidQrUrl(trimmedCustomQrUrl);
  const qrPreviewFailed = qrPreviewFailedUrl === trimmedCustomQrUrl;

  const selectedWeekendLabels = WEEKDAY_OPTIONS.filter((opt) =>
    weekendDays.includes(opt.day)
  )
    .map((opt) => opt.label)
    .join(', ');

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-xl shadow-xs border border-stone-200/80 overflow-hidden"
    >
      {/* Top Hero Header */}
      <div className="px-6 py-5 bg-[#171310] text-[#FDFBF7] border-b border-[#cba858]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#cba858]">
            Cấu hình trực tiếp · Lưu CSDL
          </span>
          <h2 className="text-lg font-heading font-semibold tracking-wide text-white mt-0.5">
            Thiết lập Thương hiệu, VietQR & Quy tắc Đặt phòng
          </h2>
          <p className="text-xs text-stone-300 mt-1">
            Mọi thay đổi được lưu trực tiếp vào cơ sở dữ liệu và đồng bộ ngay ra
            website, nút Zalo/Hotline, bảng giá và luồng đặt phòng.
          </p>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center justify-center gap-2 shrink-0 px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#cba858] text-[#171310] hover:bg-[#d8b86a] disabled:opacity-60 disabled:cursor-not-allowed shadow-xs transition-colors cursor-pointer"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang lưu...</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>Lưu tất cả cài đặt</span>
            </>
          )}
        </button>
      </div>

      {/* Feedback Banners */}
      {(error || success) && (
        <div className="px-6 pt-5 space-y-3">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800"
            >
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{success}</span>
            </div>
          )}
        </div>
      )}

      <div className="divide-y divide-stone-200/80">
        {/* Section 1: Liên hệ & Thương hiệu */}
        <section className="p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#cba858]/15 text-[#8c6f2b] ring-1 ring-[#cba858]/30">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#171310]">
                Liên hệ & Thương hiệu
              </h3>
              <p className="text-xs text-stone-500">
                Hiển thị đồng bộ tại chân trang (Footer), nút nổi Zalo/Hotline và
                trang xác nhận đặt phòng.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="site-hotline" className={labelBaseClass}>
                Hotline chính <span className="text-rose-500">*</span>
              </label>
              <input
                id="site-hotline"
                name="hotline"
                type="tel"
                required
                value={hotline}
                onChange={(e) => setHotline(e.target.value)}
                placeholder="0363883051"
                className={inputBaseClass}
              />
            </div>

            <div>
              <label htmlFor="site-zalo" className={labelBaseClass}>
                Số Zalo tư vấn <span className="text-rose-500">*</span>
              </label>
              <input
                id="site-zalo"
                name="zaloPhone"
                type="tel"
                required
                value={zaloPhone}
                onChange={(e) => setZaloPhone(e.target.value)}
                placeholder="0363883051"
                className={inputBaseClass}
              />
            </div>

            <div>
              <label htmlFor="site-email" className={labelBaseClass}>
                Email liên hệ <span className="text-rose-500">*</span>
              </label>
              <input
                id="site-email"
                name="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="23residence.business@gmail.com"
                className={inputBaseClass}
              />
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <label htmlFor="site-address" className={labelBaseClass}>
                Địa chỉ cơ sở chính <span className="text-rose-500">*</span>
              </label>
              <input
                id="site-address"
                name="address"
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Số 92, Đào Tấn, Ba Đình, Hà Nội"
                className={inputBaseClass}
              />
            </div>

            <div>
              <label htmlFor="site-facebook" className={labelBaseClass}>
                Facebook URL
              </label>
              <input
                id="site-facebook"
                name="facebookUrl"
                type="url"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder="https://facebook.com/23residence"
                className={inputBaseClass}
              />
            </div>

            <div>
              <label htmlFor="site-tiktok" className={labelBaseClass}>
                TikTok URL
              </label>
              <input
                id="site-tiktok"
                name="tiktokUrl"
                type="url"
                value={tiktokUrl}
                onChange={(e) => setTiktokUrl(e.target.value)}
                placeholder="https://tiktok.com/@23residence"
                className={inputBaseClass}
              />
            </div>

            <div>
              <label htmlFor="site-instagram" className={labelBaseClass}>
                Link Instagram nhận bill
              </label>
              <input
                id="site-instagram"
                name="instagramUrl"
                type="url"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="https://instagram.com/23residence"
                className={inputBaseClass}
              />
              <p className="text-[11px] text-stone-500 mt-1">
                Hiển thị nút &ldquo;Gửi bill qua Instagram&rdquo; trên trang xác nhận thanh toán.
              </p>
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <label htmlFor="site-map" className={labelBaseClass}>
                Google Maps Embed URL
              </label>
              <input
                id="site-map"
                name="mapEmbedUrl"
                type="url"
                value={mapEmbedUrl}
                onChange={(e) => setMapEmbedUrl(e.target.value)}
                placeholder="https://www.google.com/maps/embed?..."
                className={inputBaseClass}
              />
            </div>
          </div>
        </section>

        {/* Section 2: Thanh toán VietQR */}
        <section className="p-6 space-y-5 bg-[#FDFBF7]/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-[#171310] text-[#cba858] ring-1 ring-[#cba858]/30">
                <QrCode className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#171310]">
                  Thanh toán VietQR
                </h3>
                <p className="text-xs text-stone-500">
                  Miễn phí, lưu trực tiếp vào DB và áp dụng ngay cho mã QR chuyển
                  khoản (ưu tiên hơn biến môi trường).
                </p>
              </div>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              Miễn phí · Áp dụng ngay
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="vietqr-bank" className={labelBaseClass}>
                Mã ngân hàng (Bank ID)
              </label>
              <input
                id="vietqr-bank"
                name="vietqrBankId"
                type="text"
                value={vietqrBankId}
                onChange={(e) => setVietqrBankId(e.target.value.toUpperCase())}
                placeholder="VCB, MB, TCB, ACB..."
                className={`${inputBaseClass} font-mono uppercase`}
              />
              <p className="text-[11px] text-stone-500 mt-1">
                Ví dụ: VCB, MB, TCB, ACB, BIDV, VPB, TPB...
              </p>
            </div>

            <div>
              <label htmlFor="vietqr-acc-no" className={labelBaseClass}>
                Số tài khoản nhận tiền
              </label>
              <input
                id="vietqr-acc-no"
                name="vietqrAccountNo"
                type="text"
                value={vietqrAccountNo}
                onChange={(e) => setVietqrAccountNo(e.target.value)}
                placeholder="0123456789"
                className={`${inputBaseClass} font-mono`}
              />
            </div>

            <div>
              <label htmlFor="vietqr-acc-name" className={labelBaseClass}>
                Tên chủ tài khoản
              </label>
              <input
                id="vietqr-acc-name"
                name="vietqrAccountName"
                type="text"
                value={vietqrAccountName}
                onChange={(e) => setVietqrAccountName(e.target.value)}
                placeholder="NGUYEN VAN A"
                className={inputBaseClass}
              />
              <p className="text-[11px] text-stone-500 mt-1">
                Khuyến nghị in hoa, không dấu giống tên trên ngân hàng.
              </p>
            </div>
          </div>

          {/* Static Custom QR Image URL + Live Preview */}
          <div className="pt-4 border-t border-stone-200/70">
            <div className="flex flex-col sm:flex-row sm:items-start gap-4">
              <div className="flex-1 min-w-0">
                <label htmlFor="site-custom-qr" className={labelBaseClass}>
                  Ảnh QR thanh toán tĩnh (URL)
                </label>
                <input
                  id="site-custom-qr"
                  name="customQrUrl"
                  type="text"
                  value={customQrUrl}
                  onChange={(e) => setCustomQrUrl(e.target.value)}
                  placeholder="https://..."
                  className={inputBaseClass}
                />
                <p className="text-[11px] text-stone-500 mt-1.5">
                  Nếu điền, trang thanh toán sẽ ưu tiên hiện ảnh QR này thay vì
                  VietQR tự tạo. (Chấp nhận <code className="font-mono">https://</code>,{' '}
                  <code className="font-mono">http://</code> hoặc{' '}
                  <code className="font-mono">/images/...</code>)
                </p>
              </div>

              {hasValidCustomQrPreview && (
                <div className="shrink-0 flex flex-col items-center">
                  <div className="w-24 h-24 rounded-lg border border-[#cba858]/45 bg-white p-1.5 shadow-xs flex items-center justify-center overflow-hidden">
                    {qrPreviewFailed ? (
                      <span className="text-[10px] text-center text-stone-400 leading-tight px-1">
                        Không tải được ảnh
                      </span>
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={trimmedCustomQrUrl}
                        alt="Xem trước ảnh QR thanh toán tĩnh"
                        onError={() =>
                          setQrPreviewFailedUrl(trimmedCustomQrUrl)
                        }
                        className="w-full h-full object-contain rounded-sm"
                      />
                    )}
                  </div>
                  <span className="text-[10px] font-medium text-[#8c6f2b] mt-1">
                    Xem trước QR
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Section 3: Quy tắc đặt phòng & Lưới giờ */}
        <section className="p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#cba858]/15 text-[#8c6f2b] ring-1 ring-[#cba858]/30">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#171310]">
                Quy tắc đặt phòng & Lưới giờ
              </h3>
              <p className="text-xs text-stone-500">
                Kiểm soát bước nhảy giờ đặt, thời gian dọn phòng, thời hạn giữ chỗ
                và ngày áp dụng giá cuối tuần.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* slotStepMinutes */}
            <div>
              <label htmlFor="site-slot-step" className={labelBaseClass}>
                Bước lưới giờ (Slot Step)
              </label>
              <select
                id="site-slot-step"
                name="slotStepMinutes"
                value={slotStepMinutes}
                onChange={(e) =>
                  setSlotStepMinutes(Number(e.target.value) === 30 ? 30 : 60)
                }
                className={inputBaseClass}
              >
                <option value={60}>60 phút / bước (Mặc định)</option>
                <option value={30}>30 phút / bước</option>
              </select>
              <p className="text-[11px] text-stone-500 mt-1">
                Độ chia khung giờ chọn check-in / check-out trên lịch đặt.
              </p>
            </div>

            {/* cleaningBufferMinutes */}
            <div>
              <label htmlFor="site-cleaning-buffer" className={labelBaseClass}>
                Phút nghỉ dọn phòng (Cleaning Buffer)
              </label>
              <div className="relative">
                <input
                  id="site-cleaning-buffer"
                  name="cleaningBufferMinutes"
                  type="number"
                  min={0}
                  max={360}
                  step={5}
                  required
                  value={cleaningBufferMinutes}
                  onChange={(e) => setCleaningBufferMinutes(e.target.value)}
                  className={`${inputBaseClass} pr-14`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">
                  phút
                </span>
              </div>
              <p className="text-[11px] text-stone-500 mt-1">
                Khoảng đệm dọn phòng giữa 2 lượt khách (mặc định 60 phút).
              </p>
            </div>

            {/* holdMinutes */}
            <div>
              <label htmlFor="site-hold-minutes" className={labelBaseClass}>
                Thời gian giữ chỗ đơn PENDING
              </label>
              <div className="relative">
                <input
                  id="site-hold-minutes"
                  name="holdMinutes"
                  type="number"
                  min={5}
                  max={1440}
                  step={5}
                  required
                  value={holdMinutes}
                  onChange={(e) => setHoldMinutes(e.target.value)}
                  className={`${inputBaseClass} pr-14`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">
                  phút
                </span>
              </div>
              <p className="text-[11px] text-stone-500 mt-1">
                Sau thời gian này đơn chưa thanh toán tự hết hạn giữ chỗ (mặc định
                30 phút).
              </p>
            </div>

            {/* extraHourPrice */}
            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <label
                  htmlFor="site-extra-hour-price"
                  className="text-sm font-medium text-[#2C261F]"
                >
                  Giá giờ thêm cố định (VNĐ/giờ)
                </label>
                <span className="text-[11px] font-semibold text-[#8c6f2b] bg-[#cba858]/15 px-2 py-0.5 rounded-full whitespace-nowrap">
                  = {extraHourPreviewLabel} / giờ
                </span>
              </div>
              <div className="relative">
                <input
                  id="site-extra-hour-price"
                  name="extraHourPrice"
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={extraHourPrice}
                  onChange={(e) => setExtraHourPrice(e.target.value)}
                  placeholder="80000"
                  className={`${inputBaseClass} pr-16`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">
                  VNĐ/giờ
                </span>
              </div>
              <p className="text-[11px] text-stone-500 mt-1">
                Áp dụng cố định cho mọi phòng chưa đặt giá giờ riêng — không tính
                theo %.
              </p>
            </div>

            {/* hourlyOvertimeRate */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="site-overtime-rate"
                  className="text-sm font-medium text-[#2C261F]"
                >
                  Hệ số giờ lẻ mặc định
                </label>
                <span className="text-[11px] font-semibold text-[#8c6f2b] bg-[#cba858]/15 px-2 py-0.5 rounded-full">
                  = {overtimePercentLabel} / giờ
                </span>
              </div>
              <input
                id="site-overtime-rate"
                name="hourlyOvertimeRate"
                type="number"
                min={0}
                max={2}
                step={0.01}
                required
                value={hourlyOvertimeRate}
                onChange={(e) => setHourlyOvertimeRate(e.target.value)}
                placeholder="0.15"
                className={inputBaseClass}
              />
              <p className="text-[11px] text-stone-500 mt-1">
                Vd: <code className="font-mono">0.15</code> = 15% giá đêm / giờ lẻ
                nếu phòng chưa cấu hình giá giờ lẻ riêng.
              </p>
            </div>

            {/* openHour */}
            <div>
              <label htmlFor="site-open-hour" className={labelBaseClass}>
                Giờ mở cửa (0–23)
              </label>
              <select
                id="site-open-hour"
                name="openHour"
                value={openHour}
                onChange={(e) => setOpenHour(e.target.value)}
                className={inputBaseClass}
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={String(h)}>
                    {formatHour(h)} ({h}h)
                  </option>
                ))}
              </select>
            </div>

            {/* closeHour */}
            <div>
              <label htmlFor="site-close-hour" className={labelBaseClass}>
                Giờ đóng cửa (1–24)
              </label>
              <select
                id="site-close-hour"
                name="closeHour"
                value={closeHour}
                onChange={(e) => setCloseHour(e.target.value)}
                className={inputBaseClass}
              >
                {Array.from({ length: 24 }, (_, idx) => {
                  const h = idx + 1;
                  return (
                    <option key={h} value={String(h)}>
                      {formatHour(h)} ({h}h)
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* weekendDays checkboxes */}
          <div className="pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-sm font-medium text-[#2C261F]">
                Ngày áp dụng giá Cuối tuần (Weekend Days)
              </span>
              <span className="text-xs text-stone-500">
                {selectedWeekendLabels
                  ? `Đang chọn: ${selectedWeekendLabels}`
                  : 'Chưa chọn ngày cuối tuần'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {WEEKDAY_OPTIONS.map((opt) => {
                const checked = weekendDays.includes(opt.day);
                return (
                  <label
                    key={opt.day}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium cursor-pointer select-none transition-all ${
                      checked
                        ? 'bg-[#171310] text-[#FDFBF7] border-[#171310] ring-1 ring-[#cba858]/50 shadow-xs'
                        : 'bg-[#FDFBF7] text-stone-700 border-stone-200 hover:border-[#cba858]/60'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleWeekendDay(opt.day)}
                        className="h-4 w-4 rounded accent-[#cba858] cursor-pointer"
                      />
                      <span>{opt.label}</span>
                    </span>
                    <span
                      className={`text-[11px] font-mono ${
                        checked ? 'text-[#cba858]' : 'text-stone-400'
                      }`}
                    >
                      {opt.short}
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="text-[11px] text-stone-500 mt-1.5">
              Mặc định áp dụng Thứ 6, Thứ 7 và Chủ Nhật (<code className="font-mono">5,6,0</code>).
            </p>
          </div>
        </section>

        {/* Section 4: Ưu đãi ở dài ngày (Length-of-Stay) */}
        <section className="p-6 space-y-5 bg-[#FDFBF7]/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-[#171310] text-[#cba858] ring-1 ring-[#cba858]/30">
                <Percent className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#171310]">
                  Ưu đãi ở dài ngày (Length-of-Stay)
                </h3>
                <p className="text-xs text-stone-500">
                  Tự động giảm giá cho khách đặt gói Ngày đêm nhiều đêm liên tiếp
                  trên trang tìm kiếm và thanh toán.
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                hasAnyLosDiscount
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-stone-100 text-stone-600 border-stone-200'
              }`}
            >
              {hasAnyLosDiscount ? 'Đang bật ưu đãi' : 'Đang tắt'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* losDiscount3NightsPct */}
            <div className="rounded-xl border border-stone-200/80 bg-white p-4 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="site-los-3-nights"
                  className="text-sm font-medium text-[#2C261F]"
                >
                  Ở từ 3 đêm giảm (%)
                </label>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                    los3PreviewPct === null
                      ? 'bg-red-50 text-red-700'
                      : los3PreviewPct > 0
                        ? 'bg-[#cba858]/15 text-[#8c6f2b]'
                        : 'bg-stone-100 text-stone-500'
                  }`}
                >
                  {los3PreviewPct === null
                    ? '0–50%'
                    : los3PreviewPct > 0
                      ? `Giảm ${formatPctLabel(los3PreviewPct)}`
                      : 'Đang tắt'}
                </span>
              </div>
              <div className="relative">
                <input
                  id="site-los-3-nights"
                  name="losDiscount3NightsPct"
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={losDiscount3NightsPct}
                  onChange={(e) => setLosDiscount3NightsPct(e.target.value)}
                  placeholder="0"
                  className={`${inputBaseClass} pr-10 tabular-nums`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-stone-400">
                  %
                </span>
              </div>
              <p className="text-[11px] text-stone-500">
                Để 0 để tắt. Áp dụng tự động cho gói Ngày đêm từ 3–6 đêm.
              </p>
            </div>

            {/* losDiscount7NightsPct */}
            <div className="rounded-xl border border-stone-200/80 bg-white p-4 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="site-los-7-nights"
                  className="text-sm font-medium text-[#2C261F]"
                >
                  Ở từ 7 đêm giảm (%)
                </label>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                    los7PreviewPct === null
                      ? 'bg-red-50 text-red-700'
                      : los7PreviewPct > 0
                        ? 'bg-[#cba858]/15 text-[#8c6f2b]'
                        : 'bg-stone-100 text-stone-500'
                  }`}
                >
                  {los7PreviewPct === null
                    ? '0–50%'
                    : los7PreviewPct > 0
                      ? `Giảm ${formatPctLabel(los7PreviewPct)}`
                      : 'Đang tắt'}
                </span>
              </div>
              <div className="relative">
                <input
                  id="site-los-7-nights"
                  name="losDiscount7NightsPct"
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={losDiscount7NightsPct}
                  onChange={(e) => setLosDiscount7NightsPct(e.target.value)}
                  placeholder="0"
                  className={`${inputBaseClass} pr-10 tabular-nums`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-stone-400">
                  %
                </span>
              </div>
              <p className="text-[11px] text-stone-500">
                Để 0 để tắt. Ưu tiên mức cao hơn khi khách đặt từ 7 đêm.
              </p>
            </div>
          </div>

          {/* Live Interactive Preview Strip */}
          <div className="rounded-xl bg-[#171310] text-[#FDFBF7] border border-[#cba858]/35 p-4 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#cba858]/20">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#cba858]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Xem trước giá áp dụng trực tiếp</span>
              </div>
              <span className="text-[11px] font-mono text-stone-300 bg-white/5 px-2.5 py-0.5 rounded-full border border-white/10">
                Đơn giá mẫu: {formatVnd(LOS_PREVIEW_NIGHTLY_RATE)}/đêm
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
              {/* 3-night preview */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/5 border border-white/10 px-3.5 py-2.5">
                <span className="font-semibold text-[#FDFBF7] shrink-0">
                  Mốc 3 đêm
                </span>
                {los3PreviewPct === null ? (
                  <span className="text-rose-300 font-medium">
                    Giá trị không hợp lệ (chỉ nhập 0–50%)
                  </span>
                ) : los3PreviewPct === 0 ? (
                  <span className="text-stone-400 font-medium">Đang tắt</span>
                ) : (
                  <span className="tabular-nums text-stone-200">
                    3 đêm ={' '}
                    <span className="line-through text-stone-400">
                      {formatVnd(los3BaseTotal)}
                    </span>{' '}
                    →{' '}
                    <span className="font-semibold text-[#cba858]">
                      {formatVnd(los3FinalTotal)}
                    </span>{' '}
                    <span className="text-emerald-300">
                      (giảm {formatVnd(los3DiscountAmount)})
                    </span>
                  </span>
                )}
              </div>

              {/* 7-night preview */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/5 border border-white/10 px-3.5 py-2.5">
                <span className="font-semibold text-[#FDFBF7] shrink-0">
                  Mốc 7 đêm
                </span>
                {los7PreviewPct === null ? (
                  <span className="text-rose-300 font-medium">
                    Giá trị không hợp lệ (chỉ nhập 0–50%)
                  </span>
                ) : effectiveLos7Pct === null || effectiveLos7Pct === 0 ? (
                  <span className="text-stone-400 font-medium">Đang tắt</span>
                ) : (
                  <span className="tabular-nums text-stone-200">
                    7 đêm ={' '}
                    <span className="line-through text-stone-400">
                      {formatVnd(los7BaseTotal)}
                    </span>{' '}
                    →{' '}
                    <span className="font-semibold text-[#cba858]">
                      {formatVnd(los7FinalTotal)}
                    </span>{' '}
                    <span className="text-emerald-300">
                      (giảm {formatVnd(los7DiscountAmount)}
                      {los3PreviewPct !== null &&
                      los3PreviewPct > los7PreviewPct
                        ? ` · ưu tiên mức 3 đêm ${formatPctLabel(los3PreviewPct)}`
                        : ''}
                      )
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Chính sách hủy (VI / EN) */}
        <section className="p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#cba858]/15 text-[#8c6f2b] ring-1 ring-[#cba858]/30">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#171310]">
                Chính sách hủy & đổi lịch (VI / EN)
              </h3>
              <p className="text-xs text-stone-500">
                Nội dung hiển thị cho khách hàng trước khi xác nhận đặt phòng.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label htmlFor="site-cancel-vi" className={labelBaseClass}>
                Chính sách hủy (Tiếng Việt)
              </label>
              <textarea
                id="site-cancel-vi"
                name="cancellationPolicy"
                rows={4}
                value={cancellationPolicy}
                onChange={(e) => setCancellationPolicy(e.target.value)}
                placeholder="Vd: Miễn phí đổi lịch trước giờ nhận phòng 24 giờ. Hủy sát giờ không hoàn cọc..."
                className={`${inputBaseClass} resize-y`}
              />
            </div>

            <div>
              <label htmlFor="site-cancel-en" className={labelBaseClass}>
                Cancellation Policy (English)
              </label>
              <textarea
                id="site-cancel-en"
                name="cancellationPolicyEn"
                rows={4}
                value={cancellationPolicyEn}
                onChange={(e) => setCancellationPolicyEn(e.target.value)}
                placeholder="E.g. Free rescheduling up to 24 hours before check-in. Deposits are non-refundable for late cancellations..."
                className={`${inputBaseClass} resize-y`}
              />
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Action Bar */}
      <div className="px-6 py-4 bg-[#FDFBF7] border-t border-stone-200/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleReset}
          disabled={isSaving}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-stone-600 bg-white border border-stone-300 hover:bg-stone-50 hover:text-[#171310] disabled:opacity-50 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Khôi phục giá trị đã lưu</span>
        </button>

        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold bg-[#171310] text-[#FDFBF7] hover:bg-[#2C261F] ring-1 ring-[#cba858]/40 disabled:opacity-60 disabled:cursor-not-allowed shadow-xs transition-colors cursor-pointer"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 text-[#cba858] animate-spin" />
              <span>Đang lưu cài đặt...</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4 text-[#cba858]" />
              <span>Lưu thay đổi</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
