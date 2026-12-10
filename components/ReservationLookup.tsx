'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BedDouble,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  MessageCircle,
  ShieldCheck,
  UserRound,
  Wallet,
} from 'lucide-react';
import { bookingsAPI } from '@/lib/api';
import { generateReceiptPDF, downloadReceiptAsText, ReceiptData } from '@/lib/receiptGenerator';
import { useHotelInfo } from '@/lib/useHotelInfo';
import {
  formatDate,
  formatCurrency,
  isSameDayRate,
  rateLabel,
  roomRateFor,
  parseDateOnly,
  type RateType,
} from '@/lib/bookingUtils';
import clsx from 'clsx';

function cn(...inputs: (string | false | null | undefined)[]) {
  return clsx(...inputs);
}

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
    half_day_price?: string | number | null;
    short_rest_price?: string | number | null;
  };
  check_in: string;
  check_out: string;
  rate_type?: RateType | string;
  number_of_guests?: number;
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
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'PENDING':
      return 'border-amber-200 bg-amber-50 text-amber-700';
    case 'CANCELLED':
    case 'NO_SHOW':
      return 'border-rose-200 bg-rose-50 text-rose-700';
    default:
      return 'border-forest-200 bg-forest-50 text-forest-700';
  }
};

const paymentTone = (status: string) => {
  switch (status?.toUpperCase()) {
    case 'PAID':
    case 'DEPOSIT_PAID':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'REFUNDED':
      return 'border-forest-200 bg-forest-50 text-forest-700';
    default:
      return 'border-amber-200 bg-amber-50 text-amber-700';
  }
};

/** One stay, one label — same-day rates store 0 nights, never show that. */
function staySummary(booking: Booking) {
  const rate = ((booking.rate_type as RateType) || 'NIGHT') as RateType;
  const sameDay = isSameDayRate(rate) || booking.number_of_nights === 0;
  const start = parseDateOnly(booking.check_in);
  const end = parseDateOnly(booking.check_out);
  const calendarNights =
    start && end ? Math.round((end.getTime() - start.getTime()) / 86_400_000) : booking.number_of_nights;
  const nights = sameDay ? 0 : Math.max(1, calendarNights || booking.number_of_nights || 1);
  const rateAmount = roomRateFor(booking.room, rate) || Number(booking.room.price_per_night) || 0;

  return {
    rate,
    sameDay,
    nights,
    rateAmount,
    label: sameDay
      ? rateLabel(rate === 'NIGHT' ? 'HALF_DAY' : rate)
      : `${nights} night${nights !== 1 ? 's' : ''}`,
    unit: sameDay ? rateLabel(rate).toLowerCase() : 'night',
    dateRange:
      start && end && sameDay
        ? formatDate(booking.check_in)
        : `${formatDate(booking.check_in)} → ${formatDate(booking.check_out)}`,
  };
}

function statusMessage(booking: Booking, isPaid: boolean, hotelName: string) {
  const status = (booking.status || '').toUpperCase();
  if (status === 'PENDING' && !isPaid) return 'Pending payment — use Pay via WhatsApp to confirm your stay.';
  if (status === 'CONFIRMED') return 'Confirmed. You can cancel below if your plans change.';
  if (status === 'CHECKED_IN') return 'You are checked in. Enjoy your stay.';
  if (status === 'CHECKED_OUT' || status === 'COMPLETED') return `Your stay is complete. Thank you for choosing ${hotelName}.`;
  if (status === 'CANCELLED') return 'This reservation was cancelled.';
  if (status === 'NO_SHOW') return 'This reservation was marked as a no-show.';
  return '';
}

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
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const railRef = useRef<HTMLDivElement>(null);
  const { hotel } = useHotelInfo();

  const runSearch = async () => {
    setLoading(true);
    setSearched(true);
    setError(null);
    setNotice(null);
    setExpandedId(null);
    setActiveIndex(0);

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
          'We could not search bookings right now. Please try again.',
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
        err?.data?.error || err?.data?.detail || 'Failed to open the payment link.',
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
        err?.data?.error || err?.data?.detail || 'Failed to cancel the reservation.',
      );
    } finally {
      setActionLoading((prev) => ({ ...prev, [booking.id]: false }));
    }
  };

  const handleDownloadReceipt = async (booking: Booking) => {
    const stay = staySummary(booking);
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
      numberOfNights: stay.nights,
      pricePerNight: stay.rateAmount,
      totalAmount: booking.total_price,
      paymentStatus: PAYMENT_STATUS_LABEL[booking.payment_status?.toUpperCase()] || booking.payment_status,
      bookingStatus: BOOKING_STATUS_LABEL[booking.status?.toUpperCase()] || booking.status,
      hotelName: hotel?.name || 'Kelvina Hotel',
      hotelAddress: hotel?.address || 'Port Harcourt, Nigeria',
      hotelPhone: hotel?.phone,
      hotelEmail: hotel?.email,
      issueDate: formatDate(new Date().toISOString()),
      rateType: stay.rate,
      numberOfGuests: booking.number_of_guests,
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
    const proof =
      searchType === 'email'
        ? `email=${encodeURIComponent(booking.guest_email)}`
        : `phone=${encodeURIComponent(booking.guest_phone)}`;
    return `/reservation?id=${booking.id}&${proof}`;
  };

  // ── Side-to-side rail: native snap scroll + arrows/dots ──────────────
  const scrollToCard = useCallback((index: number) => {
    const rail = railRef.current;
    if (!rail) return;
    const card = rail.children[index] as HTMLElement | undefined;
    if (!card) return;
    rail.scrollTo({ left: card.offsetLeft - 4, behavior: 'smooth' });
  }, []);

  const onRailScroll = useCallback(() => {
    const rail = railRef.current;
    if (!rail || bookings.length < 2) return;
    const cards = Array.from(rail.children) as HTMLElement[];
    let nearest = 0;
    let best = Number.POSITIVE_INFINITY;
    cards.forEach((card, i) => {
      const dist = Math.abs(card.offsetLeft - rail.scrollLeft);
      if (dist < best) {
        best = dist;
        nearest = i;
      }
    });
    setActiveIndex(nearest);
  }, [bookings.length]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(onRailScroll);
    };
    rail.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      rail.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [onRailScroll, bookings]);

  const multiple = bookings.length > 1;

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
            <div role="alert" className="mt-6 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200">
              {error}
            </div>
          )}
          {notice && (
            <div role="status" className="mt-6 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-sm text-emerald-100">
              {notice}
            </div>
          )}
        </form>

        {searched && !loading && bookings.length > 0 && (
          <section aria-label="Your reservations">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold-300">
                  {bookings.length} reservation{bookings.length !== 1 ? 's' : ''} found
                </p>
                <h3 className="mt-1.5 font-display text-2xl font-semibold text-white sm:text-3xl">
                  {multiple ? 'Swipe to compare your stays' : 'Your stay'}
                </h3>
              </div>

              {multiple && (
                <div className="flex items-center gap-2">
                  <span className="mr-1 text-xs font-medium tabular-nums text-white/60" aria-live="polite">
                    {activeIndex + 1} of {bookings.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => scrollToCard(Math.max(0, activeIndex - 1))}
                    disabled={activeIndex === 0}
                    aria-label="Previous reservation"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToCard(Math.min(bookings.length - 1, activeIndex + 1))}
                    disabled={activeIndex === bookings.length - 1}
                    aria-label="Next reservation"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-gold-400/60 bg-gold-500/20 text-gold-200 backdrop-blur transition hover:bg-gold-500/30 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              )}
            </div>

            {/* Side-to-side rail: one card + a peek of the next on mobile,
                two-up grid on desktop. Native scroll-snap, no JS hijack. */}
            <div
              ref={railRef}
              role="region"
              aria-roledescription="carousel"
              aria-label="Reservations — scroll sideways to see more"
              tabIndex={0}
              className={cn(
                'reservation-rail flex gap-4 overflow-x-auto pb-2 pt-1',
                multiple ? '-mx-2 px-2 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-2 lg:overflow-visible' : 'lg:grid lg:grid-cols-2',
              )}
            >
              {bookings.map((booking, index) => {
                const status = (booking.status || 'PENDING').toUpperCase();
                const payment = (booking.payment_status || 'UNPAID').toUpperCase();
                const canCancel = status === 'PENDING' || status === 'CONFIRMED';
                const isPaid = payment === 'PAID' || payment === 'DEPOSIT_PAID';
                const stay = staySummary(booking);
                const expanded = expandedId === booking.id;
                const reference = booking.reference || booking.booking_id || `BK${booking.id}`;
                const ideasMessage = statusMessage(booking, isPaid, hotel?.name || 'Kelvina Hotel');

                return (
                  <article
                    key={booking.id}
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`${index + 1} of ${bookings.length}: reservation ${reference}, ${BOOKING_STATUS_LABEL[status] || status}`}
                    className="flex w-[86%] shrink-0 snap-start flex-col overflow-hidden rounded-[24px] border border-forest-100 bg-white shadow-[0_18px_50px_rgba(0,0,0,0.28)] first:ml-0 sm:w-[72%] lg:w-auto"
                  >
                    {/* Header — reference + status at a glance */}
                    <div className="border-b border-gold-200/70 bg-gold-50 px-5 py-4 sm:px-6">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-forest-500">
                            Booking reference
                          </p>
                          <p className="mt-1 truncate font-display text-xl font-semibold tracking-wide text-forest-950 sm:text-2xl" title={reference}>
                            {reference}
                          </p>
                        </div>
                        {multiple && (
                          <span className="shrink-0 rounded-full bg-forest-900 px-2.5 py-1 text-[11px] font-semibold text-gold-300">
                            {index + 1}/{bookings.length}
                          </span>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusTone(status)}`}>
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          {BOOKING_STATUS_LABEL[status] || status}
                        </span>
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${paymentTone(payment)}`}>
                          <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                          {PAYMENT_STATUS_LABEL[payment] || payment}
                        </span>
                      </div>
                    </div>

                    {/* Summary — everything important without scrolling */}
                    <div className="flex flex-1 flex-col px-5 py-5 sm:px-6">
                      <div className="space-y-3.5 text-sm">
                        <p className="flex items-start gap-3">
                          <BedDouble className="mt-0.5 h-4.5 w-4.5 shrink-0 text-gold-600" aria-hidden="true" />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-forest-950">
                              {booking.room.room_type} · Room {booking.room.room_number}
                            </span>
                            <span className="text-forest-700/80">
                              {formatCurrency(stay.rateAmount)} / {stay.unit} · {stay.label}
                            </span>
                          </span>
                        </p>
                        <p className="flex items-start gap-3">
                          <CalendarDays className="mt-0.5 h-4.5 w-4.5 shrink-0 text-gold-600" aria-hidden="true" />
                          <span className="min-w-0">
                            <span className="block font-semibold text-forest-950">{stay.dateRange}</span>
                            <span className="text-forest-700/80">
                              Check-in from 6:00pm · Check-out by 12:00 noon
                            </span>
                          </span>
                        </p>
                        <p className="flex items-start gap-3">
                          <UserRound className="mt-0.5 h-4.5 w-4.5 shrink-0 text-gold-600" aria-hidden="true" />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-forest-950">{booking.guest_name}</span>
                            <span className="text-forest-700/80">
                              {booking.number_of_guests
                                ? `${booking.number_of_guests} guest${booking.number_of_guests !== 1 ? 's' : ''} · `
                                : ''}
                              Total {formatCurrency(booking.total_price)} · VAT included
                            </span>
                          </span>
                        </p>
                      </div>

                      {ideasMessage && (
                        <p className="mt-4 rounded-xl border border-forest-100 bg-forest-50 px-3.5 py-2.5 text-[13px] leading-relaxed text-forest-700">
                          {ideasMessage}
                        </p>
                      )}

                      {/* Details — collapsed by default */}
                      <div className="mt-4 border-t border-forest-100 pt-1">
                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : booking.id)}
                          aria-expanded={expanded}
                          aria-controls={`reservation-details-${booking.id}`}
                          className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-semibold text-forest-900"
                        >
                          {expanded ? 'Hide booking details' : 'View booking details'}
                          <ChevronDown className={cn('h-4 w-4 shrink-0 text-gold-600 transition-transform duration-300', expanded && 'rotate-180')} aria-hidden="true" />
                        </button>

                        <div
                          id={`reservation-details-${booking.id}`}
                          hidden={!expanded}
                          className="grid grid-cols-1 gap-x-6 gap-y-4 pb-2 text-sm sm:grid-cols-2"
                        >
                          <div>
                            <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-forest-500">Guest</h4>
                            <div className="space-y-1 break-words text-forest-700">
                              <p>{booking.guest_name}</p>
                              <p>{booking.guest_email}</p>
                              <p>{booking.guest_phone}</p>
                            </div>
                          </div>
                          <div>
                            <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-forest-500">Room &amp; rate</h4>
                            <div className="space-y-1 text-forest-700">
                              <p>{booking.room.room_number} · {booking.room.room_type}</p>
                              <p>{formatCurrency(stay.rateAmount)} / {stay.unit}</p>
                              <p>{stay.label}</p>
                            </div>
                          </div>
                          <div>
                            <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-forest-500">Stay dates</h4>
                            <div className="space-y-1 text-forest-700">
                              <p>Check-in: {formatDate(booking.check_in)} · from 6:00pm</p>
                              <p>Check-out: {formatDate(booking.check_out)} · by 12:00 noon</p>
                            </div>
                          </div>
                          <div>
                            <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-forest-500">Pricing</h4>
                            <div className="space-y-1 text-forest-700">
                              <p className="font-semibold text-forest-950">{formatCurrency(booking.total_price)}</p>
                              <p>VAT included · booked {formatDate(booking.created_at)}</p>
                              {booking.amount_paid !== undefined && (
                                <p>Amount paid: {formatCurrency(Number(booking.amount_paid))}</p>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Actions — one primary, quiet destructive below */}
                      <div className="mt-auto pt-4">
                        <a
                          href={dashboardHref(booking)}
                          className="btn-gold flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold"
                        >
                          Open reservation dashboard
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </a>

                        <div className="mt-3 grid grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => handleDownloadReceipt(booking)}
                            className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-forest-900/15 bg-white px-4 text-[13px] font-semibold text-forest-900 transition hover:border-gold-500/60 hover:bg-gold-50"
                          >
                            <Download className="h-4 w-4 text-gold-600" aria-hidden="true" />
                            Download
                          </button>

                          {!isPaid ? (
                            <button
                              type="button"
                              onClick={() => handleProceedToPayment(booking)}
                              disabled={actionLoading[booking.id]}
                              className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-emerald-600 px-4 text-[13px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <MessageCircle className="h-4 w-4" aria-hidden="true" />
                              {actionLoading[booking.id] ? 'Opening…' : 'Pay via WhatsApp'}
                            </button>
                          ) : (
                            <div className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 px-4 text-[13px] font-semibold text-emerald-800">
                              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                              Payment received
                            </div>
                          )}
                        </div>

                        {canCancel && (
                          confirmCancelId === booking.id ? (
                            <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4">
                              <p className="text-sm font-medium text-rose-800">Cancel this reservation? This can’t be undone.</p>
                              <div className="mt-3 flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleCancelBooking(booking)}
                                  disabled={actionLoading[booking.id]}
                                  className="min-h-11 flex-1 rounded-full bg-rose-600 px-4 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
                                >
                                  {actionLoading[booking.id] ? 'Cancelling…' : 'Yes, cancel'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(null)}
                                  className="min-h-11 flex-1 rounded-full border border-rose-300 bg-white px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
                                >
                                  Keep it
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(booking.id)}
                              disabled={actionLoading[booking.id]}
                              className="mt-3 min-h-11 w-full text-[13px] font-semibold text-rose-600 underline-offset-4 transition hover:text-rose-700 hover:underline disabled:opacity-50"
                            >
                              {actionLoading[booking.id] ? 'Cancelling…' : 'Cancel reservation'}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {multiple && (
              <div className="mt-4 flex items-center justify-center gap-2" aria-label="Reservation selector">
                {bookings.map((booking, index) => (
                  <button
                    key={booking.id}
                    type="button"
                    onClick={() => scrollToCard(index)}
                    aria-label={`Go to reservation ${index + 1}`}
                    aria-current={index === activeIndex ? 'true' : undefined}
                    className={cn(
                      'flex h-11 items-center justify-center px-1',
                    )}
                  >
                    <span
                      className={cn(
                        'block rounded-full transition-all duration-300',
                        index === activeIndex ? 'h-2.5 w-7 bg-gold-400' : 'h-2.5 w-2.5 bg-white/35 hover:bg-white/60',
                      )}
                    />
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
