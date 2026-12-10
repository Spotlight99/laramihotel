// Server-side room catalogue fetch.
// Runs in the Next.js server (Vercel), not the visitor's browser, so the
// homepage HTML/ISR cache already contains the rooms when the page is
// served — no client-side wait, and no skeleton hanging on a sleeping
// backend. Prisma-free plain fetch with the Data Cache; revalidate=60
// keeps prices/availability fresh within a minute.

export interface ServerRoom {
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

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://laramihotel.onrender.com/api";

export async function fetchRoomsServer(): Promise<ServerRoom[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(`${API_BASE_URL}/rooms/?page_size=100`, {
      // No cache-busting timestamp here: that would bypass the Data Cache
      // and hit the backend on every request.
      next: { revalidate: 60 },
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`rooms fetch failed: ${res.status}`);
    const data = await res.json();
    const rooms: any[] = Array.isArray(data) ? data : data?.results;
    if (!Array.isArray(rooms)) throw new Error("unexpected rooms payload");
    return rooms as ServerRoom[];
  } finally {
    clearTimeout(timer);
  }
}
