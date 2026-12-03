"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { roomsAPI } from "@/lib/api";

interface Room {
  id: number;
  room_number: string;
  room_type: string;
  price_per_night: string;
  status: string;
  capacity: number;
  amenities: string[];
  description: string;
  image_url: string;
}

const TYPE_LABEL: Record<string, string> = {
  STANDARD: "Standard Room",
  DELUXE: "Deluxe Room",
  EXECUTIVE: "Executive Room",
  SUITE: "Suite",
  STUDIO: "Studio",
};

// Clean fallback imagery so a fresh install never renders a broken image.
const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=1200&q=80&auto=format&fit=crop";

const naira = (v: string | number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(v) || 0);

// All dates are handled as LOCAL calendar dates built from Y/M/D components.
// Never use toISOString() here: it converts to UTC and shifts the day backwards
// for positive offsets (e.g. Lagos, UTC+1), which cancels a "+1 day".
const pad = (n: number) => String(n).padStart(2, "0");
const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isoToday = () => toISO(new Date());
const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  return toISO(new Date(y, m - 1, d + n));
};
const nightCount = (a: string, b: string) => {
  if (!a || !b) return 0;
  const ms = new Date(b + "T00:00:00").getTime() - new Date(a + "T00:00:00").getTime();
  return Math.max(0, Math.round(ms / 86_400_000));
};

export default function Rooms() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Dates are resolved on the client after mount, not during the static build.
  // The page is prerendered in the build's timezone (UTC); hydrating with the
  // visitor's local "today" would otherwise mismatch. Until mounted we render a
  // placeholder, then snap to the real local date.
  const [today, setToday] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [datesReady, setDatesReady] = useState(false);

  useEffect(() => {
    const t = isoToday();
    setToday(t);
    setCheckIn(t);
    setCheckOut(addDays(t, 1));
    setDatesReady(true);
  }, []);
  const [searched, setSearched] = useState(false);
  const [availableIds, setAvailableIds] = useState<Set<number> | null>(null);
  const [searching, setSearching] = useState(false);

  const datesRef = useRef<HTMLDivElement>(null);

  // Load rooms once
  useEffect(() => {
    let alive = true;
    roomsAPI
      .getAll()
      .then((data: Room[]) => {
        if (!alive) return;
        setRooms(data);
        setError(null);
      })
      .catch((err: any) => {
        if (alive) setError(err?.message || "We couldn’t load rooms just now.");
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const nights = nightCount(checkIn, checkOut);

  const runSearch = async () => {
    if (!checkIn || !checkOut || nights <= 0) {
      datesRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSearching(true);
    setSearched(true);
    try {
      const list = await roomsAPI.getAvailable(checkIn, checkOut);
      setAvailableIds(new Set((list as Room[]).map((r) => r.id)));
    } catch {
      // If availability can't be checked, don't hide rooms — show all as bookable.
      setAvailableIds(null);
    } finally {
      setSearching(false);
      document.getElementById("rooms")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const visible = searched && availableIds ? rooms.filter((r) => availableIds.has(r.id)) : rooms;
  const bookingHref = (id: number) =>
    `/booking?room_id=${id}&check_in=${checkIn}&check_out=${checkOut}`;

  return (
    <section id="rooms" className="bg-[#faf8f3] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-6">
        {/* Header */}
        <div className="mb-10 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-gold-600">
              Rooms &amp; Rates
            </p>
            <h2 className="font-display text-3xl font-medium tracking-tight text-forest-950 sm:text-4xl">
              Find your room
            </h2>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-forest-700">
              Every rate includes VAT and service. No booking fees, and you can
              cancel free of charge up to 24 hours before arrival.
            </p>
          </div>
        </div>

        {/* Date range bar */}
        <div
          ref={datesRef}
          id="booking-search"
          className="mb-12 rounded-2xl border border-forest-900/10 bg-white p-3 shadow-[0_6px_24px_rgba(27,36,32,0.06)]"
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-end">
            <label className="flex-1 rounded-xl px-4 py-3 transition-colors hover:bg-forest-900/[0.03]">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-forest-600">Check-in</span>
              <input
                type="date"
                value={checkIn}
                min={today || undefined}
                disabled={!datesReady}
                onChange={(e) => {
                  const v = e.target.value;
                  setCheckIn(v);
                  if (nightCount(v, checkOut) <= 0) setCheckOut(addDays(v, 1));
                  setSearched(false);
                }}
                className="mt-1 w-full bg-transparent text-[15px] font-medium text-forest-950 outline-none disabled:text-forest-400"
              />
            </label>
            <div className="hidden h-9 w-px self-center bg-forest-900/10 md:block" aria-hidden="true" />
            <label className="flex-1 rounded-xl px-4 py-3 transition-colors hover:bg-forest-900/[0.03]">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-forest-600">Check-out</span>
              <input
                type="date"
                value={checkOut}
                min={checkIn ? addDays(checkIn, 1) : undefined}
                disabled={!datesReady}
                onChange={(e) => {
                  setCheckOut(e.target.value);
                  setSearched(false);
                }}
                className="mt-1 w-full bg-transparent text-[15px] font-medium text-forest-950 outline-none disabled:text-forest-400"
              />
            </label>
            <button
              type="button"
              onClick={runSearch}
              disabled={searching || nights <= 0 || !datesReady}
              className="btn-gold flex items-center justify-center rounded-xl px-7 py-3.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 md:ml-1"
            >
              {searching ? "Checking…" : "Check availability"}
            </button>
          </div>
          <p className="px-4 pb-1 pt-2 text-[12px] text-forest-600" aria-live="polite">
            {nights > 0
              ? searched
                ? availableIds
                  ? `${visible.length} ${visible.length === 1 ? "room" : "rooms"} available · ${nights} ${nights === 1 ? "night" : "nights"}`
                  : `${nights} ${nights === 1 ? "night" : "nights"} · showing all rooms (live availability unavailable)`
                : `${nights} ${nights === 1 ? "night" : "nights"} selected`
              : "Select valid dates"}
            {searched && availableIds && (
              <button
                type="button"
                onClick={() => { setSearched(false); setAvailableIds(null); }}
                className="ml-3 font-medium text-gold-700 underline-offset-2 hover:underline"
              >
                Show all rooms
              </button>
            )}
          </p>
        </div>

        {/* States */}
        {loading && (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-forest-900/10 bg-white">
                <div className="skeleton aspect-[4/3] w-full" />
                <div className="space-y-3 p-6">
                  <div className="skeleton h-4 w-1/2 rounded" />
                  <div className="skeleton h-3 w-3/4 rounded" />
                  <div className="skeleton h-9 w-full rounded-full" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-forest-900/10 bg-white p-10 text-center">
            <p className="font-display text-lg text-forest-950">We couldn’t load rooms</p>
            <p className="mt-2 text-sm text-forest-600">{error}</p>
            <button
              onClick={() => location.reload()}
              className="btn-gold mt-6 rounded-full px-6 py-2.5 text-sm font-semibold"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && visible.length === 0 && (
          <div className="rounded-2xl border border-forest-900/10 bg-white p-10 text-center">
            <p className="font-display text-lg text-forest-950">No rooms for those dates</p>
            <p className="mt-2 text-sm text-forest-600">
              Try different dates, or message us on WhatsApp and we’ll do our best to fit you in.
            </p>
          </div>
        )}

        {/* Room grid */}
        {!loading && !error && visible.length > 0 && (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((room) => (
              <RoomCard key={room.id} room={room} nights={nights} href={bookingHref(room.id)} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function RoomCard({ room, nights, href }: { room: Room; nights: number; href: string }) {
  const [imgError, setImgError] = useState(false);
  const price = Number(room.price_per_night) || 0;
  const total = nights > 0 ? price * nights : price;
  const amenities = (room.amenities || [])
    .map((a) => a.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 3);

  return (
    <article className="card-lift group flex flex-col overflow-hidden rounded-2xl border border-forest-900/10 bg-white">
      <a href={href} className="relative block aspect-[4/3] overflow-hidden bg-forest-100">
        <Image
          src={imgError || !room.image_url ? FALLBACK_IMAGE : room.image_url}
          alt={`${TYPE_LABEL[room.room_type] || room.room_type} at Kelvina Hotel`}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          onError={() => setImgError(true)}
          className="img-zoom object-cover"
        />
        <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-forest-800">
          Room {room.room_number}
        </span>
      </a>

      <div className="flex flex-1 flex-col p-6">
        <h3 className="font-display text-xl font-medium text-forest-950">
          {TYPE_LABEL[room.room_type] || room.room_type}
        </h3>

        <div className="mt-2 flex items-center gap-4 text-[13px] text-forest-600">
          <span className="inline-flex items-center gap-1.5">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M2 20v-8a2 2 0 012-2h16a2 2 0 012 2v8M2 16h20M6 10V7a2 2 0 012-2h8a2 2 0 012 2v3" /></svg>
            Sleeps {room.capacity}
          </span>
        </div>

        {amenities.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {amenities.map((a) => (
              <span key={a} className="rounded-full bg-forest-50 px-3 py-1 text-[12px] font-medium text-forest-700">
                {a}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-4 pt-6">
          <div>
            <p className="font-display text-xl font-semibold text-forest-950">{naira(price)}</p>
            <p className="text-[12px] text-forest-600">per night · VAT included</p>
            {nights > 0 && (
              <p className="mt-0.5 text-[12px] text-forest-500">{naira(total)} for {nights} {nights === 1 ? "night" : "nights"}</p>
            )}
          </div>
          <a
            href={href}
            className="btn-gold inline-flex items-center justify-center rounded-full px-5 py-2.5 text-[13px] font-semibold"
          >
            Book
          </a>
        </div>
      </div>
    </article>
  );
}
