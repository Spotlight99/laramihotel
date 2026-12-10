'use client';

import { useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, MapPin, ShieldCheck } from 'lucide-react';

const HOTEL_IMAGE =
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1800&q=85&auto=format&fit=crop';
const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=1600&q=80&auto=format&fit=crop';

/**
 * Shared editorial shell for manager authentication.
 *
 * The left side carries the hotel's identity and photography; the right
 * side is a calm, paper-toned workspace for the form. It intentionally
 * mirrors the public site's forest/gold palette, Playfair headings, and
 * restrained rise + slow photographic drift instead of introducing a
 * separate generic login theme.
 */
export default function AuthShell({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  const [imageSrc, setImageSrc] = useState(HOTEL_IMAGE);
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <main className="min-h-screen bg-[#faf9f4] text-forest-950 lg:grid lg:grid-cols-[minmax(420px,46%)_1fr]">
      {/* Hotel identity panel */}
      <aside className="relative hidden overflow-hidden bg-forest-950 lg:flex lg:min-h-screen lg:flex-col">
        <Image
          src={imageSrc}
          alt="A calm guest room at Kelvina Hotel"
          fill
          priority
          sizes="46vw"
          onError={() => {
            if (!imageFailed) {
              setImageFailed(true);
              setImageSrc(FALLBACK_IMAGE);
            }
          }}
          className="ken-burns object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/95 via-forest-950/45 to-forest-950/25" aria-hidden="true" />

        <div className="relative z-10 flex items-center gap-3 px-10 pt-9">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gold-400 font-display text-base font-bold text-forest-950">
            K
          </span>
          <span>
            <span className="block font-display text-xl font-semibold leading-none text-white">
              Kelvina Hotel
            </span>
            <span className="mt-1.5 block text-[10px] font-medium uppercase tracking-[0.28em] text-gold-300">
              Port Harcourt
            </span>
          </span>
        </div>

        <div className="relative z-10 mt-auto px-10 pb-12">
          <p className="hero-rise text-[11px] font-medium uppercase tracking-[0.28em] text-gold-300" style={{ '--rise-delay': '80ms' } as React.CSSProperties}>
            Manager access
          </p>
          <h2 className="hero-rise mt-5 max-w-md font-display text-4xl font-medium leading-[1.12] text-white" style={{ '--rise-delay': '180ms' } as React.CSSProperties}>
            The quiet work behind every calm stay.
          </h2>
          <p className="hero-rise mt-4 max-w-md text-[15px] font-light leading-relaxed text-white/75" style={{ '--rise-delay': '280ms' } as React.CSSProperties}>
            Rooms, reservations, payments, and the guest experience — managed from one place.
          </p>

          <div className="hero-rise mt-9 flex flex-wrap gap-x-7 gap-y-3 border-t border-white/15 pt-6 text-[12px] text-white/70" style={{ '--rise-delay': '380ms' } as React.CSSProperties}>
            <span className="inline-flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
              Aleto Eleme, Rivers State
            </span>
            <span>29 rooms · 24/7 power</span>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
              Secure manager portal
            </span>
          </div>
        </div>
      </aside>

      {/* Form workspace */}
      <section className="relative flex min-h-screen flex-col px-5 pb-10 pt-6 sm:px-10 lg:px-14">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 lg:invisible" aria-label="Kelvina Hotel — home">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-forest-900 font-display text-sm font-bold text-gold-300">
              K
            </span>
            <span className="font-display text-lg font-semibold tracking-tight text-forest-950">
              Kelvina Hotel
            </span>
          </Link>
          <Link
            href="/"
            className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-forest-700 transition-colors hover:text-forest-950"
          >
            View website
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
          <div className="auth-panel-in">
            <p className="hero-rise text-[11px] font-semibold uppercase tracking-[0.28em] text-gold-600" style={{ '--rise-delay': '40ms' } as React.CSSProperties}>
              {eyebrow}
            </p>
            <h1 className="hero-rise mt-4 font-display text-4xl font-medium leading-[1.08] tracking-tight text-forest-950 sm:text-[2.75rem]" style={{ '--rise-delay': '140ms' } as React.CSSProperties}>
              {title}
            </h1>
            <div className="hero-rise mt-5 h-px w-12 bg-gold-500" style={{ '--rise-delay': '220ms' } as React.CSSProperties} aria-hidden="true" />
            <p className="hero-rise mt-5 text-[15px] leading-relaxed text-forest-800/70" style={{ '--rise-delay': '280ms' } as React.CSSProperties}>
              {intro}
            </p>

            <div className="mt-9">{children}</div>
          </div>
        </div>

        <p className="mx-auto w-full max-w-6xl text-[12px] leading-relaxed text-forest-800/50">
          Authorised managers only. Activity in this portal is recorded in the hotel history.
        </p>
      </section>
    </main>
  );
}
