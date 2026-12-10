'use client';

import type { ReceiptData } from '@/lib/receiptGenerator';
import { isSameDayRate, rateLabel, type RateType } from '@/lib/bookingUtils';

const naira = (value: number) =>
  `\u20A6${Number(value || 0).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/**
 * Print-only booking receipt.
 *
 * Rendered after the page content and hidden on screen (`.receipt-print-area`
 * is `display:none` until @media print). When the guest taps Print, the
 * print stylesheet (app/globals.css) hides the whole app and shows only
 * this sheet — a single clean A4 page with the booking specifics, instead
 * of printing the entire confirmation page.
 */
export default function PrintReceipt({
  data,
  rateType,
  numberOfGuests,
}: {
  data: ReceiptData;
  rateType?: RateType | string;
  numberOfGuests?: number;
}) {
  const sameDay = rateType ? isSameDayRate(rateType as RateType) : data.numberOfNights === 0;
  const rate: RateType = (rateType as RateType) || 'NIGHT';
  const stayLabel = sameDay
    ? rateLabel(rate === 'NIGHT' ? 'HALF_DAY' : rate)
    : `${data.numberOfNights} night${data.numberOfNights === 1 ? '' : 's'}`;
  const rateUnit = sameDay ? rateLabel(rate).toLowerCase() : 'per night';

  const rows: Array<[string, string]> = [
    ['Guest', data.guestName],
    ['Email', data.guestEmail],
    ['Phone', data.guestPhone],
    ...(numberOfGuests ? ([['Guests', String(numberOfGuests)]] as Array<[string, string]>) : []),
    ['Room', `${data.roomType} · Room ${data.roomNumber}`],
    ['Stay', stayLabel],
    ['Rate', `${naira(data.pricePerNight)} ${rateUnit}`],
    ['Check-in', `${data.checkInDate} · from 18:00 (6pm)`],
    ['Check-out', sameDay
      ? `${data.checkOutDate} · by 12:00 noon`
      : `${data.checkOutDate} · by 12:00 noon the following day`],
    ['Booking status', data.bookingStatus],
    ['Payment', data.paymentStatus],
  ];

  return (
    <div className="receipt-print-area" aria-hidden="true">
      <div className="receipt-sheet">
        <header className="receipt-head">
          <div>
            <h1>{data.hotelName || 'Kelvina Hotel'}</h1>
            <p>
              {data.hotelAddress}
              {data.hotelPhone ? ` · ${data.hotelPhone}` : ''}
              {data.hotelEmail ? ` · ${data.hotelEmail}` : ''}
            </p>
          </div>
          <div className="receipt-head-right">
            <p className="receipt-kicker">Booking Receipt</p>
            <p className="receipt-issued">Issued {data.issueDate || new Date().toLocaleDateString('en-NG')}</p>
          </div>
        </header>

        <div className="receipt-refband">
          <div>
            <p className="receipt-ref-label">Booking reference</p>
            <p className="receipt-ref-value">{data.invoiceNumber}</p>
          </div>
          <p className="receipt-ref-meta">
            Status: {data.bookingStatus}
            <br />
            Payment: {data.paymentStatus}
          </p>
        </div>

        <table className="receipt-table">
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label}>
                <th>{label}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="receipt-total">
          <span>Total (VAT included)</span>
          <strong>{naira(data.totalAmount)}</strong>
        </div>

        <footer className="receipt-foot">
          <p>Thank you for choosing {data.hotelName || 'Kelvina Hotel'}.</p>
          <p>This receipt is valid only with the original booking confirmation.</p>
          <p>
            Reference {data.invoiceNumber} · Booking #{data.bookingId}
          </p>
        </footer>
      </div>
    </div>
  );
}
