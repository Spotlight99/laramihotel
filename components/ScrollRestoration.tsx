'use client';

import { useEffect } from 'react';

/**
 * Keeps the visitor where they were when the page is reloaded or revisited
 * via Back/Forward.
 *
 * The browser's native scroll restoration is unreliable here: the global
 * `scroll-behavior: smooth` turns the restore jump into a long animation,
 * and late-loading content (images, fonts) shifts page height after the
 * browser has already restored, landing the visitor in the wrong section.
 *
 * Strategy:
 *  - Take over restoration (`history.scrollRestoration = 'manual'`).
 *  - Continuously remember the scroll position per path in sessionStorage.
 *  - On reload/back-forward (or a reload that carries a #section hash),
 *    re-apply the exact position — instantly, and again for a short while
 *    after load so late layout shifts settle back to the same spot.
 *  - Never fight the visitor: any manual scroll input cancels restoring.
 */
export default function ScrollRestoration() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const { history } = window;
    if ('scrollRestoration' in history) {
      history.scrollRestoration = 'manual';
    }

    const keyFor = (url: string) => `scrollpos:${url}`;
    const currentKey = () =>
      keyFor(`${window.location.pathname}${window.location.search}`);

    // ── Remember where the visitor is ────────────────────────────────────
    let ticking = false;
    const save = () => {
      try {
        sessionStorage.setItem(currentKey(), String(window.scrollY));
      } catch {
        /* storage unavailable (private mode) — restoration is best-effort */
      }
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        save();
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', save);

    // ── Restore on reload / back-forward ─────────────────────────────────
    const nav = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    const isRestoreLoad =
      nav?.type === 'reload' || nav?.type === 'back_forward';

    let userTookOver = false;
    const takeOver = () => {
      userTookOver = true;
    };
    const takeoverEvents = ['wheel', 'touchmove', 'keydown'] as const;
    if (isRestoreLoad) {
      takeoverEvents.forEach((event) =>
        window.addEventListener(event, takeOver, { passive: true }),
      );
    }

    const timers: number[] = [];
    const restoreOnce = () => {
      if (userTookOver) return;
      const { hash } = window.location;

      if (hash) {
        // Reloaded with a section in the URL (e.g. /#facilities): pin that
        // section again after late content settles, instead of trusting
        // the browser's one-shot anchor jump before images/fonts arrive.
        let el: HTMLElement | null = null;
        try {
          el = document.getElementById(decodeURIComponent(hash.slice(1)));
        } catch {
          el = null;
        }
        if (el) {
          el.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
        }
        return;
      }

      try {
        const saved = sessionStorage.getItem(currentKey());
        if (saved === null) return;
        const y = Number(saved);
        if (Number.isFinite(y) && y >= 0) {
          window.scrollTo({ top: y, left: 0, behavior: 'instant' as ScrollBehavior });
        }
      } catch {
        /* ignore */
      }
    };

    if (isRestoreLoad) {
      restoreOnce();
      // Re-apply while images/fonts finish shifting the layout.
      [250, 700, 1400].forEach((ms) => {
        timers.push(window.setTimeout(restoreOnce, ms));
      });
      window.addEventListener('load', restoreOnce);
    }

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', save);
      window.removeEventListener('load', restoreOnce);
      takeoverEvents.forEach((event) =>
        window.removeEventListener(event, takeOver),
      );
      timers.forEach((t) => window.clearTimeout(t));
      save();
    };
  }, []);

  return null;
}
