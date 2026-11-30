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
    <div className="rounded-2xl border border-forest-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold-600">Payment</p>
          <h3 className="mt-1 font-display text-xl font-semibold text-forest-900">Confirm your booking</h3>
        </div>
        <span className="rounded-full bg-gold-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-gold-700">
          Pending verification
        </span>
      </div>

      <div className="mt-5 rounded-2xl border border-forest-100 bg-forest-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-forest-500">Amount due</p>
        <p className="mt-1 text-2xl font-semibold text-forest-900">{formatCurrency(amountDue)}</p>
      </div>

      <p className="mt-4 text-sm leading-6 text-forest-600">
        Message the hotel on WhatsApp to receive payment details, then send your payment receipt there. Your reservation is confirmed once the payment has been reviewed.
      </p>

      {bookingReference && (
        <p className="mt-3 text-sm text-forest-500">
          Please include your booking reference <span className="font-semibold text-forest-800">{bookingReference}</span> when you send your receipt.
        </p>
      )}
    </div>
  );
}
