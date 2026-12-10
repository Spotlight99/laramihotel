"use client";

import { useState, useEffect, type CSSProperties } from "react";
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

  // Close on Escape, on any tap outside the sheet/toggle, and when the
  // viewport grows to desktop (avoids a stuck open sheet at md+ where the
  // toggle itself is hidden). All paths go through setOpen(false), so the
  // sheet's exit animation and the icon morph-back always play.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Element;
      if (t.closest("#mobile-nav") || t.closest('[aria-controls="mobile-nav"]')) return;
      setOpen(false);
    };
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = () => { if (mq.matches) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    mq.addEventListener("change", onChange);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
      mq.removeEventListener("change", onChange);
    };
  }, [open]);

  return (
    <header
      className={`site-header fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        solid
          ? "bg-[#faf8f3]/95 backdrop-blur border-b border-forest-900/10"
          : "bg-transparent"
      }`}
    >
      <div className="relative z-10 mx-auto flex h-[72px] max-w-7xl items-center justify-between px-6">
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

        {/* Mobile toggle — bars morph into an X when open */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          className={`md:hidden flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
            solid ? "text-forest-950" : "text-white"
          }`}
        >
          <span className={`menu-icon ${open ? "is-open" : ""}`} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>
      </div>

      {/* Tap-to-dismiss backdrop: covers the rest of the screen while the
          sheet is open so a tap anywhere outside the sheet closes it (with
          the exit animation). Stays mounted while closing, like the sheet. */}
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className={`menu-backdrop md:hidden ${open ? "is-visible" : ""}`}
      />

      {/* Mobile sheet — always mounted so the close animation can play;
          visibility:hidden keeps closed links out of the tab order. */}
      <div
        id="mobile-nav"
        aria-hidden={!open}
        className={`mobile-menu md:hidden border-t border-forest-900/10 bg-[#faf8f3] shadow-xl ${
          open ? "is-open visible" : "invisible"
        }`}
      >
        <div>
          <nav className="flex flex-col gap-1 px-6 py-6">
            {LINKS.map((l, i) => (
              <a
                key={l.href}
                href={linkFor(l.href)}
                tabIndex={open ? undefined : -1}
                onClick={() => setOpen(false)}
                style={{ "--nav-delay": `${i * 45}ms` } as CSSProperties}
                className="nav-link rounded-lg px-3 py-3 text-base font-medium text-forest-900 hover:bg-forest-900/5"
              >
                {l.label}
              </a>
            ))}
            <a
              href={onHome ? "#booking-search" : "/#rooms"}
              tabIndex={open ? undefined : -1}
              onClick={() => setOpen(false)}
              style={{ "--nav-delay": `${LINKS.length * 45}ms` } as CSSProperties}
              className="nav-link btn-gold mt-3 rounded-full px-5 py-3 text-center text-sm font-semibold"
            >
              Book now
            </a>
          </nav>
        </div>
      </div>
    </header>
  );
}
