'use client';

import { useEffect, useState } from 'react';

export default function BackToTop() {
  const [visible, setVisible] = useState(false);
  const [overRooms, setOverRooms] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setVisible(window.scrollY > 300);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // The rooms list puts a Reserve button at the right edge of every row, which is
  // exactly where this button sits. Hide it while that section is on screen so it
  // never covers a booking CTA.
  useEffect(() => {
    const section = document.getElementById('rooms');
    if (!section || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => setOverRooms(entry.isIntersecting),
      { rootMargin: '0px 0px -15% 0px' }
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={scrollToTop}
      className={`fixed bottom-5 right-4 z-[60] flex h-12 w-12 items-center justify-center rounded-full border border-gold-400/40 bg-gold-500 text-white shadow-[0_16px_40px_rgba(201,144,26,0.28)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_48px_rgba(201,144,26,0.35)] sm:bottom-8 sm:right-6 sm:h-14 sm:w-14 ${
        visible && !overRooms ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 sm:h-6 sm:w-6">
        <path d="M12 19V5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="m6 11 6-6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
