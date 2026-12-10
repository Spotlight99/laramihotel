'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, ArrowUpDown, BedDouble, CalendarDays, Check, ChevronDown, Search, SearchX, Users } from 'lucide-react';
import clsx from 'clsx';

function cn(...inputs: (string | false | null | undefined)[]) {
  return clsx(...inputs);
}
import { formatCurrency } from '@/lib/bookingUtils';

export interface Room {
  id: number;
  room_number: string;
  room_type: string;
  // The API serializes prices as strings ("13000.00") — accept both and
  // normalize to numbers internally.
  price_per_night: number | string;
  half_day_price?: number | string | null;
  short_rest_price?: number | string | null;
  capacity: number;
  amenities: string[] | string;
  description: string;
  image_url?: string | null;
  is_active?: boolean;
  status?: string;
}

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};

const normAmenities = (a: Room['amenities']): string[] =>
  Array.isArray(a) ? a : a ? String(a).split(',').map((s) => s.trim()).filter(Boolean) : [];

type RateKey = 'night' | 'halfDay' | 'shortRest';
type SortKey = 'recommended' | 'price-asc' | 'price-desc' | 'capacity';

const RATES: { key: RateKey; label: string; priceField: keyof Room }[] = [
  { key: 'night', label: 'Overnight', priceField: 'price_per_night' },
  { key: 'halfDay', label: 'Half day', priceField: 'half_day_price' },
  { key: 'shortRest', label: 'Short rest', priceField: 'short_rest_price' },
];

const PAGE_SIZE = 6;

// Rooms board state (rate filter + how many cards are showing) survives a
// reload in sessionStorage. Without this, "Show more" resets to 6 on every
// reload: the page shrinks, everything below the grid jumps up, and scroll
// restoration lands the visitor in the wrong section. Filters/pagers are
// per-tab session state only — never localStorage (no stale rates across
// visits), and only valid rates/counts are restored.
const ROOMS_STATE_KEY = 'rooms-board-state';

interface RoomsBoardState {
  rate: RateKey;
  shown: number;
}

function readBoardState(): RoomsBoardState | null {
  try {
    const raw = sessionStorage.getItem(ROOMS_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RoomsBoardState>;
    const rateOk = parsed.rate === 'night' || parsed.rate === 'halfDay' || parsed.rate === 'shortRest';
    const shownOk = typeof parsed.shown === 'number' && Number.isFinite(parsed.shown) && parsed.shown > 0;
    if (!rateOk && !shownOk) return null;
    return {
      rate: rateOk ? (parsed.rate as RateKey) : 'night',
      shown: shownOk ? Math.floor(parsed.shown as number) : PAGE_SIZE,
    };
  } catch {
    return null;
  }
}

function writeBoardState(state: RoomsBoardState) {
  try {
    sessionStorage.setItem(ROOMS_STATE_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable — board simply resets on reload */
  }
}

const FALLBACKS = [
  'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=1200&q=80&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1590490360182-c33d57733427?w=1200&q=80&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=1200&q=80&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200&q=80&auto=format&fit=crop',
];

const fallbackFor = (room: Room) => FALLBACKS[Math.abs(room.id) % FALLBACKS.length];

const money = (v?: number) => (typeof v === 'number' && v > 0 ? formatCurrency(v) : null);

const priceFieldFor = (rate: RateKey) => RATES.find((r) => r.key === rate)!.priceField;

const ratePrice = (room: Room, rate: RateKey) =>
  money(num(room[priceFieldFor(rate)])) ?? money(num(room.price_per_night));

const lowestRate = (room: Room) => {
  const prices = RATES.map((r) => num(room[r.priceField])).filter((p) => p > 0);
  return prices.length ? Math.min(...prices) : num(room.price_per_night);
};

const typeLabel = (room: Room) => {
  const base = (room.room_type || 'Room').toLowerCase();
  return base === 'standard' ? 'Standard Room' : `${base.charAt(0).toUpperCase()}${base.slice(1)} Room`;
};

/**
 * Rooms board.
 *
 * One compact card per room in a tight 2-column grid (3-up on wide
 * screens) with sticky filters/search/sort and a Load-more pager, so the
 * 29-room catalogue is browsable in minutes instead of one endless
 * full-width feed. Purely presentational over the server-rendered list:
 * filtering, sorting and paging happen client-side. Nothing here changes
 * booking, pricing or availability — Reserve still deep-links to the
 * checkout with the chosen rate.
 */
export default function Rooms({ initialRooms }: { initialRooms?: Room[] }) {
  const baseRooms = useMemo(() => {
    const list = (initialRooms ?? []).filter((r) => r && (r.is_active === undefined || r.is_active));
    return list;
  }, [initialRooms]);

  const [rate, setRate] = useState<RateKey>('night');
  const [sort, setSort] = useState<SortKey>('recommended');
  const [query, setQuery] = useState('');
  const [minGuests, setMinGuests] = useState(0);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [imgErrors, setImgErrors] = useState<Record<number, boolean>>({});
  // Hydration guard: only restore board state after mount, so SSR HTML and
  // the first paint agree (no hydration mismatch, no layout flash).
  const hydratedRef = useRef(false);

  // Restore rate + page size from this tab's session on mount only.
  useEffect(() => {
    const saved = readBoardState();
    if (saved) {
      setRate(saved.rate);
      setShown(saved.shown);
    }
    hydratedRef.current = true;
  }, []);

  // Persist rate + page size as they change (post-hydration only, so the
  // restore above is never immediately overwritten).
  useEffect(() => {
    if (!hydratedRef.current) return;
    writeBoardState({ rate, shown });
  }, [rate, shown]);

  const cheapest = useMemo(
    () => (baseRooms.length ? Math.min(...baseRooms.map((r) => num(r.price_per_night) || Infinity)) : 0),
    [baseRooms]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = baseRooms.filter((room) => {
      if (minGuests > 0 && (room.capacity || 0) < minGuests) return false;
      if (!q) return true;
      const hay = [room.room_number, room.room_type, room.description, ...normAmenities(room.amenities)]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    const sorted = [...list];
    switch (sort) {
      case 'price-asc':
        sorted.sort((a, b) => num(a[priceFieldFor(rate)]) - num(b[priceFieldFor(rate)]));
        break;
      case 'price-desc':
        sorted.sort((a, b) => num(b[priceFieldFor(rate)]) - num(a[priceFieldFor(rate)]));
        break;
      case 'capacity':
        sorted.sort((a, b) => (b.capacity || 0) - (a.capacity || 0));
        break;
      default:
        break;
    }
    return sorted;
  }, [baseRooms, query, minGuests, sort, rate]);

  const visible = filtered.slice(0, shown);
  const hasMore = shown < filtered.length;

  const resetPage = () => setShown(PAGE_SIZE);

  return (
    <section id="rooms" className="scroll-mt-24 bg-cream py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-semibold text-forest-950 sm:text-4xl">Rooms &amp; Rates</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-forest-800/70">
              Every available room with live nightly, half-day and short-rest rates. Prices include VAT — book direct, no agents, no fees.
              {baseRooms.length > 0 && (
                <span className="mt-1 block font-medium text-forest-900">
                  {baseRooms.length} rooms available{cheapest > 0 ? ` · from ${formatCurrency(cheapest)}` : ''}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Sticky controls */}
        <div className="sticky top-[72px] z-30 -mx-4 mb-6 border-y border-forest-900/10 bg-cream/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-full border border-forest-900/15 bg-white p-1" role="tablist" aria-label="Rate">
              {RATES.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={rate === key}
                  onClick={() => { setRate(key); resetPage(); }}
                  className={cn(
                    'min-h-11 rounded-full px-3.5 text-[13px] font-semibold transition sm:px-4',
                    rate === key ? 'bg-forest-900 text-gold-300 shadow' : 'text-forest-800/70 hover:text-forest-950'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <label className="relative min-w-[170px] flex-1 sm:max-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest-800/40" aria-hidden="true" />
              <span className="sr-only">Search rooms</span>
              <input
                value={query}
                onChange={(e) => { setQuery(e.target.value); resetPage(); }}
                placeholder="Search room, type, amenity…"
                className="min-h-11 w-full rounded-full border border-forest-900/15 bg-white py-2.5 pl-9 pr-3 text-sm text-forest-950 outline-none transition placeholder:text-forest-800/40 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/25"
              />
            </label>

            <label className="flex items-center gap-1.5 text-[13px] font-medium text-forest-800/80">
              <Users className="h-4 w-4 text-forest-800/50" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Guests</span>
              <select
                value={minGuests}
                onChange={(e) => { setMinGuests(Number(e.target.value)); resetPage(); }}
                className="min-h-11 rounded-full border border-forest-900/15 bg-white px-2.5 py-2 text-sm text-forest-950 outline-none focus:border-gold-500"
                aria-label="Minimum guests"
              >
                <option value={0}>Any</option>
                <option value={2}>2+</option>
                <option value={3}>3+</option>
                <option value={4}>4+</option>
              </select>
            </label>

            <label className="ml-auto flex items-center gap-1.5 text-[13px] font-medium text-forest-800/80">
              <ArrowUpDown className="h-4 w-4 text-forest-800/50" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Sort</span>
              <select
                value={sort}
                onChange={(e) => { setSort(e.target.value as SortKey); resetPage(); }}
                className="min-h-11 rounded-full border border-forest-900/15 bg-white px-2.5 py-2 text-sm text-forest-950 outline-none focus:border-gold-500"
                aria-label="Sort rooms"
              >
                <option value="recommended">Recommended</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
                <option value="capacity">Sleeps most</option>
              </select>
            </label>
          </div>
          <p className="mt-2 text-xs font-medium text-forest-800/60" aria-live="polite">
            Showing {visible.length} of {filtered.length} room{filtered.length !== 1 ? 's' : ''}
            {filtered.length !== baseRooms.length ? ` (${baseRooms.length} available)` : ''}
          </p>
        </div>

        {/* Grid */}
        {visible.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-forest-900/20 bg-white/60 px-6 py-14 text-center">
            <SearchX className="mx-auto mb-3 h-8 w-8 text-forest-800/40" aria-hidden="true" />
            <h3 className="font-display text-xl font-semibold text-forest-950">No rooms match those filters</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-forest-800/70">
              Try a different search, fewer guests, or another rate — new rooms free up as guests check out.
            </p>
            <button
              type="button"
              onClick={() => { setQuery(''); setMinGuests(0); resetPage(); }}
              className="mt-5 min-h-11 rounded-full bg-forest-900 px-5 text-sm font-semibold text-gold-300 transition hover:bg-forest-800"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {visible.map((room) => {
              const price = ratePrice(room, rate);
              const low = lowestRate(room);
              const img = room.image_url && !imgErrors[room.id] ? room.image_url : fallbackFor(room);
              return (
                <li key={room.id} className="group flex flex-col overflow-hidden rounded-2xl border border-forest-900/10 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg">
                  <div className="relative aspect-[16/9] overflow-hidden bg-forest-100">
                    <Image
                      src={img}
                      alt={`${typeLabel(room)} ${room.room_number}`}
                      fill
                      sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"
                      onError={() => setImgErrors((prev) => ({ ...prev, [room.id]: true }))}
                      className="object-cover transition duration-500 group-hover:scale-[1.04]"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-forest-950/75 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white backdrop-blur">
                      Room {room.room_number}
                    </span>
                    {price && low > 0 && Number(price.replace(/[^0-9.]/g, '')) > low && (
                      <span className="absolute right-3 top-3 rounded-full bg-gold-500 px-2.5 py-1 text-[11px] font-bold text-forest-950">
                        Best {formatCurrency(low)}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display text-lg font-semibold leading-snug text-forest-950">{typeLabel(room)}</h3>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-forest-800/70">
                        <Users className="h-3.5 w-3.5 text-gold-600" aria-hidden="true" /> Sleeps {room.capacity || 2}
                      </span>
                    </div>

                    {room.description && (
                      <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-forest-800/70">{room.description}</p>
                    )}

                    {normAmenities(room.amenities).length > 0 && (
                      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Amenities">
                        {normAmenities(room.amenities).slice(0, 4).map((a) => (
                          <li key={a} className="inline-flex items-center gap-1 rounded-full bg-forest-50 px-2 py-1 text-[11px] font-medium text-forest-800">
                            <Check className="h-3 w-3 text-gold-600" aria-hidden="true" /> {a}
                          </li>
                        ))}
                        {normAmenities(room.amenities).length > 4 && (
                          <li className="rounded-full bg-forest-50 px-2 py-1 text-[11px] font-medium text-forest-800/70">+{normAmenities(room.amenities).length - 4} more</li>
                        )}
                      </ul>
                    )}

                    <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-forest-800/50">
                          {RATES.find((r) => r.key === rate)?.label}
                        </p>
                        <p className="font-display text-xl font-semibold text-forest-950">
                          {price ?? '—'}
                          <span className="ml-1 font-body text-xs font-medium text-forest-800/60">
                            / {rate === 'night' ? 'night' : rate === 'halfDay' ? '4 hrs' : 'short rest'}
                          </span>
                        </p>
                      </div>
                      <Link
                        href={`/booking?room_id=${room.id}&rate=${rate}`}
                        className="btn-gold inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold"
                        aria-label={`Reserve ${typeLabel(room)} ${room.room_number}`}
                      >
                        Reserve <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Pager */}
        {hasMore && (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE_SIZE)}
              className="inline-flex min-h-12 items-center gap-2 rounded-full border border-forest-900/20 bg-white px-6 text-sm font-semibold text-forest-950 shadow-sm transition hover:border-gold-500 hover:bg-gold-50"
            >
              Show more rooms <ChevronDown className="h-4 w-4 text-gold-600" aria-hidden="true" />
            </button>
            <p className="mt-3 text-xs text-forest-800/60">
              {filtered.length - visible.length} more to see
            </p>
          </div>
        )}

        <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-forest-800/60">
          <CalendarDays className="h-3.5 w-3.5 text-gold-600" aria-hidden="true" />
          Taken rooms disappear automatically — you can never double-book.
        </p>
      </div>
    </section>
  );
}
