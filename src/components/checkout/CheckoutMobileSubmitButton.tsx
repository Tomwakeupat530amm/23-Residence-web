'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const PENDING_SAFETY_TIMEOUT_MS = 15_000;

export interface CheckoutMobileSubmitButtonProps {
  formId: string;
  label: string;
  pendingLabel: string;
  className?: string;
}

export function CheckoutMobileSubmitButton({
  formId,
  label,
  pendingLabel,
  className,
}: CheckoutMobileSubmitButtonProps) {
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const submitSnapshotRef = useRef<{
    pathname: string;
    search: string;
    alertText: string;
  } | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const clearSafetyTimer = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const resetPending = useCallback(() => {
    clearSafetyTimer();
    pendingRef.current = false;
    submitSnapshotRef.current = null;
    setPending(false);
  }, [clearSafetyTimer]);

  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;

    const handleSubmit = (event: SubmitEvent) => {
      if (pendingRef.current) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (event.defaultPrevented) return;

      const alertEl = document.querySelector('[role="alert"]');
      submitSnapshotRef.current = {
        pathname: window.location.pathname,
        search: window.location.search,
        alertText: alertEl?.textContent ?? '',
      };
      pendingRef.current = true;
      setPending(true);

      clearSafetyTimer();
      timeoutRef.current = window.setTimeout(() => {
        resetPending();
      }, PENDING_SAFETY_TIMEOUT_MS);
    };

    const handleInvalid = () => {
      if (pendingRef.current) {
        resetPending();
      }
    };

    const handlePageShow = () => {
      resetPending();
    };

    form?.addEventListener('submit', handleSubmit);
    form?.addEventListener('invalid', handleInvalid, true);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      form?.removeEventListener('submit', handleSubmit);
      form?.removeEventListener('invalid', handleInvalid, true);
      window.removeEventListener('pageshow', handlePageShow);
      clearSafetyTimer();
    };
  }, [formId, clearSafetyTimer, resetPending]);

  useEffect(() => {
    if (!pending) return;

    const checkForErrorOrRetryRedirect = () => {
      const snap = submitSnapshotRef.current;
      if (!snap) return;

      const alertEl = document.querySelector('[role="alert"]');
      const currentAlertText = alertEl?.textContent ?? '';
      const alertChanged =
        Boolean(alertEl) && currentAlertText !== snap.alertText;
      const samePathErrorRedirect =
        window.location.pathname === snap.pathname &&
        window.location.search !== snap.search;

      if (alertChanged || samePathErrorRedirect) {
        resetPending();
      }
    };

    const observer = new MutationObserver(checkForErrorOrRetryRedirect);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    window.addEventListener('popstate', checkForErrorOrRetryRedirect);

    return () => {
      observer.disconnect();
      window.removeEventListener('popstate', checkForErrorOrRetryRedirect);
    };
  }, [pending, resetPending]);

  return (
    <button
      type="submit"
      form={formId}
      disabled={pending}
      aria-busy={pending}
      className={cn(
        'min-h-[48px] px-3.5 sm:px-5 bg-[#cba858] hover:bg-[#e6c88a] active:scale-[0.98] text-[#171310] font-bold text-[13px] sm:text-sm tracking-wide rounded-sm shrink-0 whitespace-nowrap transition-all cursor-pointer shadow-sm touch-manipulation inline-flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100',
        className
      )}
    >
      {pending && (
        <Loader2
          size={16}
          className="animate-spin shrink-0"
          aria-hidden="true"
        />
      )}
      <span>{pending ? pendingLabel : label}</span>
    </button>
  );
}
