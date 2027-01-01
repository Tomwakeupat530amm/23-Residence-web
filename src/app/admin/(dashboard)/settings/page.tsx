import React from 'react';
import {
  CheckCircle2,
  Info,
  Lock,
  Server,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { getSiteSettings } from '@/lib/settings';
import ChangePasswordForm from './ChangePasswordForm';
import SiteSettingsForm from './SiteSettingsForm';

export const dynamic = 'force-dynamic';

type EnvCheckItem = {
  title: string;
  description: string;
  keys: { name: string; configured: boolean }[];
  configured: boolean;
  required: boolean;
  statusLabel?: string;
};

export default async function SettingsPage() {
  const rawSettings = await getSiteSettings();
  const settingsWithLos = rawSettings as typeof rawSettings & {
    losDiscount3NightsPct?: number | null;
    losDiscount7NightsPct?: number | null;
  };
  const settings = {
    ...rawSettings,
    losDiscount3NightsPct: settingsWithLos.losDiscount3NightsPct ?? 0,
    losDiscount7NightsPct: settingsWithLos.losDiscount7NightsPct ?? 0,
  };
  const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

  const rawJwtSecret = process.env.JWT_SECRET?.trim() ?? '';
  const hasValidJwtSecret = rawJwtSecret.length >= 16;
  const isJwtTooShort = rawJwtSecret.length > 0 && rawJwtSecret.length < 16;

  const hasSupabaseUrl = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')
  );
  const hasSupabaseServiceKey = Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY.trim() !== 'placeholder'
  );

  const hasVietQrBankId = Boolean(process.env.VIETQR_BANK_ID?.trim());
  const hasVietQrAccountNo = Boolean(process.env.VIETQR_ACCOUNT_NO?.trim());
  const hasVietQrAccountName = Boolean(process.env.VIETQR_ACCOUNT_NAME?.trim());

  const hasTelegramBotToken = Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
  const hasTelegramChatId = Boolean(process.env.TELEGRAM_CHAT_ID?.trim());

  const hasZaloPhone = Boolean(process.env.NEXT_PUBLIC_ZALO_PHONE?.trim());

  const envChecks: EnvCheckItem[] = [
    {
      title: 'Cơ sở dữ liệu (PostgreSQL)',
      description: 'Kết nối Prisma tới PostgreSQL cho đặt phòng, phòng và hồ sơ khách.',
      keys: [{ name: 'DATABASE_URL', configured: hasDatabaseUrl }],
      configured: hasDatabaseUrl,
      required: true,
    },
    {
      title: 'Khóa ký phiên đăng nhập (JWT)',
      description: 'Yêu cầu tối thiểu 16 ký tự để bảo vệ phiên đăng nhập quản trị.',
      keys: [{ name: 'JWT_SECRET', configured: hasValidJwtSecret }],
      configured: hasValidJwtSecret,
      required: true,
      statusLabel: isJwtTooShort ? 'Thiếu độ dài (< 16 ký tự)' : undefined,
    },
    {
      title: 'Lưu trữ & Tải ảnh (Supabase Storage)',
      description: 'Dùng để tải lên ảnh cơ sở, ảnh phòng và thư viện ảnh.',
      keys: [
        { name: 'NEXT_PUBLIC_SUPABASE_URL', configured: hasSupabaseUrl },
        { name: 'SUPABASE_SERVICE_ROLE_KEY', configured: hasSupabaseServiceKey },
      ],
      configured: hasSupabaseUrl && hasSupabaseServiceKey,
      required: false,
    },
    {
      title: 'Thanh toán chuyển khoản VietQR',
      description: 'Hiển thị mã QR chuyển khoản tự động trên trang xác nhận (/thank-you).',
      keys: [
        { name: 'VIETQR_BANK_ID', configured: hasVietQrBankId },
        { name: 'VIETQR_ACCOUNT_NO', configured: hasVietQrAccountNo },
        { name: 'VIETQR_ACCOUNT_NAME', configured: hasVietQrAccountName },
      ],
      configured: hasVietQrBankId && hasVietQrAccountNo && hasVietQrAccountName,
      required: false,
    },
    {
      title: 'Thông báo tự động Telegram',
      description: 'Gửi cảnh báo tức thì qua Telegram cho đơn đặt phòng và tin nhắn liên hệ mới.',
      keys: [
        { name: 'TELEGRAM_BOT_TOKEN', configured: hasTelegramBotToken },
        { name: 'TELEGRAM_CHAT_ID', configured: hasTelegramChatId },
      ],
      configured: hasTelegramBotToken && hasTelegramChatId,
      required: false,
    },
    {
      title: 'Zalo / Hotline hỗ trợ',
      description:
        'Số Zalo & Hotline hiển thị trên website và trang xác nhận (nếu chưa cấu hình sẽ dùng số mặc định).',
      keys: [{ name: 'NEXT_PUBLIC_ZALO_PHONE', configured: hasZaloPhone }],
      configured: hasZaloPhone,
      required: false,
    },
  ];

  const configuredCount = envChecks.filter((item) => item.configured).length;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#171310]">Cài đặt Hệ thống</h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Cấu hình thông tin thương hiệu, VietQR, quy tắc đặt phòng, bảo mật tài khoản và tích hợp máy chủ.
          </p>
        </div>
      </div>

      {/* Primary Section: Site Settings Editor (DB-backed) */}
      <SiteSettingsForm initialSettings={settings} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Section 2: Change Admin Password */}
        <section className="lg:col-span-5 bg-white rounded-xl shadow-xs border border-stone-200/80 overflow-hidden">
          <div className="px-6 py-4 border-b border-stone-200/80 bg-[#FDFBF7] flex items-center gap-2.5">
            <div className="p-1.5 rounded-md bg-amber-50 text-primary-gold">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#171310]">
                Đổi mật khẩu quản trị
              </h2>
              <p className="text-xs text-stone-500">
                Cập nhật mật khẩu đăng nhập cho tài khoản hiện tại.
              </p>
            </div>
          </div>
          <div className="p-6">
            <ChangePasswordForm />
          </div>
        </section>

        {/* Section 3: System Configuration Status */}
        <section className="lg:col-span-7 bg-white rounded-xl shadow-xs border border-stone-200/80 overflow-hidden">
          <div className="px-6 py-4 border-b border-stone-200/80 bg-[#FDFBF7] flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-md bg-blue-50 text-blue-600">
                <Server className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#171310]">
                  Trạng thái cấu hình hệ thống
                </h2>
                <p className="text-xs text-stone-500">
                  Kiểm tra biến môi trường phía máy chủ (dự phòng khi chưa cấu hình trong DB, không hiển thị giá trị bí mật).
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-white border border-stone-200 text-stone-700">
              {configuredCount}/{envChecks.length} đã cấu hình
            </span>
          </div>

          <div className="divide-y divide-gray-100">
            {envChecks.map((item) => (
              <div
                key={item.title}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold text-gray-900">
                      {item.title}
                    </h3>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded font-medium ${
                        item.required
                          ? 'bg-gray-100 text-gray-700'
                          : 'bg-gray-50 text-gray-500 border border-gray-200'
                      }`}
                    >
                      {item.required ? 'Bắt buộc' : 'Tùy chọn'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">{item.description}</p>
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                    {item.keys.map((k) => (
                      <span
                        key={k.name}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono border ${
                          k.configured
                            ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200'
                            : 'bg-gray-50 text-gray-500 border-gray-200'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            k.configured ? 'bg-emerald-500' : 'bg-gray-400'
                          }`}
                        />
                        {k.name}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="shrink-0">
                  {item.configured ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Đã cấu hình
                    </span>
                  ) : item.required ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
                      <XCircle className="w-3.5 h-3.5" />
                      {item.statusLabel || 'Chưa cấu hình'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Chưa cấu hình
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-start gap-2.5 text-xs text-gray-600">
            <Info className="w-4 h-4 text-primary-gold mt-0.5 shrink-0" />
            <p className="leading-relaxed">
              Để thêm hoặc thay đổi các biến môi trường (bao gồm các cấu hình tùy chọn),
              truy cập{' '}
              <span className="font-semibold text-gray-900">
                Vercel &rarr; Settings &rarr; Environment Variables
              </span>
              , lưu lại và thực hiện Redeploy. Vì lý do bảo mật, hệ thống chỉ hiển thị
              trạng thái đã cấu hình hay chưa và tuyệt đối không hiển thị giá trị bí mật.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
