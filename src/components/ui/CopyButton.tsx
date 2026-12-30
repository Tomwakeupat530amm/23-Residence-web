'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CopyButton({
  value,
  copyLabel = 'Copy',
  copiedLabel = 'Đã copy',
}: {
  value: string;
  copyLabel?: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors on restricted contexts
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md border border-[#e6d093] text-[#8a6d29] bg-white/80 hover:bg-[#e6d093]/30 active:scale-95 transition-all cursor-pointer shrink-0"
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      <span>{copied ? copiedLabel : copyLabel}</span>
    </button>
  );
}
