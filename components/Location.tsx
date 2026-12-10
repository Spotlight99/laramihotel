"use client";

import Reveal from "@/components/Reveal";

const ADDRESS = "No 10 Chief Chung Street, Aleto Eleme, Rivers State, Nigeria";
// Approximate coordinates for Aleto, Eleme, Rivers State.
const LAT = 4.8185;
const LNG = 7.0922;
const MAP_SRC = `https://www.openstreetmap.org/export/embed.html?bbox=${LNG - 0.012}%2C${LAT - 0.008}%2C${LNG + 0.012}%2C${LAT + 0.008}&layer=mapnik&marker=${LAT}%2C${LNG}`;
const OSM_LINK = `https://www.openstreetmap.org/?mlat=${LAT}&mlon=${LNG}#map=15/${LAT}/${LNG}`;
const DIRECTIONS = `https://www.google.com/maps/dir/?api=1&destination=${LAT},${LNG}`;

const highlights = [
  { text: "Rooms, suites & studio accommodation" },
  { text: "Full-service restaurant" },
  { text: "Lounge & karaoke club" },
  { text: "Salon services on site" },
];

export default function Location() {
  return (
    <section id="location" className="bg-[#faf8f3] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mb-12 max-w-2xl">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-gold-600">
            Find Us
          </p>
          <h2 className="font-display text-3xl font-medium tracking-tight text-forest-950 sm:text-4xl">
            In the heart of Aleto Eleme
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-forest-700">
            Easy to reach from Port Harcourt’s business districts and the
            Eleme–Onne axis — ideal for both business and leisure stays.
          </p>
        </Reveal>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:items-stretch">
          {/* Real map embed */}
          <Reveal variant="left" className="relative overflow-hidden rounded-2xl border border-forest-900/10 bg-white shadow-[0_10px_40px_rgba(27,36,32,0.08)]">
            <iframe
              title="Map showing the location of Kelvina Hotel"
              src={MAP_SRC}
              className="h-80 w-full lg:h-full lg:min-h-[440px]"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
            <a
              href={OSM_LINK}
              target="_blank"
              rel="noopener noreferrer"
              className="absolute bottom-3 left-3 rounded-md bg-white/95 px-2.5 py-1 text-[11px] text-forest-600 shadow-sm backdrop-blur transition-colors hover:text-forest-950"
            >
              View larger map
            </a>
          </Reveal>

          {/* Info */}
          <Reveal variant="right" delay={120} className="flex flex-col gap-6">
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {highlights.map((h) => (
                <li
                  key={h.text}
                  className="flex items-start gap-3 rounded-xl border border-forest-900/10 bg-white p-4"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="mt-0.5 flex-shrink-0 text-gold-600" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                  <span className="text-[13px] leading-snug text-forest-800">{h.text}</span>
                </li>
              ))}
            </ul>

            <div className="rounded-2xl bg-forest-950 p-6 text-white">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-300">
                Address
              </p>
              <p className="font-display text-lg">{ADDRESS}</p>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <a
                  href={DIRECTIONS}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-[13px] font-semibold text-forest-950 transition-colors hover:bg-white/90"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498l4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 00-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0z" />
                  </svg>
                  Get directions
                </a>
                <a
                  href="tel:+2348146800508"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-white/25 px-5 py-2.5 text-[13px] font-medium text-white transition-colors hover:border-white/50"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                  </svg>
                  +234 814 680 0508
                </a>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
