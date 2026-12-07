'use client';

import { formatCurrency } from '@/lib/bookingUtils';

interface PaymentInstructionsProps {
  amountDue: number;
  bookingReference?: string;
}

export default function PaymentInstructions({
  amountDue,
  bookingReference,
}: PaymentInstructionsProps) {
  return (
    <section className="rounded-[6px] border border-forest-900/10 bg-white p-6">
      <div className="flex items-baseline justify-between">
        <h3 className="font-display text-lg tracking-tight text-forest-950">How to pay</h3>
        <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-700">
          Pending verification
        </span>
      </div>

      <div className="mt-4 flex items-baseline justify-between border-y border-forest-900/10 py-3">
        <span className="text-[13px] text-forest-600">Amount due</span>
        <span className="text-[18px] font-bold tracking-tight text-forest-950 tabular-nums">{formatCurrency(amountDue)}</span>
      </div>

      <p className="mt-4 text-[14px] leading-6 text-forest-700">
        Message the hotel on WhatsApp for payment details, then send your receipt there. Your stay is confirmed once the payment has been reviewed.
      </p>

      {bookingReference && (
        <p className="mt-3 text-[13px] leading-6 text-forest-600">
          Include your booking reference <span className="font-semibold text-forest-900">{bookingReference}</span> with your receipt.
        </p>
      )}
    </section>
  );
}
