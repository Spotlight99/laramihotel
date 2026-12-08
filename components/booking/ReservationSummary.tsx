'use client';

import Image from 'next/image';
import { formatCurrency, formatDate } from '@/lib/bookingUtils';

interface ReservationSummaryProps {
  roomImage?: string;
  roomName: string;
  roomNumber: string;
  roomType: string;
  guestCount: number;
  checkIn: string;
  checkOut: string;
  nights: number;
  roomRate: number;
  rateLabel?: string;
  sameDay?: boolean;
}

export default function ReservationSummary({
  roomImage,
  roomName,
  roomNumber,
  roomType,
  guestCount,
  checkIn,
  checkOut,
  nights,
  roomRate,
  rateLabel = 'Overnight',
  sameDay = false,
}: ReservationSummaryProps) {
  return (
    <section className="rounded-[6px] border border-forest-900/10 bg-white">
      <div className="flex items-baseline justify-between px-6 pt-6">
        <h2 className="font-display text-xl tracking-tight text-forest-950">Your stay</h2>
        <p className="text-[13px] text-forest-600">
          {sameDay ? rateLabel : `${nights} ${nights === 1 ? 'night' : 'nights'}`}
        </p>
      </div>

      <div className="mt-5 flex flex-col gap-5 border-t border-forest-900/10 p-6 sm:flex-row">
        <div className="relative h-[120px] w-full shrink-0 overflow-hidden rounded-[4px] bg-forest-100 sm:w-[160px]">
          <Image
            src={roomImage || 'https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?w=900&q=80&auto=format&fit=crop'}
            alt={roomName}
            fill
            className="object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg tracking-tight text-forest-950">{roomName}</p>
          <p className="mt-0.5 text-[13px] text-forest-600">
            Room {roomNumber}{roomType && roomType !== roomName ? ` · ${roomType}` : ''}
          </p>

          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-[14px]">
            <div>
              <dt className="text-[12px] uppercase tracking-[0.14em] text-forest-500">{sameDay ? 'Date' : 'Check-in'}</dt>
              <dd className="mt-0.5 font-medium text-forest-950">{formatDate(checkIn)}</dd>
            </div>
            <div>
              <dt className="text-[12px] uppercase tracking-[0.14em] text-forest-500">{sameDay ? 'Duration' : 'Check-out'}</dt>
              <dd className="mt-0.5 font-medium text-forest-950">{sameDay ? rateLabel : formatDate(checkOut)}</dd>
            </div>
            <div>
              <dt className="text-[12px] uppercase tracking-[0.14em] text-forest-500">Guests</dt>
              <dd className="mt-0.5 font-medium text-forest-950">{guestCount}</dd>
            </div>
            <div>
              <dt className="text-[12px] uppercase tracking-[0.14em] text-forest-500">Rate</dt>
              <dd className="mt-0.5 font-medium text-forest-950">{formatCurrency(roomRate)}{sameDay ? '' : ' / night'}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
