'use client';

import React, { useActionState, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Loader2, ArrowLeft } from 'lucide-react';
import { login } from '../actions';

export default function AdminLoginPage() {
  const [state, formAction, isPending] = useActionState(login, null);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="min-h-screen bg-[#FDFBF7] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-stone-200/80 bg-white p-8 md:p-10 shadow-lg shadow-stone-200/50">
        <div className="text-center mb-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#2C261F] font-heading text-lg font-semibold tracking-wider text-[#cba858] shadow-xs">
            23
          </div>
          <h1 className="text-2xl font-heading font-semibold text-[#2C261F] uppercase tracking-[0.18em]">
            23 Residence
          </h1>
          <p className="mt-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-stone-400">
            Khu vực Quản trị CMS
          </p>
        </div>

        <form action={formAction} className="space-y-5 text-left">
          <div>
            <label
              htmlFor="admin-email"
              className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-2"
            >
              Email
            </label>
            <input
              id="admin-email"
              type="email"
              name="email"
              required
              autoComplete="email"
              className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-3 text-sm text-[#2C261F] placeholder:text-stone-400 focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/20 focus:outline-none transition-all"
              placeholder="admin@23residence.com"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-2"
            >
              Mật khẩu
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                name="password"
                required
                autoComplete="current-password"
                className="w-full rounded-lg border border-stone-300 bg-white pl-3.5 pr-11 py-3 text-sm text-[#2C261F] placeholder:text-stone-400 focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/20 focus:outline-none transition-all"
                placeholder="Nhập mật khẩu..."
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-stone-400 hover:text-[#2C261F] focus:outline-none transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {state?.error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
            >
              {state.error}
            </div>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2C261F] px-6 py-3.5 text-sm font-semibold uppercase tracking-[0.16em] text-white hover:bg-[#cba858] transition-colors duration-300 disabled:opacity-60 cursor-pointer"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{isPending ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-stone-100 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-[#2C261F] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Quay lại trang chủ 23 Residence</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
