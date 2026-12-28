'use client';

import { useFormStatus } from 'react-dom';
import { Loader2 } from 'lucide-react';

export function SubmitBookingButton({
  label,
  pendingLabel,
}: {
  label: string;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full px-8 py-4 bg-text-dark text-white uppercase text-sm tracking-widest font-semibold hover:bg-primary-gold transition-colors duration-300 disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer"
    >
      {pending && <Loader2 size={18} className="animate-spin" />}
      <span>{pending ? pendingLabel : label}</span>
    </button>
  );
}
