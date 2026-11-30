'use client';

import { useState } from 'react';
import { bookingsAPI } from '@/lib/api';
import { generateReceiptPDF, downloadReceiptAsText, ReceiptData } from '@/lib/receiptGenerator';
import { useHotelInfo } from '@/lib/useHotelInfo';
import { formatDate, formatCurrency } from '@/lib/bookingUtils';

interface Booking {
  id: number;
  booking_id?: string;
  reference?: string;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  room: {
    id: number;
    room_number: string;
    room_type: string;
    price_per_night: number;
  };
  check_in: string;
  check_out: string;
  status: string;
  payment_status: string;
  total_price: number;
  amount_paid?: number;
  number_of_nights: number;
  created_at: string;
}

const BOOKING_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Pending payment',
  CONFIRMED: 'Confirmed',
  CHECKED_IN: 'Checked in',
  CHECKED_OUT: 'Checked out',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No show',
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  UNPAID: 'Payment due',
  DEPOSIT_PAID: 'Deposit paid',
  PAID: 'Paid',
  REFUNDED: 'Refunded',
};

const statusTone = (status: string) => {
  switch (status?.toUpperCase()) {
    case 'CONFIRMED':
    case 'CHECKED_IN':
    case 'COMPLETED':
    case 'CHECKED_OUT':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'PENDING':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'CANCELLED':
    case 'NO_SHOW':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-forest-50 text-forest-700 border-forest-200';
  }
};

const paymentTone = (status: string) => {
  switch (status?.toUpperCase()) {
    case 'PAID':
    case 'DEPOSIT_PAID':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'REFUNDED':
      return 'bg-forest-50 text-forest-700 border-forest-200';
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200';
  }
};

export default function ReservationLookup() {
  const [searchType, setSearchType] = useState<'email' | 'phone'>('email');
  const [searchValue, setSearchValue] = useState('');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<{ [key: number]: boolean }>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const { hotel } = useHotelInfo();

  const runSearch = async () => {
    setLoading(true);
    setSearched(true);
    setError(null);
    setNotice(null);

    try {
      const results: Booking[] =
        searchType === 'email'
          ? await bookingsAPI.search(searchValue.trim())
          : await bookingsAPI.search('', searchValue.trim());

      setBookings(results);
      if (results.length === 0) {
        setError('No bookings found for that email or phone number.');
      }
    } catch (err: any) {
      setError(
        err?.data?.error ||
          err?.data?.detail ||
          'We could not search bookings right now. Please try again.'
      );
      setBookings([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchValue.trim()) return;
    runSearch();
  };

  const handleProceedToPayment = async (booking: Booking) => {
    setActionLoading((prev) => ({ ...prev, [booking.id]: true }));
    setNotice(null);
    setError(null);
    try {
      const result = await bookingsAPI.getPaymentLink(booking.id, {
        email: booking.guest_email,
        phone: booking.guest_phone,
      });
      if (result.payment_link) {
        window.open(result.payment_link, '_blank', 'noopener,noreferrer');
      } else {
        setError('Could not open the WhatsApp payment link. Please try again.');
      }
    } catch (err: any) {
      setError(
        err?.data?.error || err?.data?.detail || 'Failed to open the payment link.'
      );
    } finally {
      setActionLoading((prev) => ({ ...prev, [booking.id]: false }));
    }
  };

  const handleCancelBooking = async (booking: Booking) => {
    setConfirmCancelId(null);
    setActionLoading((prev) => ({ ...prev, [booking.id]: true }));
    setNotice(null);
    setError(null);
    try {
      await bookingsAPI.cancel(booking.id, {
        email: booking.guest_email,
        phone: booking.guest_phone,
      });
      setNotice(`Reservation ${booking.reference || booking.booking_id || booking.id} was cancelled.`);
      await runSearch();
    } catch (err: any) {
      setError(
        err?.data?.error || err?.data?.detail || 'Failed to cancel the reservation.'
      );
    } finally {
      setActionLoading((prev) => ({ ...prev, [booking.id]: false }));
    }
  };

  const handleDownloadReceipt = async (booking: Booking) => {
    const receiptData: ReceiptData = {
      bookingId: booking.id,
      invoiceNumber: booking.reference || booking.booking_id || `INV-${booking.id}`,
      guestName: booking.guest_name,
      guestEmail: booking.guest_email,
      guestPhone: booking.guest_phone,
      roomNumber: booking.room.room_number,
      roomType: booking.room.room_type,
      checkInDate: formatDate(booking.check_in),
      checkOutDate: formatDate(booking.check_out),
      numberOfNights: booking.number_of_nights,
      pricePerNight: booking.room.price_per_night,
      totalAmount: booking.total_price,
      paymentStatus: PAYMENT_STATUS_LABEL[booking.payment_status?.toUpperCase()] || booking.payment_status,
      bookingStatus: BOOKING_STATUS_LABEL[booking.status?.toUpperCase()] || booking.status,
      hotelName: hotel?.name || 'Kelvina Holiday Hotel',
      hotelAddress: hotel?.address || 'Port Harcourt, Nigeria',
      hotelPhone: hotel?.phone,
      hotelEmail: hotel?.email,
      issueDate: formatDate(new Date().toISOString()),
    };

    try {
      const result = await generateReceiptPDF(receiptData);
      if (!result.success) {
        downloadReceiptAsText(receiptData);
      }
    } catch {
      downloadReceiptAsText(receiptData);
    }
  };

  const dashboardHref = (booking: Booking) => {
    const proof = searchType === 'email'
      ? `email=${encodeURIComponent(booking.guest_email)}`
      : `phone=${encodeURIComponent(booking.guest_phone)}`;
    return `/reservation?id=${booking.id}&${proof}`;
  };

  return (
    <div id="check-reservation" className="py-8 sm:py-12">
      <div className="mx-auto max-w-5xl px-2 sm:px-6">
        <div className="mb-10 text-center sm:mb-12">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.35em] text-gold-400/90">
            Manage Your Booking
          </p>
          <h2 className="mb-4 font-display text-4xl font-semibold text-white sm:text-5xl">
            Check Your Reservation
          </h2>
          <p className="mx-auto max-w-2xl text-base leading-8 text-white/70 sm:text-lg">
            Enter the email address or phone number you booked with to view, manage, or download your reservation.
          </p>
        </div>

        <form onSubmit={handleSearch} className="mb-12 overflow-hidden rounded-[28px] border border-white/10 bg-white/10 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.25)] backdrop-blur-xl sm:p-8 lg:p-10">
          <h3 className="mb-6 font-display text-xl font-semibold text-white">Search your reservation</h3>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1.6fr_auto] lg:gap-5">
            <div>
              <label htmlFor="lookup-type" className="mb-2 block text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Search by</label>
              <select
                id="lookup-type"
                value={searchType}
                onChange={(e) => {
                  setSearchType(e.target.value as 'email' | 'phone');
                  setSearchValue('');
                  setError(null);
                }}
                className="w-full rounded-2xl border border-white/15 bg-white/10 px-4 py-3.5 text-sm text-white outline-none transition focus:border-gold-400 focus:ring-2 focus:ring-gold-400/30"
              >
                <option value="email" className="bg-forest-950 text-white">Email address</option>
                <option value="phone" className="bg-forest-950 text-white">Phone number</option>
              </select>
            </div>

            <div>
              <label htmlFor="lookup-value" className="mb-2 block text-sm font-semibold uppercase tracking-[0.2em] text-white/70">
                {searchType === 'email' ? 'Email address' : 'Phone number'}
              </label>
              <input
                id="lookup-value"
                type={searchType === 'email' ? 'email' : 'tel'}
                autoComplete={searchType === 'email' ? 'email' : 'tel'}
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder={searchType === 'email' ? 'your@email.com' : '+234 800 000 0000'}
                required
                className="w-full rounded-2xl border border-white/15 bg-white/10 px-4 py-3.5 text-sm text-white placeholder-white/40 outline-none transition focus:border-gold-400 focus:ring-2 focus:ring-gold-400/30"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-2xl bg-gradient-to-r from-gold-500 via-gold-400 to-gold-600 px-6 py-3.5 font-display text-sm font-semibold uppercase tracking-[0.2em] text-forest-950 shadow-[0_12px_30px_rgba(201,144,26,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_rgba(201,144,26,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? 'Searching…' : 'Search'}
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-6 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200">
              {error}
            </div>
          )}
          {notice && (
            <div className="mt-6 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-sm text-emerald-100">
              {notice}
            </div>
          )}
        </form>

        {searched && !loading && bookings.length > 0 && (
          <div>
            <h3 className="mb-8 font-display text-2xl font-semibold text-forest-900">
              {bookings.length} reservation{bookings.length !== 1 ? 's' : ''} found
            </h3>

            <div className="space-y-6">
              {bookings.map((booking) => {
                const status = (booking.status || 'PENDING').toUpperCase();
                const payment = (booking.payment_status || 'UNPAID').toUpperCase();
                const canCancel = status === 'PENDING' || status === 'CONFIRMED';
                const isPaid = payment === 'PAID' || payment === 'DEPOSIT_PAID';

                return (
                  <div key={booking.id} className="overflow-hidden rounded-2xl border border-forest-100 bg-white shadow-lg">
                    <div className="border-b border-gold-200 bg-gold-50 p-6">
                      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div>
                          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-forest-500">Booking reference</p>
                          <p className="font-display text-2xl font-semibold text-forest-900">
                            {booking.reference || booking.booking_id || `BK${booking.id}`}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3">
                          <span className={`rounded-full border px-4 py-2 text-sm font-semibold ${statusTone(status)}`}>
                            {BOOKING_STATUS_LABEL[status] || status}
                          </span>
                          <span className={`rounded-full border px-4 py-2 text-sm font-semibold ${paymentTone(payment)}`}>
                            {PAYMENT_STATUS_LABEL[payment] || payment}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-6">
                      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2">
                        <div>
                          <h4 className="mb-3 font-semibold text-forest-900">Guest</h4>
                          <div className="space-y-2 text-sm text-forest-700">
                            <p>{booking.guest_name}</p>
                            <p>{booking.guest_email}</p>
                            <p>{booking.guest_phone}</p>
                          </div>
                        </div>

                        <div>
                          <h4 className="mb-3 font-semibold text-forest-900">Room</h4>
                          <div className="space-y-2 text-sm text-forest-700">
                            <p>{booking.room.room_number} · {booking.room.room_type}</p>
                            <p>{formatCurrency(booking.room.price_per_night)} / night</p>
                            <p>{booking.number_of_nights} night{booking.number_of_nights !== 1 ? 's' : ''}</p>
                          </div>
                        </div>

                        <div>
                          <h4 className="mb-3 font-semibold text-forest-900">Stay dates</h4>
                          <div className="space-y-2 text-sm text-forest-700">
                            <p>Check-in: {formatDate(booking.check_in)}</p>
                            <p>Check-out: {formatDate(booking.check_out)}</p>
                          </div>
                        </div>

                        <div>
                          <h4 className="mb-3 font-semibold text-forest-900">Pricing</h4>
                          <div className="space-y-2 text-sm text-forest-700">
                            <p className="font-semibold text-forest-900">{formatCurrency(booking.total_price)}</p>
                            <p>VAT included · booked {formatDate(booking.created_at)}</p>
                          </div>
                        </div>
                      </div>

                      <div className="mb-6 flex justify-center">
                        <a
                          href={dashboardHref(booking)}
                          className="inline-flex items-center justify-center rounded-full bg-gold-500 px-6 py-3 text-sm font-semibold text-forest-950 transition hover:bg-gold-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
                        >
                          Open reservation dashboard
                        </a>
                      </div>

                      <div className="border-t border-forest-100 pt-6">
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <button
                            onClick={() => handleDownloadReceipt(booking)}
                            className="flex items-center justify-center rounded-lg border-2 border-gold-400 bg-gold-50 px-4 py-3 text-sm font-semibold text-forest-900 transition-colors hover:bg-gold-100"
                          >
                            Download reservation
                          </button>

                          {!isPaid ? (
                            <button
                              onClick={() => handleProceedToPayment(booking)}
                              disabled={actionLoading[booking.id]}
                              className="flex items-center justify-center rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {actionLoading[booking.id] ? 'Opening…' : 'Pay via WhatsApp'}
                            </button>
                          ) : (
                            <div className="flex items-center justify-center rounded-lg border-2 border-emerald-400 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
                              Payment received
                            </div>
                          )}

                          {canCancel && (
                            confirmCancelId === booking.id ? (
                              <div className="flex items-center justify-between gap-3 rounded-lg border-2 border-rose-300 bg-rose-50 px-4 py-3 md:col-span-2">
                                <span className="text-sm text-rose-800">Cancel this reservation? This can’t be undone.</span>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => handleCancelBooking(booking)}
                                    disabled={actionLoading[booking.id]}
                                    className="rounded-md bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                                  >
                                    Yes, cancel
                                  </button>
                                  <button
                                    onClick={() => setConfirmCancelId(null)}
                                    className="rounded-md border border-rose-300 bg-white px-3 py-1.5 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                                  >
                                    Keep it
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                onClick={() => setConfirmCancelId(booking.id)}
                                disabled={actionLoading[booking.id]}
                                className="flex items-center justify-center rounded-lg border-2 border-rose-500 px-4 py-3 text-sm font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50 md:col-span-2"
                              >
                                {actionLoading[booking.id] ? 'Cancelling…' : 'Cancel reservation'}
                              </button>
                            )
                          )}
                        </div>

                        <div className="mt-4 rounded-lg border border-forest-100 bg-forest-50 p-3 text-xs text-forest-600">
                          {status === 'PENDING' && !isPaid && (
                            <p>Your booking is pending payment. Pay via WhatsApp to confirm your reservation.</p>
                          )}
                          {status === 'CONFIRMED' && (
                            <p>Your booking is confirmed. You can cancel it here if your plans change.</p>
                          )}
                          {status === 'CHECKED_IN' && <p>You are checked in. Enjoy your stay.</p>}
                          {(status === 'CHECKED_OUT' || status === 'COMPLETED') && (
                            <p>Your stay is complete. Thank you for choosing {hotel?.name || 'Kelvina Holiday Hotel'}.</p>
                          )}
                          {status === 'CANCELLED' && <p>This reservation was cancelled.</p>}
                          {status === 'NO_SHOW' && <p>This reservation was marked as a no-show.</p>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
