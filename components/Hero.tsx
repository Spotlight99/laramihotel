"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

// Placeholder hero photo until the hotel supplies a professional shot.
// Swap this one constant for the real image when it's ready.
const HERO_IMAGE =
  "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1800&q=85&auto=format&fit=crop";

export default function Hero() {
  const [src, setSrc] = useState(HERO_IMAGE);
  const [failed, setFailed] = useState(false);

  // Nudge the hero content in after mount so it never flashes mid-transition.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  return (
    <section id="home" className="relative min-h-[92vh] flex items-end overflow-hidden bg-forest-950">
      {/* Background photograph — the hotel's own */}
      <Image
        src={src}
        alt="A guest room at Kelvina Hotel"
        fill
        priority
        fetchPriority="high"
        sizes="100vw"
        onError={() => {
          if (!failed) {
            setFailed(true);
            setSrc("https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=1600&q=80&auto=format&fit=crop");
          }
        }}
        className="ken-burns object-cover object-center"
      />

      {/* Scrim for legibility — single directional gradient, no double-stack */}
      <div className="absolute inset-0 bg-gradient-to-t from-forest-950/90 via-forest-950/35 to-forest-950/25" />

      {/* Content — bottom-anchored, left-aligned */}
      <div
        className={`relative z-10 w-full max-w-7xl mx-auto px-6 pb-16 pt-32 transition-all duration-700 ${
          ready ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
        }`}
      >
        <p className="hero-rise text-gold-300 text-[11px] font-medium tracking-[0.28em] uppercase mb-5" style={{ "--rise-delay": "0ms" } as React.CSSProperties}>
          Aleto, Port Harcourt · Rivers State
        </p>

        <h1 className="hero-rise font-display text-white font-medium leading-[1.08] tracking-tight text-[clamp(2.2rem,4.6vw,3.6rem)] max-w-2xl" style={{ "--rise-delay": "120ms" } as React.CSSProperties}>
          A calm, comfortable stay in the heart of Port Harcourt.
        </h1>

        <p className="hero-rise mt-5 max-w-lg text-white/80 text-base sm:text-lg font-light leading-relaxed" style={{ "--rise-delay": "240ms" } as React.CSSProperties}>
          Modern rooms, 24/7 power and warm hospitality. Book direct for the
          best rate, with no booking fees.
        </p>

        {/* One primary CTA + one quiet secondary */}
        <div className="hero-rise mt-9 flex flex-col sm:flex-row sm:items-center gap-3" style={{ "--rise-delay": "360ms" } as React.CSSProperties}>
          <a
            href="#booking-search"
            className="btn-gold inline-flex items-center justify-center rounded-full px-8 py-3.5 text-sm font-semibold tracking-wide"
          >
            Check availability
          </a>
          <a
            href="#rooms"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-white/30 px-8 py-3.5 text-sm font-medium text-white transition-colors hover:border-white/60 hover:bg-white/5"
          >
            View rooms
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </a>
        </div>

        {/* Single honest trust line */}
        <p className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-white/60">
          {["Free cancellation", "Pay on arrival", "24/7 power & security"].map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
              {t}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}
