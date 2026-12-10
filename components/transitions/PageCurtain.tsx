'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Brand "curtain" for full-document loads (hard reload, direct URL open,
 * cold navigation between Next segments that the framework re-renders).
 *
 * Why: a full reload used to be a white flash → content pop. Now a forest
 * panel with the gold K crest + a shimmer bar covers the page for one paint,
 * then lifts with a gentle rise as the hero entrance cascades in underneath.
 * It never blocks the anchor scroll fix: the curtain is pointer-events:none
 * from the first frame, the document scrolls immediately underneath it, and
 * reduced-motion skips the animation entirely (instant lift, no covering).
 */
export default function PageCurtain() {
  const [phase, setPhase] = useState<'in' | 'out' | 'gone'>('in');
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    // Only on full document loads, not SPA route changes (pathname changes
    // don't remount root layout, but guard anyway for safety).
    const nav = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
    if (nav !== 'reload' && nav !== 'navigate') {
      setPhase('gone');
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPhase('gone');
      return;
    }
    // Hold one paint, then lift.
    const r1 = requestAnimationFrame(() => {
      const r2 = requestAnimationFrame(() => setPhase('out'));
      return () => cancelAnimationFrame(r2);
    });
    const done = setTimeout(() => setPhase('gone'), 620);
    return () => {
      cancelAnimationFrame(r1);
      clearTimeout(done);
    };
    // Deliberately once per full document load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === 'gone') return null;

  return (
    <div
      aria-hidden="true"
      className={`page-curtain ${phase === 'out' ? 'page-curtain-out' : ''}`}
    >
      <div className="page-curtain-inner">
        <span className="page-curtain-mark">K</span>
        <span className="page-curtain-rule" />
        <span className="page-curtain-word">Kelvina Hotel</span>
      </div>
    </div>
  );
}
