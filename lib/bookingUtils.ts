'use client';

// Nigeria VAT is 7.5%. Room rates are quoted VAT-INCLUSIVE, so the guest pays
// exactly rate x nights and the VAT is a portion embedded in that total (shown
// on receipts as "includes VAT"). The backend is the single source of truth for
// money; these helpers only mirror the same rule for display.
export const VAT_RATE = 0.075;

export function calculateNights(checkIn: string, checkOut: string) {
  if (!checkIn || !checkOut) return 0;

  const start = parseDateOnly(checkIn);
  const end = parseDateOnly(checkOut);

  if (!start || !end) return 0;

  return Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
}

/**
 * Parse a 'YYYY-MM-DD' date string as a *local* date. `new Date('2026-12-05')`
 * is parsed as UTC midnight, which renders as the previous day anywhere west of
 * UTC — the off-by-one bug. Appending a time keeps it in local time.
 */
export function parseDateOnly(value: string): Date | null {
  if (!value) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value;
  const parsed = new Date(dateOnly);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Today's date as a local 'YYYY-MM-DD' key (not UTC). */
export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDate(value: string) {
  const parsed = parseDateOnly(value);
  if (!parsed) return value || '—';
  return parsed.toLocaleDateString('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function calculateSubtotal(pricePerNight: number, nights: number) {
  return Math.max(0, pricePerNight * nights);
}

export type RateType = 'NIGHT' | 'HALF_DAY' | 'SHORT_REST';

/** Same-day rates are charged once for one calendar day, not per night. */
export function isSameDayRate(rateType: RateType) {
  return rateType === 'HALF_DAY' || rateType === 'SHORT_REST';
}

export function rateLabel(rateType: RateType) {
  switch (rateType) {
    case 'HALF_DAY':
      return 'Half day · 4 hours';
    case 'SHORT_REST':
      return 'Short rest';
    default:
      return 'Overnight';
  }
}

/** The amount a room charges for one unit of the given rate type. */
export function roomRateFor(room: any, rateType: RateType) {
  if (!room) return 0;
  if (rateType === 'HALF_DAY') return Number(room.half_day_price) || 0;
  if (rateType === 'SHORT_REST') return Number(room.short_rest_price) || 0;
  return Number(room.price_per_night) || 0;
}

/** The VAT portion embedded in a VAT-inclusive total (display only). */
export function calculateVatIncluded(total: number, vatRate = VAT_RATE) {
  return total - total / (1 + vatRate);
}

export function generateBookingReference(id?: number | string, prefix = 'KLV') {
  // Prefer the server-issued random reference. This fallback is only used when
  // a booking has no reference yet (e.g. an optimistic preview).
  if (id === undefined || id === null || id === '') return `${prefix}-000000`;
  return `${prefix}-${String(id).padStart(6, '0')}`;
}

export function generateWhatsAppMessage({
  bookingReference,
  guestName,
  roomName,
  roomNumber,
  checkIn,
  checkOut,
  numberOfGuests,
  total,
}: {
  bookingReference: string;
  guestName: string;
  roomName: string;
  roomNumber?: string;
  checkIn: string;
  checkOut: string;
  numberOfGuests?: number;
  total?: number;
}) {
  // Sent when the guest taps “Message hotel on WhatsApp to pay” right
  // after reserving — payment has NOT happened yet at this point, so the
  // message asks for payment details and promises the receipt next.
  const lines = [
    'Hello Kelvina Hotel,',
    'I just booked online and would like to pay.',
    '',
    `Booking Reference: ${bookingReference}`,
    `Guest: ${guestName}`,
    `Room: ${roomName}${roomNumber ? ` (Room ${roomNumber})` : ''}`,
    `Check-in: ${formatDate(checkIn)}`,
    `Check-out: ${formatDate(checkOut)}`,
  ];
  if (numberOfGuests) lines.push(`Guests: ${numberOfGuests}`);
  if (total) lines.push(`Amount due: ${formatCurrency(total)}`);
  lines.push(
    '',
    'Please send me the payment details to complete my booking. I will share my payment receipt here once paid. Thank you.',
  );
  return lines.join('\n');
}

export function formatReservationDates(checkIn: string, checkOut: string) {
  if (!checkIn || !checkOut) return 'Dates pending';
  return `${formatDate(checkIn)} to ${formatDate(checkOut)}`;
}

export function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function buildWhatsAppUrl(message: string, phone?: string | null) {
  const encodedMessage = encodeURIComponent(message);
  // wa.me requires digits only — strip '+' and formatting from numbers
  // like +2348146800508 stored in hotel settings.
  const digits = phone?.replace(/\D/g, '');
  if (digits) {
    return `https://wa.me/${digits}?text=${encodedMessage}`;
  }

  return `https://wa.me/?text=${encodedMessage}`;
}

export function prepareReservationData({
  bookingResult,
  room,
  bookingDates,
  formData,
  hotel,
  rateType = 'NIGHT',
}: {
  bookingResult: any;
  room: any;
  bookingDates: { checkIn: string; checkOut: string };
  formData: { guest_name: string; guest_email: string; guest_phone: string; number_of_guests: number; special_requests?: string };
  hotel?: any;
  rateType?: RateType;
}) {
  const sameDay = isSameDayRate(rateType);
  const nights = sameDay ? 0 : calculateNights(bookingDates.checkIn, bookingDates.checkOut);
  const roomRate =
    roomRateFor(room, rateType) ||
    Number(bookingResult?.booking?.room?.price_per_night) ||
    0;

  // Prefer the server's authoritative total once the booking exists; fall back
  // to the local VAT-inclusive calculation for the pre-submit preview.
  const serverTotal = bookingResult?.booking?.total_price;
  const total = serverTotal !== undefined && serverTotal !== null
    ? Number(serverTotal)
    : sameDay
      ? roomRate
      : calculateSubtotal(roomRate, nights);

  const serverVat = bookingResult?.booking?.vat_amount;
  const vatIncluded = serverVat !== undefined && serverVat !== null
    ? Number(serverVat)
    : calculateVatIncluded(total);

  const bookingReference =
    bookingResult?.booking?.reference ||
    generateBookingReference(bookingResult?.booking?.id);

  return {
    nights,
    subtotal: total, // VAT-inclusive: the subtotal IS what the guest pays
    vatIncluded,
    total,
    bookingReference,
    roomRate,
    bookingId: bookingResult?.booking?.id,
    invoiceNumber: bookingResult?.invoice?.invoice_number || `INV-${bookingResult?.booking?.id || '0000'}`,
    status: bookingResult?.booking?.status || 'PENDING',
    paymentStatus: bookingResult?.booking?.payment_status || 'UNPAID',
    guestName: formData.guest_name || bookingResult?.booking?.guest_name || 'Guest',
    guestEmail: formData.guest_email || bookingResult?.booking?.guest_email || '',
    guestPhone: formData.guest_phone || bookingResult?.booking?.guest_phone || '',
    roomName: room?.room_type || bookingResult?.booking?.room?.room_type || 'Selected room',
    roomNumber: room?.room_number || bookingResult?.booking?.room?.room_number || 'N/A',
    checkIn: bookingDates.checkIn,
    checkOut: bookingDates.checkOut,
    guestCount: formData.number_of_guests || bookingResult?.booking?.number_of_guests || 1,
    specialRequests: formData.special_requests || bookingResult?.booking?.special_requests || '',
    hotelName: hotel?.name || 'Kelvina Hotel',
    hotelAddress: hotel?.address || 'Port Harcourt, Nigeria',
    hotelPhone: hotel?.phone || '',
    hotelEmail: hotel?.email || '',
    whatsappMessage: generateWhatsAppMessage({
      bookingReference,
      guestName: formData.guest_name || bookingResult?.booking?.guest_name || 'Guest',
      roomName: room?.room_type || bookingResult?.booking?.room?.room_type || 'Selected room',
      roomNumber: room?.room_number || bookingResult?.booking?.room?.room_number || undefined,
      checkIn: bookingDates.checkIn,
      checkOut: bookingDates.checkOut,
      numberOfGuests: formData.number_of_guests || bookingResult?.booking?.number_of_guests || undefined,
      total,
    }),
  };
}
