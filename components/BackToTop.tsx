'use client';

import { useEffect, useState } from 'react';

export default function BackToTop() {
  // Visible whenever the visitor has scrolled past the hero — including
  // over the Rooms section, which is exactly where it is most needed.
  // (It used to hide itself over #rooms so it would not cover a Reserve
  // button; the rooms rebuild keeps Reserve clear of the bottom-right
  // corner on mobile, so the button can safely stay visible throughout.)
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setVisible(window.scrollY > 300);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    // Instant placement: a smooth flight from deep in the page is the
    // "fast scroll" visitors complain about. The button appears because
    // they asked for the top — put them there, immediately.
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={scrollToTop}
      className={`fixed bottom-5 right-4 z-[60] flex h-12 w-12 items-center justify-center rounded-full border border-gold-400/40 bg-gold-500 text-white shadow-[0_16px_40px_rgba(201,144,26,0.28)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_48px_rgba(201,144,26,0.35)] sm:bottom-8 sm:right-6 sm:h-14 sm:w-14 ${
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 sm:h-6 sm:w-6">
        <path d="M12 19V5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="m6 11 6-6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
