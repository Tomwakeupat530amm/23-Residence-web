'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CopyButton({
  value,
  copyLabel = 'Sao chép',
  copiedLabel = 'Đã chép',
}: {
  value: string;
  copyLabel?: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const markCopied = () => {
    setCopied(true);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 1800);
  };

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        markCopied();
        return;
      }
    } catch {
      // Fallback below for in-app webviews (Zalo/Instagram) or restricted contexts
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      textarea.select();
      textarea.setSelectionRange(0, value.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) {
        markCopied();
      }
    } catch {
      // ignore clipboard errors on restricted contexts
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-live="polite"
      aria-label={copied ? copiedLabel : copyLabel}
      className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-3 py-2 text-xs font-semibold rounded-md border transition-all duration-150 cursor-pointer shrink-0 whitespace-nowrap select-none touch-manipulation active:scale-95 ${
        copied
          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
          : 'border-[#e6d093] text-[#8a6d29] bg-white/90 hover:bg-[#e6d093]/30'
      }`}
    >
      {copied ? (
        <Check size={15} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />
      ) : (
        <Copy size={14} className="shrink-0" aria-hidden="true" />
      )}
      <span>{copied ? copiedLabel : copyLabel}</span>
    </button>
  );
}
