'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarCheck2,
  CalendarRange,
  Building2,
  BedDouble,
  BadgeDollarSign,
  Users,
  Images,
  Sparkles,
  Mail,
  Settings,
  LogOut,
  ExternalLink,
  Menu,
  X,
  Plus,
} from 'lucide-react';

export interface AdminShellCounts {
  pendingBookings: number;
  cleaningRooms: number;
  unreadMessages: number;
}

export interface AdminShellProps {
  userName: string;
  userEmail: string;
  counts: AdminShellCounts;
  logoutAction: () => Promise<void>;
  children: React.ReactNode;
}

type BadgeKey = keyof AdminShellCounts;

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: BadgeKey;
  badgeTone?: 'amber' | 'rose' | 'blue';
  exact?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/admin',
    label: 'Tổng quan',
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: '/admin/bookings',
    label: 'Quản lý Đặt phòng',
    icon: CalendarCheck2,
    badgeKey: 'pendingBookings',
    badgeTone: 'amber',
  },
  {
    href: '/admin/calendar',
    label: 'Lịch phòng',
    icon: CalendarRange,
  },
  {
    href: '/admin/properties',
    label: 'Cơ sở',
    icon: Building2,
  },
  {
    href: '/admin/rooms',
    label: 'Quản lý Phòng',
    icon: BedDouble,
  },
  {
    href: '/admin/pricing',
    label: 'Bảng giá & Combo',
    icon: BadgeDollarSign,
  },
  {
    href: '/admin/guests',
    label: 'Khách hàng',
    icon: Users,
  },
  {
    href: '/admin/gallery',
    label: 'Thư viện ảnh',
    icon: Images,
  },
  {
    href: '/admin/housekeeping',
    label: 'Buồng phòng',
    icon: Sparkles,
    badgeKey: 'cleaningRooms',
    badgeTone: 'rose',
  },
  {
    href: '/admin/messages',
    label: 'Hộp thư',
    icon: Mail,
    badgeKey: 'unreadMessages',
    badgeTone: 'blue',
  },
  {
    href: '/admin/settings',
    label: 'Cài đặt',
    icon: Settings,
  },
];

function getBadgeClasses(
  tone: 'amber' | 'rose' | 'blue' | undefined,
  isActive: boolean
): string {
  if (isActive) {
    switch (tone) {
      case 'amber':
        return 'bg-[#cba858]/25 text-[#f3dca0] ring-1 ring-[#cba858]/40';
      case 'rose':
        return 'bg-rose-400/25 text-rose-200 ring-1 ring-rose-300/35';
      case 'blue':
        return 'bg-sky-400/25 text-sky-200 ring-1 ring-sky-300/35';
      default:
        return 'bg-white/15 text-white';
    }
  }
  switch (tone) {
    case 'amber':
      return 'bg-amber-100 text-amber-800';
    case 'rose':
      return 'bg-rose-100 text-rose-700';
    case 'blue':
      return 'bg-blue-100 text-blue-700';
    default:
      return 'bg-stone-100 text-stone-700';
  }
}

export default function AdminShell({
  userName,
  userEmail,
  counts,
  logoutAction,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isRouteActive = (item: NavItem) => {
    if (item.exact) {
      return pathname === item.href;
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const activeNav = NAV_ITEMS.find((item) => isRouteActive(item));

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  const displayName = userName?.trim() || 'Admin';
  const userInitial = displayName.charAt(0).toUpperCase();

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col bg-white">
      {/* Brand header */}
      <div className="flex h-16 shrink-0 items-center justify-between bg-[#171310] border-b border-[#cba858]/25 px-5">
        <Link
          href="/admin"
          onClick={onNavigate}
          className="flex items-center gap-2.5 group"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#cba858]/15 text-xs font-heading font-semibold tracking-wider text-[#cba858] ring-1 ring-[#cba858]/40 shadow-xs">
            23
          </span>
          <div className="leading-tight">
            <span className="block text-sm font-heading font-semibold tracking-[0.16em] uppercase text-[#FDFBF7] group-hover:text-[#cba858] transition-colors">
              23 Residence
            </span>
            <span className="block text-[10px] font-medium tracking-[0.2em] uppercase text-[#cba858]/75">
              CMS Quản trị
            </span>
          </div>
        </Link>

        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Đóng menu điều hướng"
            className="rounded-lg p-1.5 text-stone-300 hover:bg-white/10 hover:text-white transition-colors lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav
        aria-label="Điều hướng quản trị"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(item);
          const count = item.badgeKey ? counts[item.badgeKey] : 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={`group relative flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
                active
                  ? 'bg-[#171310] text-[#FDFBF7] shadow-sm ring-1 ring-[#cba858]/35'
                  : 'text-stone-600 hover:bg-[#F7F2E8] hover:text-[#171310]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-[#cba858]"
                />
              )}
              <span className="flex min-w-0 items-center gap-3">
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    active
                      ? 'text-[#cba858]'
                      : 'text-stone-400 group-hover:text-[#b6923f]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>

              {count > 0 && (
                <span
                  className={`inline-flex shrink-0 items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none tabular-nums ${getBadgeClasses(
                    item.badgeTone,
                    active
                  )}`}
                >
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Sidebar footer */}
      <div className="shrink-0 border-t border-stone-200/80 p-3 space-y-2">
        <div className="flex items-center gap-2.5 rounded-lg bg-[#FDFBF7] px-3 py-2 border border-stone-200/60">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#cba858]/15 text-xs font-semibold text-[#8c6f2b] ring-1 ring-[#cba858]/30">
            {userInitial}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#2C261F]">
              {displayName}
            </p>
            {userEmail && (
              <p className="truncate text-[11px] text-stone-500">{userEmail}</p>
            )}
          </div>
        </div>

        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Đăng xuất</span>
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#2C261F] font-sans">
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col border-r border-stone-200/80 bg-white">
        {renderSidebarContent()}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng"
        >
          <div
            className="fixed inset-0 bg-[#2C261F]/40 backdrop-blur-[1px] transition-opacity"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-white shadow-2xl border-r border-stone-200">
            {renderSidebarContent(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-stone-200/80 bg-white/95 px-4 sm:px-6 backdrop-blur-sm">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileOpen}
              className="inline-flex items-center justify-center rounded-lg border border-stone-200 p-2 text-stone-600 hover:bg-stone-100 hover:text-[#2C261F] transition-colors lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2">
              <span className="text-sm font-heading font-semibold uppercase tracking-[0.14em] text-[#2C261F] lg:hidden">
                23 Residence
              </span>
              {activeNav && (
                <div className="hidden lg:flex items-center gap-2 text-sm">
                  <span className="text-stone-400">CMS</span>
                  <span className="text-stone-300">/</span>
                  <span className="font-semibold text-[#2C261F]">
                    {activeNav.label}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Xem website"
              title="Xem website"
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200/90 bg-white px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-stone-700 hover:border-[#cba858]/60 hover:bg-[#FDFBF7] hover:text-[#2C261F] transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
              <span className="hidden sm:inline">Xem website</span>
            </Link>

            <Link
              href="/admin/bookings"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#171310] px-3 py-1.5 text-xs sm:text-sm font-medium text-[#FDFBF7] ring-1 ring-[#cba858]/30 shadow-xs hover:bg-[#cba858] hover:text-[#171310] transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Đặt phòng</span>
            </Link>

            <div
              title={userEmail || displayName}
              className="hidden sm:flex items-center gap-2 rounded-full border border-stone-200/80 bg-[#FDFBF7] pl-1.5 pr-3 py-1"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#cba858]/20 text-[11px] font-semibold text-[#8c6f2b]">
                {userInitial}
              </span>
              <span className="max-w-[120px] truncate text-xs font-medium text-[#2C261F]">
                {displayName}
              </span>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
