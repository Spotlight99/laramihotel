'use client';

import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import { bookingsAPI, roomsAPI, APIValidationError } from '@/lib/api';
import { parseValidationError } from '@/lib/apiErrorHandler';
import { generateReceiptPDF, downloadReceiptAsText, ReceiptData } from '@/lib/receiptGenerator';
import PrintReceipt from '@/components/booking/PrintReceipt';
import { useAuth } from '@/lib/authContext';
import { useHotelInfo } from '@/lib/useHotelInfo';
import { useReservationSummary } from '@/hooks/useReservationSummary';
import { checkRoomAvailability, BookingInfo } from '@/lib/availabilityService';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ReservationSummary from '@/components/booking/ReservationSummary';
import PaymentInstructions from '@/components/booking/PaymentInstructions';
import BookingTimeline from '@/components/booking/BookingTimeline';
import SuccessActions from '@/components/booking/SuccessActions';
import { buildWhatsAppUrl, formatCurrency, formatDate, localDateKey, parseDateOnly, isSameDayRate, rateLabel, roomRateFor } from '@/lib/bookingUtils';
import type { RateType } from '@/lib/bookingUtils';

const BOOKING_DATES_STORAGE_KEY = 'kelvina-booking-dates';

export default function BookingPage() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const { hotel } = useHotelInfo();

  const roomId = searchParams.get('room_id');

  const [room, setRoom] = useState<any>(null);
  const [roomLoading, setRoomLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    guest_name: '',
    guest_email: user?.email || '',
    guest_phone: '',
    number_of_guests: 1,
    special_requests: '',
  });
  const [bookingDates, setBookingDates] = useState({ checkIn: '', checkOut: '' });
  const [rateType, setRateType] = useState<RateType>('NIGHT');
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [backendErrors, setBackendErrors] = useState<{ fieldErrors: Record<string, string[]>; nonFieldErrors: string[] }>({ fieldErrors: {}, nonFieldErrors: [] });
  const [availabilityState, setAvailabilityState] = useState<{ loading: boolean; checked: boolean; available: boolean | null }>({ loading: false, checked: false, available: null });
  const [bookingResult, setBookingResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDownloadingReceipt, setIsDownloadingReceipt] = useState(false);
  const alertRef = useRef<HTMLDivElement | null>(null);
  const reservationSummary = useReservationSummary({
    bookingResult,
    room,
    bookingDates,
    formData,
    hotel,
    rateType,
  });
  const previousRoomIdRef = useRef<string | null>(roomId);
  const availabilityRequestRef = useRef(0);

  const today = localDateKey();
  const getNextDay = (value: string) => {
    const base = parseDateOnly(value);
    if (!base) return today;
    base.setDate(base.getDate() + 1);
    return localDateKey(base);
  };
  const minCheckoutDate = bookingDates.checkIn ? getNextDay(bookingDates.checkIn) : today;
  const sameDay = isSameDayRate(rateType);
  // Same-day stays (half day / short rest) are a single date. The backend
  // blocks that whole calendar day, so we send check_out = check_in + 1 day.
  const effectiveCheckOut = sameDay && bookingDates.checkIn ? getNextDay(bookingDates.checkIn) : bookingDates.checkOut;
  const computedNights = bookingDates.checkIn && effectiveCheckOut
    ? Math.max(1, Math.ceil((new Date(effectiveCheckOut).getTime() - new Date(bookingDates.checkIn).getTime()) / (1000 * 60 * 60 * 24)))
    : 0;
  const selectedRate = roomRateFor(room, rateType);
  const nightlyTotal = sameDay
    ? (bookingDates.checkIn ? selectedRate : 0)
    : (room?.price_per_night ? Number(room.price_per_night) * (computedNights || 1) : 0);
  const estimatedTotal = nightlyTotal;
  // Which rate tiers this room actually offers.
  const rateOptions: { value: RateType; price: number }[] = [
    { value: 'NIGHT', price: Number(room?.price_per_night) || 0 },
  ];
  if (room?.half_day_price != null) rateOptions.push({ value: 'HALF_DAY', price: Number(room.half_day_price) });
  if (room?.short_rest_price != null) rateOptions.push({ value: 'SHORT_REST', price: Number(room.short_rest_price) });
  const buttonLabel = loading
    ? 'Processing reservation...'
    : availabilityState.loading
      ? 'Checking availability...'
      : availabilityState.checked && availabilityState.available === false
        ? 'Unavailable'
        : 'Confirm reservation';

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const initialCheckIn = searchParams.get('check_in')?.trim() || '';
    const initialCheckOut = searchParams.get('check_out')?.trim() || '';

    let storedDates = { checkIn: '', checkOut: '' };
    try {
      const storedValue = window.localStorage.getItem(BOOKING_DATES_STORAGE_KEY);
      if (storedValue) {
        storedDates = JSON.parse(storedValue);
      }
    } catch {
      storedDates = { checkIn: '', checkOut: '' };
    }

    setBookingDates({
      checkIn: initialCheckIn || storedDates.checkIn || '',
      checkOut: initialCheckOut || storedDates.checkOut || '',
    });
  }, [searchParams]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(BOOKING_DATES_STORAGE_KEY, JSON.stringify(bookingDates));
  }, [bookingDates.checkIn, bookingDates.checkOut]);

  useEffect(() => {
    if (roomId) {
      fetchRoom();
    }
  }, [roomId]);

  useEffect(() => {
    if (previousRoomIdRef.current !== roomId) {
      setBackendErrors({ fieldErrors: {}, nonFieldErrors: [] });
      setError(null);
      previousRoomIdRef.current = roomId;
    }
  }, [roomId]);

  useEffect(() => {
    if ((error || backendErrors.nonFieldErrors.length > 0) && (bookingDates.checkIn || bookingDates.checkOut)) {
      setBackendErrors({ fieldErrors: {}, nonFieldErrors: [] });
      setError(null);
    }
  }, [bookingDates.checkIn, bookingDates.checkOut]);

  useEffect(() => {
    if ((error || backendErrors.nonFieldErrors.length > 0) && alertRef.current) {
      requestAnimationFrame(() => {
        alertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [error, backendErrors.nonFieldErrors]);

  useEffect(() => {
    if (!room?.id || !bookingDates.checkIn || !effectiveCheckOut) {
      setAvailabilityState({ loading: false, checked: false, available: null });
      return;
    }

    const checkInDate = new Date(bookingDates.checkIn);
    const checkOutDate = new Date(effectiveCheckOut);

    if (Number.isNaN(checkInDate.getTime()) || Number.isNaN(checkOutDate.getTime()) || checkOutDate <= checkInDate) {
      setAvailabilityState({ loading: false, checked: true, available: false });
      return;
    }

    const requestId = ++availabilityRequestRef.current;
    let isMounted = true;
    setAvailabilityState({ loading: true, checked: false, available: null });

    // Fetch room bookings and check availability using centralized service
    (async () => {
      try {
        const bookings = await bookingsAPI.getRoomBookings(room.id);
        
        if (!isMounted || requestId !== availabilityRequestRef.current) return;

        // Convert to BookingInfo format
        const bookingInfos: BookingInfo[] = bookings.map((booking: any) => ({
          id: booking.id,
          checkIn: booking.check_in,
          checkOut: booking.check_out,
          status: booking.status,
        }));

        // Use centralized availability service
        const result = checkRoomAvailability(bookingInfos, bookingDates.checkIn, effectiveCheckOut);

        if (isMounted && requestId === availabilityRequestRef.current) {
          setAvailabilityState({ loading: false, checked: true, available: result.available });
        }
      } catch (err: any) {
        if (isMounted && requestId === availabilityRequestRef.current) {
          setAvailabilityState({ loading: false, checked: true, available: false });
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [room?.id, bookingDates.checkIn, effectiveCheckOut, rateType, formData.number_of_guests]);

  const fetchRoom = async () => {
    setRoomLoading(true);
    try {
      // Use the shared API helper so we read every page of the catalogue, not
      // just the first. With 20-per-page pagination, a page-one-only fetch
      // would fail to find rooms further down the list.
      const roomsList = await roomsAPI.getAll();
      const roomNum = parseInt(roomId!, 10);
      const found = roomsList.find((r: any) => r.id === roomNum);
      setRoom(found || null);
    } catch {
      setRoom(null);
      setError('Failed to load room information');
    } finally {
      setRoomLoading(false);
    }
  };

  const validateBookingForm = () => {
    const nextErrors: Record<string, string> = {};

    if (!bookingDates.checkIn.trim()) {
      nextErrors.checkIn = sameDay ? 'Please select a date for this stay.' : 'Please select a check-in date.';
    }

    if (!sameDay && !bookingDates.checkOut.trim()) {
      nextErrors.checkOut = 'Please select a check-out date.';
    }

    if (!sameDay && bookingDates.checkIn && bookingDates.checkOut && bookingDates.checkOut <= bookingDates.checkIn) {
      nextErrors.checkOut = 'Check-out date must be after check-in date.';
    }

    if (!formData.guest_name.trim()) {
      nextErrors.guest_name = 'Please enter your full name.';
    }

    if (!formData.guest_email.trim()) {
      nextErrors.guest_email = 'Please enter your email address.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.guest_email)) {
      nextErrors.guest_email = 'Please enter a valid email address.';
    }

    if (!formData.guest_phone.trim()) {
      nextErrors.guest_phone = 'Please enter your phone number.';
    }

    setValidationErrors(nextErrors);
    return nextErrors;
  };

  const availabilityAlertMessage = availabilityState.checked && availabilityState.available === false
    ? 'This room is no longer available for the selected dates. Please choose different dates or another room.'
    : null;

  const alertMessage = backendErrors.nonFieldErrors.length > 0
    ? `${backendErrors.nonFieldErrors[0]} Please choose different dates or another room.`
    : error || availabilityAlertMessage;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setBackendErrors({ fieldErrors: {}, nonFieldErrors: [] });

    const errors = validateBookingForm();
    if (Object.keys(errors).length > 0) {
      setLoading(false);
      return;
    }

    if (availabilityState.checked && availabilityState.available === false) {
      setError('This room is no longer available for the selected dates. Please choose different dates or another room.');
      setLoading(false);
      return;
    }

    try {
      const result = await bookingsAPI.create({
        ...formData,
        room_id: parseInt(roomId!, 10),
        check_in: bookingDates.checkIn,
        check_out: effectiveCheckOut,
        rate_type: rateType,
      });

      setBookingResult(result);
    } catch (error: any) {
      if (error instanceof APIValidationError && error.statusCode === 400) {
        const parsed = parseValidationError(error.data);
        setBackendErrors(parsed);

        if (parsed.nonFieldErrors.length > 0) {
          const availabilityMessage = parsed.nonFieldErrors[0] || 'This room is no longer available for the selected dates.';
          setError(`${availabilityMessage} Please choose different dates or another room.`);
        } else if (Object.keys(parsed.fieldErrors).length > 0) {
          setError('Please review the highlighted fields and try again.');
        } else {
          setError('Something went wrong. Please try again later.');
        }
      } else {
        const message = typeof error?.message === 'string' ? error.message.toLowerCase() : '';
        if (message.includes('fetch') || message.includes('network') || message.includes('timeout') || message.includes('failed to fetch')) {
          setError('Unable to contact the booking server. Please check your internet connection and try again.');
        } else {
          setError('Something went wrong. Please try again later.');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPayment = () => {
    // Always message the hotel (manager_whatsapp) with the booking details.
    // bookingResult.payment_link is the manager->guest payment-link message
    // and must never be used here — it contains no booking reference.
    const whatsappUrl = buildWhatsAppUrl(reservationSummary.whatsappMessage, hotel?.manager_whatsapp);
    if (typeof window !== 'undefined') {
      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handlePrintReservation = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const handleDownloadReceipt = async () => {
    if (!bookingResult?.booking) return;

    setIsDownloadingReceipt(true);

    try {
      // Calculate check-out date
      const checkOutDate = new Date(effectiveCheckOut);
      const checkInDate = new Date(bookingDates.checkIn);
      const numberOfNights = Math.ceil((checkOutDate.getTime() - checkInDate.getTime()) / (1000 * 60 * 60 * 24));

      const receiptData: ReceiptData = {
        bookingId: bookingResult.booking.id,
        invoiceNumber:
          bookingResult.booking.reference ||
          bookingResult.invoice?.invoice_number ||
          `KLV-${bookingResult.booking.id}`,
        guestName: bookingResult.booking.guest_name,
        guestEmail: bookingResult.booking.guest_email,
        guestPhone: bookingResult.booking.guest_phone,
        roomNumber: bookingResult.booking.room.room_number,
        roomType: bookingResult.booking.room.room_type,
        checkInDate: bookingDates.checkIn,
        checkOutDate: effectiveCheckOut,
        numberOfNights: sameDay ? 0 : numberOfNights,
        pricePerNight: selectedRate,
        totalAmount: bookingResult.booking.total_price,
        paymentStatus: bookingResult.booking.payment_status || 'UNPAID',
        bookingStatus: bookingResult.booking.status || 'PENDING',
        hotelName: hotel?.name || 'Kelvina Hotel',
        hotelAddress: hotel?.address || 'Port Harcourt, Nigeria',
        hotelPhone: hotel?.phone,
        hotelEmail: hotel?.email,
        issueDate: new Date().toLocaleDateString('en-NG'),
        rateType,
        numberOfGuests: bookingResult.booking.number_of_guests || formData.number_of_guests,
      };

      // Try PDF first, fall back to text
      const result = await generateReceiptPDF(receiptData);
      if (!result.success) {
        downloadReceiptAsText(receiptData);
      }
    } catch {
      setReceiptError('Could not generate the receipt. Please try again.');
    } finally {
      setIsDownloadingReceipt(false);
    }
  };


  // Shared editorial field styling
  const fieldClass = (hasError: boolean) =>
    `w-full min-w-0 max-w-full rounded-[4px] border bg-white px-3.5 py-3 text-[15px] text-forest-950 outline-none transition-colors placeholder:text-forest-400 focus:ring-2 focus:ring-gold-500/20 ${
      hasError ? 'border-red-400 focus:border-red-500' : 'border-forest-900/15 focus:border-gold-500'
    }`;

  // Booking Confirmation Page
  if (bookingResult) {
    const printReceiptData: ReceiptData = {
      bookingId: bookingResult.booking.id,
      invoiceNumber:
        bookingResult.booking.reference ||
        bookingResult.invoice?.invoice_number ||
        `KLV-${bookingResult.booking.id}`,
      guestName: bookingResult.booking.guest_name,
      guestEmail: bookingResult.booking.guest_email,
      guestPhone: bookingResult.booking.guest_phone,
      roomNumber: bookingResult.booking.room.room_number,
      roomType: bookingResult.booking.room.room_type,
      checkInDate: bookingDates.checkIn,
      checkOutDate: effectiveCheckOut,
      numberOfNights: sameDay ? 0 : reservationSummary.nights || bookingResult.booking.number_of_nights || 0,
      pricePerNight: selectedRate,
      totalAmount: bookingResult.booking.total_price,
      paymentStatus: bookingResult.booking.payment_status || 'UNPAID',
      bookingStatus: bookingResult.booking.status || 'PENDING',
      hotelName: hotel?.name || 'Kelvina Hotel',
      hotelAddress: hotel?.address || 'Port Harcourt, Nigeria',
      hotelPhone: hotel?.phone,
      hotelEmail: hotel?.email,
      issueDate: new Date().toLocaleDateString('en-NG'),
      rateType,
      numberOfGuests: bookingResult.booking.number_of_guests || formData.number_of_guests || reservationSummary.guestCount,
    };
    const paymentPending = (bookingResult.booking.payment_status || 'UNPAID') !== 'PAID';
    const firstName = (reservationSummary.guestName || 'guest').split(' ')[0];

    return (
      <>
        <Navbar />
        <div className="bg-cream pb-24 pt-28">
        <div className="mx-auto max-w-6xl px-5 sm:px-6">
          <header className="mb-10 max-w-2xl">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-600">
              Reservation received
            </p>
            <h1 className="font-display text-3xl font-medium tracking-tight text-forest-950 sm:text-4xl">
              Thank you, {firstName}.
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-forest-700">
              Your room is held and your details are recorded. Send your payment receipt on WhatsApp and we will confirm your stay.
            </p>
          </header>

          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.3fr_0.7fr] lg:gap-14">
            <div className="space-y-8">
              <div className="rounded-[6px] border border-forest-900/10 bg-white p-6 sm:p-7">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-forest-500">Booking reference</p>
                    <p className="mt-1 font-display text-2xl tracking-tight text-forest-950">{reservationSummary.bookingReference}</p>
                  </div>
                  <span
                    className={`self-start rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] ${
                      paymentPending ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {paymentPending ? 'Payment pending' : 'Paid'}
                  </span>
                </div>
                <p className="mt-4 text-sm text-forest-600">
                  Keep this reference — you will need it to look up or cancel your reservation.
                </p>
              </div>

              <ReservationSummary
                roomImage={room?.image_url || room?.image}
                roomName={reservationSummary.roomName}
                roomNumber={reservationSummary.roomNumber}
                roomType={room?.room_type || reservationSummary.roomName}
                guestCount={reservationSummary.guestCount}
                checkIn={bookingDates.checkIn}
                checkOut={effectiveCheckOut}
                nights={reservationSummary.nights}
                roomRate={reservationSummary.roomRate}
                rateLabel={rateLabel(rateType)}
                sameDay={sameDay}
              />

              <BookingTimeline />
            </div>

            <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
              <div className="rounded-[6px] border border-forest-900/10 bg-white p-6">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-forest-500">Amount due</p>
                <p className="mt-1 text-[28px] font-bold tracking-tight text-forest-950 tabular-nums">
                  {formatCurrency(reservationSummary.total)}
                </p>
                <p className="mt-1 text-[12px] text-forest-600">VAT and service included · no booking fees</p>

                <div className="my-6 h-px bg-forest-900/10" />

                <SuccessActions
                  onVerifyPayment={handleVerifyPayment}
                  onDownloadReservation={handleDownloadReceipt}
                  onPrintReservation={handlePrintReservation}
                  isDownloading={isDownloadingReceipt}
                />
                {receiptError && (
                  <p className="mt-3 rounded-[4px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-600">
                    {receiptError}
                  </p>
                )}

                <p className="mt-6 text-[13px] leading-6 text-forest-600">
                  Free cancellation any time before check-in.
                </p>
              </div>

              <PaymentInstructions
                amountDue={reservationSummary.total}
                bookingReference={reservationSummary.bookingReference}
              />
            </aside>
          </div>
        </div>
        </div>
        <PrintReceipt data={printReceiptData} rateType={rateType} numberOfGuests={printReceiptData.numberOfGuests} />
        <Footer />
      </>
    );
  }

  // Booking Form Page
  return (
    <>
      <Navbar />
      <div className="bg-cream pb-24 pt-28">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <header className="mb-10 max-w-2xl">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-600">
            Reservation · Step 2 of 2
          </p>
          <h1 className="font-display text-3xl font-medium tracking-tight text-forest-950 sm:text-4xl">
            Complete your booking
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-forest-700">
            Two minutes, no account needed. You will get a reference to look up or cancel your stay.
          </p>
        </header>

        {alertMessage && (
          <div
            ref={alertRef}
            className="mb-8 rounded-[6px] border border-amber-200 bg-amber-50 p-4"
            role="alert"
            aria-live="polite"
          >
            <div className="flex items-start gap-3">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="mt-0.5 flex-shrink-0 text-amber-600" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
              <div>
                <p className="font-semibold text-amber-900">We could not complete this booking</p>
                <p className="mt-1 text-sm text-amber-800">{alertMessage}</p>
              </div>
            </div>
          </div>
        )}

        {roomLoading ? (
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.35fr_0.65fr] lg:gap-14">
            <div className="space-y-6">
              <div className="skeleton h-[104px] w-full rounded-[6px]" />
              <div className="space-y-4">
                <div className="skeleton h-6 w-40 rounded" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="skeleton h-[74px] rounded-[4px]" />
                  <div className="skeleton h-[74px] rounded-[4px]" />
                </div>
                <div className="skeleton h-[74px] rounded-[4px]" />
                <div className="skeleton h-[74px] rounded-[4px]" />
                <div className="skeleton h-[74px] rounded-[4px]" />
              </div>
            </div>
            <div className="skeleton h-[420px] rounded-[6px]" />
          </div>
        ) : room ? (
          <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.35fr_0.65fr] lg:gap-14">
            <div className="space-y-8">
              {/* Selected room recap */}
              <div className="flex flex-col gap-4 rounded-[6px] border border-forest-900/10 bg-white p-4 sm:flex-row sm:items-center">
                <div className="relative h-[88px] w-full shrink-0 overflow-hidden rounded-[4px] bg-forest-100 sm:w-[120px]">
                  <Image
                    src={room.image_url || 'https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?w=900&q=80&auto=format&fit=crop'}
                    alt={room.room_type}
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-forest-500">Selected room</p>
                  <p className="mt-0.5 font-display text-lg tracking-tight text-forest-950">{room.room_type}</p>
                  <p className="text-[13px] text-forest-600">
                    Room {room.room_number} · {formatCurrency(selectedRate)} {sameDay ? rateLabel(rateType).toLowerCase() : 'per night'} · VAT included
                  </p>
                </div>
                {availabilityState.loading ? (
                  <p className="flex items-center gap-2 text-[13px] text-forest-600" role="status">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-gold-500" />
                    Checking availability…
                  </p>
                ) : availabilityState.checked && availabilityState.available === true ? (
                  <p className="text-[13px] font-medium text-emerald-700">Available for your dates</p>
                ) : availabilityState.checked && availabilityState.available === false ? (
                  <p className="text-[13px] font-medium text-rose-700">Not available for these dates</p>
                ) : null}
              </div>

              {/* Rate type — only shown when the room offers more than overnight */}
              {rateOptions.length > 1 && (
                <section>
                  <h2 className="font-display text-xl tracking-tight text-forest-950">Choose your rate</h2>
                  <p className="mt-1 text-[13px] text-forest-600">
                    Overnight is billed per night. Half day and short rest are a single-day stay.
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {rateOptions.map((option) => {
                      const active = rateType === option.value;
                      return (
                        <button
                          type="button"
                          key={option.value}
                          onClick={() => {
                            setRateType(option.value);
                            setValidationErrors((prev) => ({ ...prev, checkIn: '', checkOut: '' }));
                            setBackendErrors({ fieldErrors: {}, nonFieldErrors: [] });
                            setError(null);
                            setAvailabilityState({ loading: false, checked: false, available: null });
                          }}
                          aria-pressed={active}
                          className={`rounded-[4px] border px-4 py-3 text-left transition ${
                            active
                              ? 'border-forest-900 bg-forest-900 text-white'
                              : 'border-forest-900/15 bg-white text-forest-900 hover:border-forest-900/40'
                          }`}
                        >
                          <span className="block text-[13px] font-semibold">{rateLabel(option.value)}</span>
                          <span className={`mt-1 block text-[15px] font-display tracking-tight ${active ? 'text-white' : 'text-forest-950'}`}>
                            {formatCurrency(option.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Guest details */}
              <section>
                <h2 className="font-display text-xl tracking-tight text-forest-950">Guest details</h2>

                <div className="mt-5 space-y-5">
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 [&>*]:min-w-0">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-forest-700" htmlFor="check-in">{sameDay ? 'Date' : 'Check-in'}</label>
                      <input
                        id="check-in"
                        type="date"
                        min={today}
                        value={bookingDates.checkIn}
                        onChange={(e) => {
                          const nextCheckIn = e.target.value;
                          const nextCheckOut = bookingDates.checkOut && new Date(bookingDates.checkOut) <= new Date(nextCheckIn)
                            ? ''
                            : bookingDates.checkOut;
                          setBookingDates({ checkIn: nextCheckIn, checkOut: nextCheckOut });
                          setValidationErrors((prev) => ({ ...prev, checkIn: '' }));
                          setBackendErrors({ fieldErrors: {}, nonFieldErrors: [] });
                          setError(null);
                          setAvailabilityState({ loading: false, checked: false, available: null });
                        }}
                        className={fieldClass(Boolean(validationErrors.checkIn || backendErrors.fieldErrors.check_in?.length))}
                        aria-describedby="date-help"
                      />
                      {validationErrors.checkIn && <p className="mt-1.5 text-[13px] text-red-600">{validationErrors.checkIn}</p>}
                      {backendErrors.fieldErrors.check_in?.map((msg, idx) => (
                        <p key={idx} className="mt-1.5 text-[13px] text-red-600">{msg}</p>
                      ))}
                    </div>

                    {!sameDay && (
                      <div>
                        <label className="mb-1.5 block text-[13px] font-semibold text-forest-700" htmlFor="check-out">Check-out</label>
                        <input
                          id="check-out"
                          type="date"
                          min={minCheckoutDate}
                          value={bookingDates.checkOut}
                          onChange={(e) => {
                            setBookingDates((prev) => ({ ...prev, checkOut: e.target.value }));
                            setValidationErrors((prev) => ({ ...prev, checkOut: '' }));
                            setBackendErrors({ fieldErrors: {}, nonFieldErrors: [] });
                            setError(null);
                            setAvailabilityState({ loading: false, checked: false, available: null });
                          }}
                          className={fieldClass(Boolean(validationErrors.checkOut || backendErrors.fieldErrors.check_out?.length))}
                          aria-describedby="date-help"
                        />
                        {validationErrors.checkOut && <p className="mt-1.5 text-[13px] text-red-600">{validationErrors.checkOut}</p>}
                        {backendErrors.fieldErrors.check_out?.map((msg, idx) => (
                          <p key={idx} className="mt-1.5 text-[13px] text-red-600">{msg}</p>
                        ))}
                      </div>
                    )}
                  </div>

                  <p id="date-help" className="text-[12px] text-forest-600">
                    {sameDay
                      ? (bookingDates.checkIn ? `${rateLabel(rateType)} on ${formatDate(bookingDates.checkIn)}` : 'Choose a date for this stay.')
                      : computedNights > 0
                        ? `${computedNights} ${computedNights === 1 ? 'night' : 'nights'} · ${formatDate(bookingDates.checkIn)} to ${formatDate(bookingDates.checkOut)}`
                        : 'Choose your arrival and departure dates.'}
                  </p>

                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-forest-700" htmlFor="guest-name">Full name</label>
                    <input
                      id="guest-name"
                      type="text"
                      value={formData.guest_name}
                      onChange={(e) => {
                        setFormData({ ...formData, guest_name: e.target.value });
                        setValidationErrors((prev) => ({ ...prev, guest_name: '' }));
                        setBackendErrors((prev) => ({ ...prev, fieldErrors: { ...prev.fieldErrors, guest_name: [] } }));
                      }}
                      className={fieldClass(Boolean(validationErrors.guest_name || backendErrors.fieldErrors.guest_name?.length))}
                      placeholder="As it appears on your ID"
                      autoComplete="name"
                    />
                    {validationErrors.guest_name && <p className="mt-1.5 text-[13px] text-red-600">{validationErrors.guest_name}</p>}
                    {backendErrors.fieldErrors.guest_name?.map((msg, idx) => (
                      <p key={idx} className="mt-1.5 text-[13px] text-red-600">{msg}</p>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 [&>*]:min-w-0">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-forest-700" htmlFor="guest-email">Email</label>
                      <input
                        id="guest-email"
                        type="email"
                        value={formData.guest_email}
                        onChange={(e) => {
                          setFormData({ ...formData, guest_email: e.target.value });
                          setValidationErrors((prev) => ({ ...prev, guest_email: '' }));
                          setBackendErrors((prev) => ({ ...prev, fieldErrors: { ...prev.fieldErrors, guest_email: [] } }));
                        }}
                        className={fieldClass(Boolean(validationErrors.guest_email || backendErrors.fieldErrors.guest_email?.length))}
                        placeholder="you@example.com"
                        autoComplete="email"
                      />
                      {validationErrors.guest_email && <p className="mt-1.5 text-[13px] text-red-600">{validationErrors.guest_email}</p>}
                      {backendErrors.fieldErrors.guest_email?.map((msg, idx) => (
                        <p key={idx} className="mt-1.5 text-[13px] text-red-600">{msg}</p>
                      ))}
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-forest-700" htmlFor="guest-phone">Phone</label>
                      <input
                        id="guest-phone"
                        type="tel"
                        value={formData.guest_phone}
                        onChange={(e) => {
                          setFormData({ ...formData, guest_phone: e.target.value });
                          setValidationErrors((prev) => ({ ...prev, guest_phone: '' }));
                          setBackendErrors((prev) => ({ ...prev, fieldErrors: { ...prev.fieldErrors, guest_phone: [] } }));
                        }}
                        className={fieldClass(Boolean(validationErrors.guest_phone || backendErrors.fieldErrors.guest_phone?.length))}
                        placeholder="+234 800 000 0000"
                        autoComplete="tel"
                      />
                      {validationErrors.guest_phone && <p className="mt-1.5 text-[13px] text-red-600">{validationErrors.guest_phone}</p>}
                      {backendErrors.fieldErrors.guest_phone?.map((msg, idx) => (
                        <p key={idx} className="mt-1.5 text-[13px] text-red-600">{msg}</p>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 [&>*]:min-w-0">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-forest-700" htmlFor="guest-count">Guests</label>
                      <select
                        id="guest-count"
                        value={formData.number_of_guests}
                        onChange={(e) => {
                          setFormData({ ...formData, number_of_guests: parseInt(e.target.value, 10) });
                          setBackendErrors({ fieldErrors: {}, nonFieldErrors: [] });
                          setError(null);
                          setAvailabilityState({ loading: false, checked: false, available: null });
                        }}
                        className="w-full rounded-[4px] border border-forest-900/15 bg-white px-3.5 py-3 text-[15px] text-forest-950 outline-none transition-colors focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20"
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>{n} {n === 1 ? 'guest' : 'guests'}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-forest-700" htmlFor="special-requests">Special requests <span className="font-normal text-forest-500">(optional)</span></label>
                      <input
                        id="special-requests"
                        type="text"
                        value={formData.special_requests}
                        onChange={(e) => setFormData({ ...formData, special_requests: e.target.value })}
                        placeholder="Late check-in, extra bed, quiet room…"
                        className="w-full rounded-[4px] border border-forest-900/15 bg-white px-3.5 py-3 text-[15px] text-forest-950 outline-none transition-colors placeholder:text-forest-400 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20"
                      />
                    </div>
                  </div>
                </div>
              </section>

              <p className="text-[13px] leading-6 text-forest-600">
                Free cancellation any time before check-in. No booking fees.
              </p>
            </div>

            <aside className="lg:sticky lg:top-24 lg:self-start">
              <div className="overflow-hidden rounded-[6px] border border-forest-900/10 bg-white">
                <div className="relative h-[180px] w-full bg-forest-100">
                  <Image
                    src={room.image_url || 'https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?w=900&q=80&auto=format&fit=crop'}
                    alt={room.room_type}
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="p-6">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-forest-500">Your stay</p>
                  <p className="mt-1 font-display text-xl tracking-tight text-forest-950">{room.room_type}</p>
                  <p className="text-[13px] text-forest-600">Room {room.room_number}</p>

                  <dl className="mt-5 space-y-0 text-[14px]">
                    <div className="flex items-center justify-between border-t border-forest-900/10 py-2.5">
                      <dt className="text-forest-600">{sameDay ? 'Date' : 'Check-in'}</dt>
                      <dd className="font-medium text-forest-950">{bookingDates.checkIn ? formatDate(bookingDates.checkIn) : 'Select date'}</dd>
                    </div>
                    {!sameDay && (
                      <div className="flex items-center justify-between border-t border-forest-900/10 py-2.5">
                        <dt className="text-forest-600">Check-out</dt>
                        <dd className="font-medium text-forest-950">{bookingDates.checkOut ? formatDate(bookingDates.checkOut) : 'Select date'}</dd>
                      </div>
                    )}
                    <div className="flex items-center justify-between border-t border-forest-900/10 py-2.5">
                      <dt className="text-forest-600">{sameDay ? 'Duration' : 'Nights'}</dt>
                      <dd className="font-medium text-forest-950">{sameDay ? rateLabel(rateType) : (computedNights || 0)}</dd>
                    </div>
                    <div className="flex items-center justify-between border-t border-forest-900/10 py-2.5">
                      <dt className="text-forest-600">Guests</dt>
                      <dd className="font-medium text-forest-950">{formData.number_of_guests}</dd>
                    </div>
                    <div className="flex items-center justify-between border-t border-forest-900/10 py-2.5">
                      <dt className="text-forest-600">{sameDay ? 'Rate' : 'Rate per night'}</dt>
                      <dd className="font-medium text-forest-950">{formatCurrency(selectedRate)}</dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex items-end justify-between border-t border-forest-900/20 pt-4">
                    <div>
                      <p className="text-[13px] font-semibold text-forest-700">Total</p>
                      <p className="text-[12px] text-forest-600">VAT included</p>
                    </div>
                    <p className="text-[22px] font-bold tracking-tight text-forest-950 tabular-nums">{formatCurrency(estimatedTotal)}</p>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || availabilityState.loading || (availabilityState.checked && availabilityState.available === false)}
                    className="btn-gold mt-5 w-full rounded-[4px] px-6 py-3.5 text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {buttonLabel}
                  </button>
                </div>
              </div>
            </aside>
          </div>
          </form>
        ) : (
          <div className="rounded-[6px] border border-forest-900/10 bg-white p-10 text-center">
            <p className="font-display text-lg text-forest-950">We could not load that room</p>
            <p className="mt-2 text-sm text-forest-600">Please return to the rooms list and choose again.</p>
            <a href="/#rooms" className="btn-gold mt-6 inline-block rounded-[4px] px-6 py-2.5 text-sm font-semibold">
              Back to rooms
            </a>
          </div>
        )}
      </div>
      </div>
      <Footer />
    </>
  );
}
