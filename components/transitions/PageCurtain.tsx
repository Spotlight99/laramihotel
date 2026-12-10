'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { RESTORE_DONE_EVENT } from '@/lib/scrollRestore';

/**
 * Brand "curtain" for full-document loads (hard reload, direct URL open).
 *
 * Why the handshake exists: a reload used to white-flash, then the visitor
 * watched the page fast-scroll while scroll restoration repinned against
 * late layout. The curtain now COVERS that whole settle window:
 *
 *  - ScrollRestoration restores synchronously during hydration and fires
 *    'kelvina:restore-done' only when the position is provably stable.
 *  - This curtain lifts on that event (or a 2.4s hard cap, so it can never
 *    trap anyone), never on a fixed 32ms timer.
 *  - Pointer-events are none from the first frame, so a user scroll during
 *    the settle cancels the restore AND lifts the curtain instantly.
 *  - Reduced-motion: no curtain at all (restore is still synchronous).
 */
export default function PageCurtain() {
  const [phase, setPhase] = useState<'in' | 'out' | 'gone'>('in');
  const pathname = usePathname();
  const first = useRef(true);
  const settledRef = useRef(false);

  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    // Only on full document loads, not SPA route changes (pathname changes
    // don't remount root layout, but guard anyway for safety).
    const nav = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
    if (nav !== 'reload' && nav !== 'navigate' && nav !== 'back_forward') {
      setPhase('gone');
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPhase('gone');
      return;
    }

    let outTimer: ReturnType<typeof setTimeout> | null = null;
    let goneTimer: ReturnType<typeof setTimeout> | null = null;

    const lift = () => {
      if (settledRef.current) return;
      settledRef.current = true;
      // One paint after the settle signal before lifting — lets the final
      // repin paint underneath, so the reveal is the settled page.
      requestAnimationFrame(() => {
        setPhase('out');
        goneTimer = setTimeout(() => setPhase('gone'), 620);
      });
    };

    const onDone = () => lift();
    const onUserGesture = () => lift();
    window.addEventListener(RESTORE_DONE_EVENT, onDone);
    // Any attempt to interact lifts the curtain immediately.
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((ev) =>
      window.addEventListener(ev, onUserGesture, { passive: true })
    );

    // Hard caps: lift by 2.4s no matter what; gone by then + animation.
    const cap = setTimeout(lift, 2400);
    outTimer = cap;

    // Edge case: restore already finished before this mounted (fast SPA
    // remounts, prerender quirks) — lift after one paint instead of hanging.
    const noSignal = setTimeout(() => {
      if (!settledRef.current) lift();
    }, 2600);

    return () => {
      window.removeEventListener(RESTORE_DONE_EVENT, onDone);
      ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((ev) =>
        window.removeEventListener(ev, onUserGesture)
      );
      clearTimeout(cap);
      clearTimeout(noSignal);
      if (outTimer) clearTimeout(outTimer);
      if (goneTimer) clearTimeout(goneTimer);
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
