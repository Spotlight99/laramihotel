"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "#rooms", label: "Rooms" },
  { href: "#facilities", label: "Facilities" },
  { href: "#location", label: "Location" },
  { href: "#contact", label: "Contact" },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const onHome = pathname === "/";
  // On any page other than the homepage, the header sits on a light background
  // and its hash links must point back to the homepage sections.
  const solid = scrolled || !onHome;
  const linkFor = (hash: string) => (onHome ? hash : `/${hash}`);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock body scroll while the mobile sheet is open
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        solid
          ? "bg-[#faf8f3]/95 backdrop-blur border-b border-forest-900/10"
          : "bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-6">
        {/* Brand */}
        <a href={onHome ? "#home" : "/"} className="flex items-center gap-3" aria-label="Kelvina Hotel — home">
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-full font-display text-sm font-bold transition-colors ${
              solid ? "bg-forest-900 text-gold-300" : "bg-gold-400 text-forest-950"
            }`}
          >
            K
          </span>
          <span className={`font-display text-lg font-semibold tracking-tight transition-colors ${solid ? "text-forest-950" : "text-white"}`}>
            Kelvina Hotel
          </span>
        </a>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-8 md:flex">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={linkFor(l.href)}
              className={`text-[13px] font-medium tracking-wide transition-colors ${
                solid ? "text-forest-800 hover:text-forest-950" : "text-white/85 hover:text-white"
              }`}
            >
              {l.label}
            </a>
          ))}
          <a
            href={onHome ? "#booking-search" : "/#rooms"}
            className={`rounded-full px-5 py-2.5 text-[13px] font-semibold transition-colors ${
              solid ? "btn-gold" : "bg-white text-forest-950 hover:bg-white/90"
            }`}
          >
            Book now
          </a>
        </nav>

        {/* Mobile toggle */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          className={`md:hidden flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
            solid ? "text-forest-950" : "text-white"
          }`}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
            {open ? (
              <path d="M6 6l12 12M18 6L6 18" />
            ) : (
              <>
                <path d="M4 7h16" />
                <path d="M4 12h16" />
                <path d="M4 17h16" />
              </>
            )}
          </svg>
        </button>
      </div>

      {/* Mobile sheet */}
      {open && (
        <div className="md:hidden border-t border-forest-900/10 bg-[#faf8f3] px-6 py-6 shadow-xl">
          <nav className="flex flex-col gap-1">
            {LINKS.map((l) => (
              <a
                key={l.href}
                href={linkFor(l.href)}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-3 text-base font-medium text-forest-900 hover:bg-forest-900/5"
              >
                {l.label}
              </a>
            ))}
            <a
              href={onHome ? "#booking-search" : "/#rooms"}
              onClick={() => setOpen(false)}
              className="btn-gold mt-3 rounded-full px-5 py-3 text-center text-sm font-semibold"
            >
              Book now
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
