'use client';

import { useMemo } from 'react';
import { prepareReservationData } from '@/lib/bookingUtils';
import type { RateType } from '@/lib/bookingUtils';

interface ReservationSummaryProps {
  bookingResult: any;
  room: any;
  bookingDates: { checkIn: string; checkOut: string };
  formData: { guest_name: string; guest_email: string; guest_phone: string; number_of_guests: number; special_requests?: string };
  hotel?: any;
  rateType?: RateType;
}

export function useReservationSummary({
  bookingResult,
  room,
  bookingDates,
  formData,
  hotel,
  rateType = 'NIGHT',
}: ReservationSummaryProps) {
  return useMemo(
    () =>
      prepareReservationData({
        bookingResult,
        room,
        bookingDates,
        formData,
        hotel,
        rateType,
      }),
    [bookingResult, room, bookingDates, formData, hotel, rateType]
  );
}
