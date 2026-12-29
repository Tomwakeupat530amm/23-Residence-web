'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  CheckCheck,
  Mail,
  MessageCircle,
  Phone,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  markAsRead,
  deleteMessage,
  markAllMessagesRead,
} from './actions';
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
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export default function MessagesClient({ messages }: Props) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeActionId, setActiveActionId] = useState<string | null>(null);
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
      const haystackRaw = `${msg.name} ${phoneStr} ${msg.email} ${msg.message}`.toLowerCase();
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

  const handleMarkAllRead = () => {
    if (counts.unread === 0) return;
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

  const handleDelete = (id: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa tin nhắn này?')) return;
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
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100"
            aria-label="Đóng thông báo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Toolbar: Tabs + Search + Mark All Read */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 space-y-4">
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
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary-gold text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : tab.key === 'UNREAD' && tab.count > 0
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-white text-gray-600'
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
            disabled={isBulkPending || counts.unread === 0}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" />
            <span>
              {isBulkPending ? 'Đang xử lý...' : 'Đánh dấu tất cả đã đọc'}
            </span>
          </button>
        </div>

        {/* Search Box */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên, số điện thoại, email hoặc nội dung tin nhắn..."
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-9 text-sm text-gray-900 placeholder:text-gray-400 focus:border-primary-gold focus:outline-none focus:ring-2 focus:ring-primary-gold/30"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              aria-label="Xóa tìm kiếm"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white shadow-sm border border-gray-100 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-[820px] w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Khách hàng
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Liên hệ
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/3">
                  Nội dung
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Thời gian
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredMessages.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-10 text-center text-sm text-gray-500"
                  >
                    {messages.length === 0
                      ? 'Chưa có tin nhắn nào.'
                      : 'Không tìm thấy tin nhắn nào phù hợp với bộ lọc.'}
                  </td>
                </tr>
              ) : (
                filteredMessages.map((msg) => {
                  const isUnread = msg.status === 'UNREAD';
                  const isBusy = isRowPending && activeActionId === msg.id;
                  const cleanedPhone = msg.phone?.replace(/\s+/g, '') || '';
                  const hasPhoneDigits =
                    (msg.phone?.replace(/\D/g, '').length ?? 0) > 0;
                  const hasEmail = Boolean(msg.email?.trim());

                  return (
                    <tr
                      key={msg.id}
                      className={
                        isUnread
                          ? 'bg-blue-50/40 hover:bg-blue-50/70'
                          : 'hover:bg-gray-50'
                      }
                    >
                      <td className="px-6 py-4 align-top">
                        <div
                          className={`text-sm ${
                            isUnread
                              ? 'font-bold text-gray-900'
                              : 'font-medium text-gray-900'
                          }`}
                        >
                          {msg.name}
                        </div>
                        {isUnread ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 mt-1">
                            Chưa đọc
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600 mt-1">
                            Đã đọc
                          </span>
                        )}
                      </td>

                      <td className="px-6 py-4 align-top">
                        <div className="text-sm text-gray-900">
                          {msg.phone || 'Không có SĐT'}
                        </div>
                        <div className="text-sm text-gray-500 break-all">
                          {msg.email}
                        </div>
                      </td>

                      <td className="px-6 py-4 align-top">
                        <p
                          className={`text-sm whitespace-pre-wrap break-words ${
                            isUnread
                              ? 'font-medium text-gray-900'
                              : 'text-gray-600'
                          }`}
                        >
                          {msg.message}
                        </p>
                      </td>

                      <td className="px-6 py-4 align-top whitespace-nowrap text-sm text-gray-500">
                        {formatVietnamDateTime(new Date(msg.createdAt), 'vi')}
                      </td>

                      <td className="px-6 py-4 align-top whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {hasPhoneDigits && (
                            <a
                              href={`tel:${cleanedPhone}`}
                              title={`Gọi ${msg.phone}`}
                              className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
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
                              className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 transition-colors"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>Zalo</span>
                            </a>
                          )}

                          {hasEmail && (
                            <a
                              href={`mailto:${msg.email}?subject=${encodeURIComponent('Phản hồi liên hệ từ 23 Residence')}`}
                              title={`Gửi email tới ${msg.email}`}
                              className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition-colors"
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
                              className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 transition-colors"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Đã đọc</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDelete(msg.id)}
                            disabled={isBusy || isBulkPending}
                            className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 disabled:opacity-50 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
