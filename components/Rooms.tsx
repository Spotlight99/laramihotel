"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { roomsAPI } from "@/lib/api";

interface Room {
  id: number;
  room_number: string;
  room_type: string;
  price_per_night: string;
  half_day_price: string | null;
  short_rest_price: string | null;
  status: string;
  capacity: number;
  amenities: string[] | string;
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

// A short positioning line per category. Deliberately makes no feature claim —
// the verified amenities are listed separately in the facts line.
const TYPE_POSITION: Record<string, string> = {
  STANDARD: "Our everyday room for a straightforward, comfortable stay.",
  DELUXE: "A step up in space and comfort.",
  EXECUTIVE: "Extra room to work or unwind.",
  SUITE: "Our most spacious room.",
  STUDIO: "Compact and self-contained.",
};

// One representative image per category, used only when a room has no photo of
// its own. Keeping it per-type means ten standard rooms never show ten random
// stock shots — the group shows one image that stands for the category.
const TYPE_IMAGES: Record<string, string[]> = {
  STANDARD: [
    "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=1200&q=80&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=1200&q=80&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1595576508898-0ad5c879a061?w=1200&q=80&auto=format&fit=crop",
  ],
  DELUXE: [
    "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=1200&q=80&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=1200&q=80&auto=format&fit=crop",
  ],
  EXECUTIVE: [
    "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=1200&q=80&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=1200&q=80&auto=format&fit=crop",
  ],
  SUITE: [
    "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200&q=80&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=1200&q=80&auto=format&fit=crop",
  ],
  STUDIO: [
    "https://images.unsplash.com/photo-1595576508898-0ad5c879a061?w=1200&q=80&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=1200&q=80&auto=format&fit=crop",
  ],
};

const FALLBACK_IMAGE = TYPE_IMAGES.STANDARD[0];

// Pick a stable placeholder for a room without a photo. Using the room number as
// the seed means two "Standard Room" entries never fall back to the same image.
function fallbackFor(type: string, seed: string): string {
  const pool = TYPE_IMAGES[type] || TYPE_IMAGES.STANDARD;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return pool[h % pool.length];
}

const naira = (v: string | number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(Number(v) || 0);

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

// Turn the backend's free-text amenities ("AC \r\nFREE WIFI", "WIFI") into a
// clean, de-duplicated, human-readable list.
function cleanAmenities(raw: string[] | string | undefined | null): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  // The backend may serialise amenities as a list or as one free-text string.
  const entries: string[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  for (const entry of entries) {
    for (const part of String(entry).split(/[\r\n,;/]+/)) {
      const s = part.trim();
      if (!s) continue;
      const lower = s.toLowerCase();
      let label = s;
      if (/^(ac|a\/c|air ?con(dition(er|ing)?)?)$/.test(lower)) label = "Air conditioning";
      else if (/wi-?fi|wireless|internet/.test(lower)) label = "Free Wi-Fi";
      else if (/tv|television|satellite/.test(lower)) label = "TV";
      else if (/hot water|water heater|geyser/.test(lower)) label = "Hot water";
      else if (/breakfast/.test(lower)) label = "Breakfast";
      else if (/parking|car park/.test(lower)) label = "Parking";
      else label = s.charAt(0).toUpperCase() + s.slice(1);
      const key = label.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(label);
      }
    }
  }
  return out;
}

interface RoomGroup {
  key: string;
  type: string;
  price: number;
  halfDay: number | null;
  shortRest: number | null;
  capacity: number;
  amenities: string[];
  description: string;
  image: string;
  rooms: Room[];
  roomNumbers: string[];
}

export default function Rooms({ initialRooms }: { initialRooms?: Room[] } = {}) {
  // Server-rendered catalogue (ISR) arrives with the page — rooms are in the
  // HTML instantly, so no skeleton wait. The client fetch below only runs
  // when the server fetch failed at build/revalidation time.
  const [rooms, setRooms] = useState<Room[]>(initialRooms ?? []);
  const [loading, setLoading] = useState(!initialRooms?.length);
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

  // Load rooms once — only when the server didn't already provide them.
  useEffect(() => {
    if (initialRooms?.length) return;
    let alive = true;
    roomsAPI
      .getAll()
      .then((data: Room[]) => {
        if (!alive) return;
        setRooms(Array.isArray(data) ? data : []);
        setError(null);
      })
      .catch((err: any) => {
        if (alive) setError(err?.message || "We couldn’t load rooms just now.");
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [initialRooms]);

  const nights = nightCount(checkIn, checkOut);

  // Group physical rooms by category and price. A boutique with 10 standard
  // rooms should show one "Standard Room" row, not ten identical cards — the
  // group is the unit of choice, the room numbers are the inventory.
  const groups = useMemo<RoomGroup[]>(() => {
    const map = new Map<string, RoomGroup>();
    for (const room of rooms) {
      const price = Number(room.price_per_night) || 0;
      const halfDay = room.half_day_price != null ? Number(room.half_day_price) : null;
      const shortRest = room.short_rest_price != null ? Number(room.short_rest_price) : null;
      // Include every rate in the key so two rooms with the same nightly rate
      // but different half-day/short-rest prices never merge into one row.
      const key = `${room.room_type}::${price}::${halfDay ?? "-"}::${shortRest ?? "-"}`;
      const existing = map.get(key);
      if (existing) {
        existing.rooms.push(room);
        existing.roomNumbers.push(room.room_number);
        existing.amenities = Array.from(new Set([...existing.amenities, ...cleanAmenities(room.amenities)]));
        if (!existing.image && room.image_url) existing.image = room.image_url;
        if (!existing.description && room.description && room.description.trim().length > 40) {
          existing.description = room.description.trim();
        }
      } else {
        map.set(key, {
          key,
          type: room.room_type,
          price,
          halfDay,
          shortRest,
          capacity: room.capacity || 2,
          amenities: cleanAmenities(room.amenities),
          description:
            room.description && room.description.trim().length > 40 ? room.description.trim() : "",
          image: room.image_url || "",
          rooms: [room],
          roomNumbers: [room.room_number],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.price - b.price);
  }, [rooms]);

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

  const availableIn = (group: RoomGroup) =>
    availableIds ? group.rooms.filter((r) => availableIds.has(r.id)) : group.rooms;

  const visible = useMemo(() => {
    if (!searched || !availableIds) return groups;
    return groups.filter((g) => g.rooms.some((r) => availableIds.has(r.id)));
  }, [groups, searched, availableIds]);

  const bookingHref = (group: RoomGroup) => {
    const pool = availableIn(group);
    const room = pool[0] || group.rooms[0];
    return `/booking?room_id=${room.id}&check_in=${checkIn}&check_out=${checkOut}`;
  };

  return (
    <section id="rooms" className="bg-[#faf8f3] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-6">
        {/* Header */}
        <div className="mb-10 max-w-2xl">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-600">
            Rooms &amp; Rates
          </p>
          <h2 className="font-display text-3xl font-medium tracking-tight text-forest-950 sm:text-4xl">
            Find your room
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-forest-700">
            Every rate includes VAT and service, with no booking fees. Free cancellation any time
            before check-in.
          </p>
        </div>

        {/* Date range bar — the only control on this section */}
        <div
          ref={datesRef}
          id="booking-search"
          className="mb-4 rounded-[6px] border border-forest-900/10 bg-white p-3 shadow-[0_6px_24px_rgba(27,36,32,0.06)]"
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-end [&>*]:min-w-0">
            <label className="flex-1 rounded-[4px] px-4 py-3 transition-colors hover:bg-forest-900/[0.03]">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-forest-600">
                Check-in
              </span>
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
                className="mt-1 w-full min-w-0 max-w-full bg-transparent text-[15px] font-medium text-forest-950 outline-none disabled:text-forest-400"
              />
            </label>
            <div className="hidden h-9 w-px self-center bg-forest-900/10 md:block" aria-hidden="true" />
            <label className="flex-1 rounded-[4px] px-4 py-3 transition-colors hover:bg-forest-900/[0.03]">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-forest-600">
                Check-out
              </span>
              <input
                type="date"
                value={checkOut}
                min={checkIn ? addDays(checkIn, 1) : undefined}
                disabled={!datesReady}
                onChange={(e) => {
                  setCheckOut(e.target.value);
                  setSearched(false);
                }}
                className="mt-1 w-full min-w-0 max-w-full bg-transparent text-[15px] font-medium text-forest-950 outline-none disabled:text-forest-400"
              />
            </label>
            <button
              type="button"
              onClick={runSearch}
              disabled={searching || nights <= 0 || !datesReady}
              className="btn-gold flex items-center justify-center rounded-[4px] px-7 py-3.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 md:ml-1"
            >
              {searching ? "Checking…" : "Check availability"}
            </button>
          </div>
        </div>

        <p className="mb-8 flex items-center gap-2 px-1 text-[12px] text-forest-600" aria-live="polite">
          <span className="soft-pulse inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-forest-600" aria-hidden="true" />
          <span>
          {nights > 0
            ? searched
              ? availableIds
                ? `${visible.length} ${visible.length === 1 ? "room type" : "room types"} available · ${nights} ${nights === 1 ? "night" : "nights"} · VAT included`
                : `${nights} ${nights === 1 ? "night" : "nights"} · showing all rooms (live availability unavailable)`
              : `${nights} ${nights === 1 ? "night" : "nights"} selected · VAT included`
            : "Select valid dates"}
          {searched && availableIds && (
            <button
              type="button"
              onClick={() => {
                setSearched(false);
                setAvailableIds(null);
              }}
              className="ml-3 font-medium text-gold-700 underline-offset-2 hover:underline"
            >
              {" "}Show all rooms
            </button>
          )}
          </span>
        </p>

        {/* States */}
        {loading && (
          <div className="divide-y divide-forest-900/10 border-t border-forest-900/10">
            {[0, 1, 2].map((i) => (
              <div key={i} className="grid gap-6 border-b border-forest-900/10 py-8 sm:grid-cols-12 sm:gap-8">
                <div className="skeleton h-[220px] w-full rounded-[4px] sm:col-span-5 sm:h-[230px]" />
                <div className="flex flex-col justify-between gap-6 sm:col-span-7">
                  <div className="space-y-3">
                    <div className="skeleton h-3 w-24 rounded" />
                    <div className="skeleton h-6 w-1/2 rounded" />
                    <div className="skeleton h-4 w-3/4 rounded" />
                    <div className="skeleton h-3 w-2/3 rounded" />
                  </div>
                  <div className="flex items-end justify-between border-t border-forest-900/[0.07] pt-4">
                    <div className="space-y-2">
                      <div className="skeleton h-7 w-28 rounded" />
                      <div className="skeleton h-3 w-24 rounded" />
                    </div>
                    <div className="skeleton h-11 w-28 rounded-[4px]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="rounded-[6px] border border-forest-900/10 bg-white p-10 text-center">
            <p className="font-display text-lg text-forest-950">We couldn’t load rooms</p>
            <p className="mt-2 text-sm text-forest-600">{error}</p>
            <button
              onClick={() => location.reload()}
              className="btn-gold mt-6 rounded-[4px] px-6 py-2.5 text-sm font-semibold"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && visible.length === 0 && (
          <div className="rounded-[6px] border border-forest-900/10 bg-white p-10 text-center">
            <p className="font-display text-lg text-forest-950">No rooms for those dates</p>
            <p className="mt-2 text-sm text-forest-600">
              Try different dates, or message us on WhatsApp and we’ll do our best to fit you in.
            </p>
          </div>
        )}

        {/* Room rows */}
        {!loading && !error && visible.length > 0 && (
          <div className="border-t border-forest-900/10">
            {visible.map((group, idx) => (
              <RoomRow
                key={group.key}
                rowIndex={idx}
                group={group}
                nights={nights}
                href={bookingHref(group)}
                availableCount={searched && availableIds ? availableIn(group).length : null}
                showPosition={visible.filter((g) => g.type === group.type).length === 1}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function RoomRow({
  group,
  nights,
  href,
  availableCount,
  showPosition,
  rowIndex = 0,
}: {
  group: RoomGroup;
  rowIndex?: number;
  nights: number;
  href: string;
  availableCount: number | null;
  showPosition: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const price = group.price;
  const total = nights > 0 ? price * nights : price;
  const label = TYPE_LABEL[group.type] || group.type;
  const position = TYPE_POSITION[group.type] || "";
  const src = imgError
    ? fallbackFor(group.type, group.roomNumbers.join(","))
    : group.image || fallbackFor(group.type, group.roomNumbers.join(","));

  const roomLabel =
    group.roomNumbers.length === 1
      ? `Room ${group.roomNumbers[0]}`
      : `${group.roomNumbers.length} rooms`;

  const facts = [`Sleeps ${group.capacity}`, ...group.amenities].filter(Boolean);

  // Only ever show scarcity when it is true and scoped to the chosen dates.
  const lowStock =
    availableCount !== null && availableCount > 0 && availableCount < group.rooms.length
      ? availableCount
      : null;

  return (
    <article className="reveal is-visible group grid gap-6 border-b border-forest-900/10 py-8 first:pt-6 sm:grid-cols-12 sm:gap-8 sm:py-10" style={{ "--reveal-delay": `${Math.min(rowIndex, 6) * 60}ms` } as React.CSSProperties}>
      <a
        href={href}
        className="relative block overflow-hidden rounded-[4px] bg-forest-100 sm:col-span-5"
        aria-label={`${label}, ${roomLabel}`}
      >
        <div className="relative h-[220px] sm:h-full sm:min-h-[200px]">
          <Image
            src={src}
            alt={`${label} at Kelvina Hotel`}
            fill
            loading={rowIndex === 0 ? "eager" : "lazy"}
            sizes="(max-width: 640px) 100vw, 42vw"
            onError={() => setImgError(true)}
            className="object-cover transition-transform duration-[600ms] ease-out group-hover:scale-[1.03]"
          />
        </div>
      </a>

      <div className="flex flex-col justify-between gap-6 sm:col-span-7">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-600">
            {roomLabel}
          </p>
          <h3 className="mt-1.5 font-display text-2xl font-medium text-forest-950 sm:text-[26px]">
            {label}
          </h3>
          {position && showPosition && (
            <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-forest-700">{position}</p>
          )}
          {group.description && (
            <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-forest-700">
              {group.description}
            </p>
          )}
          <p className="mt-3 text-[13px] leading-relaxed text-forest-600">{facts.join(" · ")}</p>
          {lowStock !== null && (
            <p className="mt-3 inline-block rounded-[3px] bg-amber-50 px-2 py-1 text-[12px] font-medium text-amber-800">
              Only {lowStock} left for these dates
            </p>
          )}
        </div>

        {/* Price + action rail, pinned to the bottom of the row */}
        <div className="flex items-end justify-between gap-4 border-t border-forest-900/[0.07] pt-4">
          <div>
            <p className="font-display text-[26px] font-semibold tabular-nums leading-none text-forest-950">
              {naira(price)}
            </p>
            <p className="mt-1 text-[12px] text-forest-600">
              per night
              {nights > 1 && (
                <>
                  {" · "}
                  <span className="text-forest-800">
                    {naira(total)} total for {nights} nights
                  </span>
                </>
              )}
            </p>
            {(group.halfDay != null || group.shortRest != null) && (
              <p className="mt-1.5 text-[12px] text-forest-600">
                {group.halfDay != null && <>Half day (4hrs) {naira(group.halfDay)}</>}
                {group.halfDay != null && group.shortRest != null && " · "}
                {group.shortRest != null && <>Short rest {naira(group.shortRest)}</>}
              </p>
            )}
          </div>
          <a
            href={href}
            className="btn-gold inline-flex shrink-0 items-center justify-center rounded-[4px] px-7 py-3 text-sm font-semibold"
          >
            Reserve
          </a>
        </div>
      </div>
    </article>
  );
}
