'use client';

import Link from 'next/link';

interface SuccessActionsProps {
  onVerifyPayment: () => void;
  onDownloadReservation: () => void;
  onPrintReservation: () => void;
  isDownloading?: boolean;
}

const secondary =
  'inline-flex items-center justify-center rounded-[4px] border border-forest-900/15 bg-white px-4 py-2.5 text-center text-[14px] font-semibold text-forest-800 transition-colors hover:border-forest-900/30 hover:bg-forest-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 disabled:cursor-not-allowed disabled:opacity-60';

export default function SuccessActions({
  onVerifyPayment,
  onDownloadReservation,
  onPrintReservation,
  isDownloading = false,
}: SuccessActionsProps) {
  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={onVerifyPayment}
        className="btn-gold w-full rounded-[4px] px-4 py-3 text-center text-[14px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2"
      >
        Send payment receipt on WhatsApp
      </button>

      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" onClick={onDownloadReservation} disabled={isDownloading} className={secondary}>
          {isDownloading ? 'Preparing…' : 'Download PDF'}
        </button>
        <button type="button" onClick={onPrintReservation} className={secondary}>
          Print
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <Link href="/" className={secondary}>
          Back home
        </Link>
        <Link href="/#rooms" className={secondary}>
          Browse rooms
        </Link>
      </div>
    </div>
  );
}
