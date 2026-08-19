'use client';

import React, { useActionState } from 'react';
import { login } from '../actions';
import Image from 'next/image';

export default function AdminLoginPage() {
  const [state, formAction, isPending] = useActionState(login, null);

  return (
    <div className="min-h-screen bg-[#FDFBF7] flex items-center justify-center p-4">
      <div className="bg-white p-8 md:p-12 shadow-lg border border-gray-100 max-w-md w-full text-center">
        <h1 className="text-2xl font-heading text-text-dark uppercase tracking-widest mb-2">
          23 Residence
        </h1>
        <p className="text-sm text-gray-500 mb-8 uppercase tracking-wider font-semibold">
          Khu vực Quản trị
        </p>

        <form action={formAction} className="space-y-6 text-left">
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Email</label>
            <input 
              type="email" 
              name="email" 
              required 
              className="w-full border border-gray-300 focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
              placeholder="admin@23residence.com"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Mật khẩu</label>
            <input 
              type="password" 
              name="password" 
              required 
              className="w-full border border-gray-300 focus:border-primary-gold focus:outline-none p-3 text-sm transition-colors"
              placeholder="Nhập mật khẩu..."
            />
          </div>

          {state?.error && (
            <p className="text-red-500 text-sm font-semibold">{state.error}</p>
          )}

          <button 
            type="submit"
            disabled={isPending}
            className="w-full px-8 py-4 bg-text-dark text-white uppercase text-sm tracking-widest font-semibold hover:bg-primary-gold transition-colors duration-300 disabled:opacity-50"
          >
            {isPending ? 'Đang Đăng Nhập...' : 'Đăng Nhập'}
          </button>
        </form>
      </div>
    </div>
  );
}
