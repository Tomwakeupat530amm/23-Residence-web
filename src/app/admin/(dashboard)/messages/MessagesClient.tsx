'use client';

import React, { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Mail,
  MessageCircle,
  Phone,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { markAsRead, deleteMessage, markAllMessagesRead } from './actions';
import { buildZaloUrl, formatVietnamDateTime } from '@/lib/booking';

export type ContactMessageItem = {
  id: string;
  name: string;
  phone: string | null;
  email: string;
  message: string;
  status: string;
  createdAt: string | Date;
};

type FilterTab = 'ALL' | 'UNREAD' | 'READ';

type Props = {
  messages: ContactMessageItem[];
  totalCount: number;
  totalUnreadCount: number;
  currentPage: number;
  pageSize: number;
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export default function MessagesClient({
  messages,
  totalCount,
  totalUnreadCount,
  currentPage,
  pageSize,
}: Props) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeActionId, setActiveActionId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [isBulkPending, startBulkTransition] = useTransition();
  const [isRowPending, startRowTransition] = useTransition();

  const counts = useMemo(() => {
    const unread = messages.filter((m) => m.status === 'UNREAD').length;
    return {
      all: messages.length,
      unread,
      read: messages.length - unread,
    };
  }, [messages]);

  const filteredMessages = useMemo(() => {
    const trimmed = searchQuery.trim();
    const lowerQuery = trimmed.toLowerCase();
    const normQuery = normalizeText(trimmed);
    const digitsQuery = trimmed.replace(/\D/g, '');

    return messages.filter((msg) => {
      if (activeTab === 'UNREAD' && msg.status !== 'UNREAD') return false;
      if (activeTab === 'READ' && msg.status === 'UNREAD') return false;

      if (!trimmed) return true;

      const phoneStr = msg.phone || '';
      const phoneDigits = phoneStr.replace(/\D/g, '');
      const haystackRaw =
        `${msg.name} ${phoneStr} ${msg.email} ${msg.message}`.toLowerCase();
      if (haystackRaw.includes(lowerQuery)) return true;

      const haystackNorm = normalizeText(
        `${msg.name} ${phoneStr} ${msg.email} ${msg.message}`
      );
      if (normQuery && haystackNorm.includes(normQuery)) return true;

      if (digitsQuery.length >= 3 && phoneDigits.includes(digitsQuery)) {
        return true;
      }

      return false;
    });
  }, [messages, activeTab, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const rangeStart = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const rangeEnd = Math.min(currentPage * pageSize, totalCount);
  const hasPrev = currentPage > 1;
  const hasNext = currentPage < totalPages;

  const handleMarkAllRead = () => {
    if (totalUnreadCount === 0) return;
    setFeedback(null);
    startBulkTransition(async () => {
      try {
        const res = await markAllMessagesRead();
        if (!res?.success) {
          setFeedback({
            type: 'error',
            text: res?.error || 'Không thể đánh dấu tất cả là đã đọc.',
          });
          return;
        }
        setFeedback({
          type: 'success',
          text: 'Đã đánh dấu tất cả tin nhắn là đã đọc.',
        });
        router.refresh();
      } catch (err) {
        console.error(err);
        setFeedback({
          type: 'error',
          text: 'Có lỗi xảy ra khi cập nhật tin nhắn.',
        });
      }
    });
  };

  const handleMarkAsRead = (id: string) => {
    setFeedback(null);
    setConfirmDeleteId(null);
    setActiveActionId(id);
    startRowTransition(async () => {
      try {
        const res = await markAsRead(id);
        if (!res?.success) {
          setFeedback({
            type: 'error',
            text: res?.error || 'Không thể cập nhật trạng thái tin nhắn.',
          });
          return;
        }
        router.refresh();
      } catch (err) {
        console.error(err);
        setFeedback({
          type: 'error',
          text: 'Có lỗi xảy ra khi cập nhật trạng thái.',
        });
      } finally {
        setActiveActionId(null);
      }
    });
  };

  const handleConfirmDelete = (id: string) => {
    setFeedback(null);
    setActiveActionId(id);
    startRowTransition(async () => {
      try {
        const res = await deleteMessage(id);
        if (!res?.success) {
          setFeedback({
            type: 'error',
            text: res?.error || 'Không thể xóa tin nhắn.',
          });
          return;
        }
        setConfirmDeleteId(null);
        setFeedback({
          type: 'success',
          text: 'Đã xóa tin nhắn.',
        });
        router.refresh();
      } catch (err) {
        console.error(err);
        setFeedback({
          type: 'error',
          text: 'Có lỗi xảy ra khi xóa tin nhắn.',
        });
      } finally {
        setActiveActionId(null);
      }
    });
  };

  const tabs: { key: FilterTab; label: string; count: number }[] = [
    { key: 'ALL', label: 'Tất cả', count: counts.all },
    { key: 'UNREAD', label: 'Chưa đọc', count: counts.unread },
    { key: 'READ', label: 'Đã đọc', count: counts.read },
  ];

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Đóng thông báo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Toolbar: Tabs + Search + Mark All Read */}
      <div className="space-y-4 rounded-2xl border border-[#e8dfd0] bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Filter Tabs */}
          <div className="flex flex-wrap gap-2">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#171310] bg-[#171310] text-[#cba858] shadow-xs'
                      : 'border-[#e8dfd0] bg-[#FDFBF7] text-[#171310] hover:border-[#cba858]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                      isActive
                        ? 'bg-[#cba858]/20 text-[#e8cf8f]'
                        : tab.key === 'UNREAD' && tab.count > 0
                          ? 'bg-[#cba858]/25 text-[#8c6f2b]'
                          : 'bg-[#e8dfd0]/70 text-stone-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Bulk Action */}
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={isBulkPending || totalUnreadCount === 0}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#cba858]/50 bg-[#171310] px-4 py-2 text-sm font-semibold text-[#cba858] transition-colors hover:bg-[#cba858] hover:text-[#171310] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            <CheckCheck className="h-4 w-4" />
            <span>
              {isBulkPending
                ? 'Đang xử lý...'
                : `Đánh dấu tất cả đã đọc (${totalUnreadCount})`}
            </span>
          </button>
        </div>

        {/* Search Box */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm trên trang này theo tên, số điện thoại, email hoặc nội dung..."
            className="w-full rounded-lg border border-[#e8dfd0] bg-white py-2 pl-9 pr-9 text-sm text-[#171310] placeholder:text-stone-400 outline-none transition-all focus:border-[#cba858] focus:ring-2 focus:ring-[#cba858]/25"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-[#171310] cursor-pointer"
              aria-label="Xóa tìm kiếm"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-[#cba858]/30 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-[820px] w-full divide-y divide-stone-200/80">
            <thead className="border-b border-[#cba858]/30 bg-[#171310]">
              <tr>
                <th className="px-6 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-[#e8cf8f]">
                  Khách hàng
                </th>
                <th className="px-6 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-[#e8cf8f]">
                  Liên hệ
                </th>
                <th className="w-1/3 px-6 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-[#e8cf8f]">
                  Nội dung
                </th>
                <th className="px-6 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-[#e8cf8f]">
                  Thời gian
                </th>
                <th className="px-6 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-[#e8cf8f]">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200/80 bg-white">
              {filteredMessages.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-10 text-center text-sm text-stone-500"
                  >
                    {messages.length === 0
                      ? 'Chưa có tin nhắn nào ở trang này.'
                      : 'Không tìm thấy tin nhắn nào phù hợp với bộ lọc.'}
                  </td>
                </tr>
              ) : (
                filteredMessages.map((msg) => {
                  const isUnread = msg.status === 'UNREAD';
                  const isBusy = isRowPending && activeActionId === msg.id;
                  const isConfirmingDelete = confirmDeleteId === msg.id;
                  const cleanedPhone = msg.phone?.replace(/\s+/g, '') || '';
                  const hasPhoneDigits =
                    (msg.phone?.replace(/\D/g, '').length ?? 0) > 0;
                  const hasEmail = Boolean(msg.email?.trim());

                  return (
                    <tr
                      key={msg.id}
                      className={
                        isUnread
                          ? 'bg-[#FDFBF7] hover:bg-[#cba858]/10'
                          : 'hover:bg-[#FDFBF7]'
                      }
                    >
                      <td className="px-6 py-4 align-top">
                        <div
                          className={`text-sm ${
                            isUnread
                              ? 'font-bold text-[#171310]'
                              : 'font-medium text-[#171310]'
                          }`}
                        >
                          {msg.name}
                        </div>
                        {isUnread ? (
                          <span className="mt-1 inline-flex items-center rounded-full border border-[#cba858]/50 bg-[#cba858]/20 px-2 py-0.5 text-xs font-semibold text-[#8c6f2b]">
                            Chưa đọc
                          </span>
                        ) : (
                          <span className="mt-1 inline-flex items-center rounded-full border border-stone-200 bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600">
                            Đã đọc
                          </span>
                        )}
                      </td>

                      <td className="px-6 py-4 align-top">
                        <div className="text-sm font-medium text-[#171310]">
                          {msg.phone || 'Không có SĐT'}
                        </div>
                        <div className="break-all text-sm text-stone-500">
                          {msg.email}
                        </div>
                      </td>

                      <td className="px-6 py-4 align-top">
                        <p
                          className={`whitespace-pre-wrap break-words text-sm ${
                            isUnread
                              ? 'font-medium text-[#171310]'
                              : 'text-stone-600'
                          }`}
                        >
                          {msg.message}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 align-top text-sm text-stone-500">
                        {formatVietnamDateTime(new Date(msg.createdAt), 'vi')}
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-right align-top text-sm font-medium">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {hasPhoneDigits && (
                            <a
                              href={`tel:${cleanedPhone}`}
                              title={`Gọi ${msg.phone}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
                            >
                              <Phone className="h-3.5 w-3.5" />
                              <span>Gọi</span>
                            </a>
                          )}

                          {hasPhoneDigits && (
                            <a
                              href={buildZaloUrl(
                                msg.phone,
                                `Xin chào ${msg.name}, 23 Residence xin phản hồi tin nhắn liên hệ của bạn.`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Nhắn Zalo ${msg.phone}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-100"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>Zalo</span>
                            </a>
                          )}

                          {hasEmail && (
                            <a
                              href={`mailto:${msg.email}?subject=${encodeURIComponent('Phản hồi liên hệ từ 23 Residence')}`}
                              title={`Gửi email tới ${msg.email}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#cba858]/40 bg-[#FDFBF7] px-2.5 py-1 text-xs font-medium text-[#8c6f2b] transition-colors hover:bg-[#cba858]/15"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              <span>Email</span>
                            </a>
                          )}

                          {isUnread && (
                            <button
                              type="button"
                              onClick={() => handleMarkAsRead(msg.id)}
                              disabled={isBusy || isBulkPending}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#cba858]/60 bg-[#171310] px-2.5 py-1 text-xs font-medium text-[#cba858] transition-colors hover:bg-[#cba858] hover:text-[#171310] disabled:opacity-50 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Đã đọc</span>
                            </button>
                          )}

                          {isConfirmingDelete ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5">
                              <span className="text-[11px] font-medium text-rose-700">
                                Xóa?
                              </span>
                              <button
                                type="button"
                                onClick={() => handleConfirmDelete(msg.id)}
                                disabled={isBusy || isBulkPending}
                                className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                              >
                                {isBusy ? '...' : 'Xác nhận'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={isBusy}
                                className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                              >
                                Hủy
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(msg.id)}
                              disabled={isBusy || isBulkPending}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Xóa</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e8dfd0] bg-[#FDFBF7] px-5 py-3.5 text-sm">
          <p className="text-xs text-stone-600 tabular-nums">
            Trang <strong className="text-[#171310]">{currentPage}</strong> /{' '}
            <strong className="text-[#171310]">{totalPages}</strong> · Hiển thị{' '}
            <strong className="text-[#171310]">
              {rangeStart}–{rangeEnd}
            </strong>{' '}
            / {totalCount.toLocaleString('vi-VN')} tin nhắn
          </p>

          <div className="flex items-center gap-2">
            {hasPrev ? (
              <Link
                href={`/admin/messages?page=${currentPage - 1}`}
                className="inline-flex items-center gap-1 rounded-lg border border-[#e8dfd0] bg-white px-3 py-1.5 text-xs font-semibold text-[#171310] transition-colors hover:border-[#cba858] hover:bg-[#171310] hover:text-[#cba858]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Trang trước
              </Link>
            ) : (
              <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-[#e8dfd0]/70 bg-stone-100/70 px-3 py-1.5 text-xs font-medium text-stone-400">
                <ChevronLeft className="h-3.5 w-3.5" />
                Trang trước
              </span>
            )}

            {hasNext ? (
              <Link
                href={`/admin/messages?page=${currentPage + 1}`}
                className="inline-flex items-center gap-1 rounded-lg border border-[#cba858]/60 bg-[#171310] px-3 py-1.5 text-xs font-semibold text-[#cba858] transition-colors hover:bg-[#cba858] hover:text-[#171310]"
              >
                Trang sau
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-[#e8dfd0]/70 bg-stone-100/70 px-3 py-1.5 text-xs font-medium text-stone-400">
                Trang sau
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
