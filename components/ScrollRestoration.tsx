'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { markRestoreDone } from '@/lib/scrollRestore';

/** Layout effect on the client (restore before first hydrated paint),
 *  plain effect during SSR to avoid React's server warning. */
const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Scroll restoration (anchor-based).
 *
 * Why anchor-based: restoring a raw pixel offset is fragile. If content
 * above the visitor changes height between save and reload — the Rooms
 * pager resetting, a font swapping in, an image finishing — the same
 * pixel is a different place in the page, and the visitor lands in the
 * wrong section even though the number is "correct".
 *
 * So we save the *place*: an element near the top of the viewport
 * (preferring a section with an id) plus the offset from that element's
 * top. On reload (and on Back/Forward) we re-locate that element after
 * the page settles and put the visitor back relative to it — same
 * content in view, regardless of height changes elsewhere.
 *
 * Rules that uphold that contract:
 * - A saved position always beats a URL hash on reload. Browsers jump to
 *   `#rooms` first and the saved spot must win — otherwise every reload
 *   from a section link throws the visitor back to that section's top.
 *   The hash is only honoured on a fresh navigation with no saved spot.
 * - Fresh navigations (no saved spot for this URL) start at the top —
 *   or at the hash target if there is one. A stale saved spot from an
 *   earlier visit never hijacks a new click.
 * - The saver never runs while a restore is in flight, so the browser's
 *   own hash jump / restore position can never overwrite the saved spot
 *   mid-flight.
 * - Any manual scroll cancels the restore, so this never fights the
 *   visitor. Reduced-motion users restore instantly; everyone else gets
 *   a quick repin as late content settles.
 */

const KEY_PREFIX = 'scrollanchor:';

interface Anchor {
  /** element id, or a fallback positional selector */
  el: string;
  /** px from the element's top to the viewport top at save time */
  offset: number;
  /** raw scrollY fallback, used if the element can't be found later */
  y: number;
}

const ANCHOR_SELECTOR =
  'section[id], main [id], footer, h1, h2, h3, [data-scroll-anchor]';

function keyFor(pathname: string): string {
  return `${KEY_PREFIX}${pathname}`;
}

function readAnchor(pathname: string): Anchor | null {
  try {
    const raw = sessionStorage.getItem(keyFor(pathname));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Anchor;
    return typeof parsed?.y === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

function writeAnchor(pathname: string, anchor: Anchor) {
  try {
    sessionStorage.setItem(keyFor(pathname), JSON.stringify(anchor));
  } catch {
    /* storage unavailable (private mode, quota) — restore is best-effort */
  }
}

/**
 * Describe the visitor's current place: the nearest anchor element at or
 * above the viewport top, plus how far below its top the viewport sits.
 */
function captureAnchor(): Anchor {
  const y = window.scrollY;
  const probe = 8; // just under the viewport's top edge
  const underTop = document.elementFromPoint(window.innerWidth / 2, probe);

  let el: Element | null = null;
  let node: Element | null = underTop;
  // Walk up to a recognisable anchor (a section, or any id'd ancestor).
  while (node && node !== document.body) {
    if (node.id || node.tagName === 'SECTION' || node.tagName === 'FOOTER') {
      el = node;
      break;
    }
    node = node.parentElement;
  }
  // If whatever is under the top edge isn't anchored, fall back to the
  // last section whose top is above the viewport top.
  if (!el) {
    const sections = Array.from(document.querySelectorAll('[id]'));
    for (let i = sections.length - 1; i >= 0; i -= 1) {
      const top = sections[i].getBoundingClientRect().top + y;
      if (top <= y + 2) {
        el = sections[i];
        break;
      }
    }
  }

  if (!el) return { el: '', offset: 0, y };

  const elTop = el.getBoundingClientRect().top + y;
  const selector = el.id ? `#${CSS.escape(el.id)}` : el.tagName.toLowerCase();
  return { el: selector, offset: Math.max(0, Math.round(y - elTop)), y };
}

function findAnchorEl(selector: string): Element | null {
  if (!selector) return null;
  try {
    const el = document.querySelector(selector);
    if (el) return el;
    // Positional fallback (e.g. "footer"): first match that behaves.
    return document.querySelector(selector.split(' ')[0]) ?? null;
  } catch {
    return null;
  }
}

/** Where the saved anchor sits right now, in absolute page px. */
function anchorY(anchor: Anchor): number {
  const el = findAnchorEl(anchor.el);
  if (el) {
    return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY + anchor.offset));
  }
  return anchor.y;
}

export default function ScrollRestoration() {
  const pathname = usePathname();
  // True only while a restore for THIS navigation is still settling.
  const restoringRef = useRef(false);
  const userScrolledRef = useRef(false);

  // ---- Restore decision, per navigation ---------------------------------
  // useIsomorphicLayoutEffect (not useEffect): the first repin must run
  // synchronously before the browser paints the hydrated tree. The brand
  // curtain covers everything from SSR paint until markRestoreDone(), so
  // the visitor never sees the top-of-page flash or any repin travel.
  useIsomorphicLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('scrollRestoration' in history)) return;

    history.scrollRestoration = 'manual';

    const nav = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    const navType = nav?.type; // 'navigate' | 'reload' | 'back_forward'
    const saved = readAnchor(pathname);
    const hash = window.location.hash;

    /** Scroll to an absolute Y instantly — never animated.
     *  behavior:'auto' defers to the CSS `scroll-behavior: smooth`, turning
     *  a restore into a slow crawl the saver then records mid-flight.
     *  'instant' is explicit in every modern browser (scrollToOptions). */
    const jumpTo = (target: number) => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const clamped = Math.max(0, Math.min(target, Math.max(0, max)));
      window.scrollTo({ top: clamped, behavior: 'instant' as ScrollBehavior });
    };

    const cancelled = () => userScrolledRef.current;

    // Any real user scroll cancels an in-flight restore. Wheel, touch and
    // keyboard scrolls all count; programmatic scrolls do not fire these.
    const onUserScroll = () => {
      userScrolledRef.current = true;
      restoringRef.current = false;
    };
    const scrollEvents = ['wheel', 'touchstart', 'keydown'] as const;
    scrollEvents.forEach((ev) => window.addEventListener(ev, onUserScroll, { passive: true }));

    let timers: ReturnType<typeof setTimeout>[] = [];

    // Lock smooth scrolling for the whole settle window: the CSS
    // `scroll-behavior: smooth` would otherwise turn the browser's own
    // hash jump into an animated flight under the curtain.
    const prevBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';

    // Signal exactly once per navigation: PageCurtain lifts on this.
    let doneSignalled = false;
    const signalDone = () => {
      if (doneSignalled) return;
      doneSignalled = true;
      restoringRef.current = false;
      document.documentElement.style.scrollBehavior = prevBehavior;
      markRestoreDone();
    };
    // A user scroll cancels the restore — lift the curtain immediately.
    const origOnUserScroll = onUserScroll;
    const onUserScrollAndLift = () => {
      origOnUserScroll();
      signalDone();
    };
    scrollEvents.forEach((ev) =>
      window.removeEventListener(ev, onUserScroll)
    );
    scrollEvents.forEach((ev) =>
      window.addEventListener(ev, onUserScrollAndLift, { passive: true })
    );

    // RELOAD / BACK-FORWARD with a saved anchor: the saved place wins —
    // over the URL hash and over the browser's default jump to top.
    if (saved && (navType === 'reload' || navType === 'back_forward' || !hash)) {
      restoringRef.current = true;
      userScrolledRef.current = false;

      const repin = () => {
        if (cancelled()) return;
        jumpTo(anchorY(saved));
      };

      // Immediate (SSR content is usually already laid out), then repin
      // as fonts/images/late sections settle. Each repin re-locates the
      // anchor element, so height changes above it don't drift the place.
      //
      // Settle detection: a repin only "counts" if the scroll position is
      // unchanged 250ms later; the first time two consecutive repins agree
      // (or fonts are ready and position is stable), we signal done and
      // the curtain lifts. Hard cap 2.2s so the curtain never traps anyone.
      repin();
      let lastY = window.scrollY;
      let stableCount = 0;
      let loadSeen = document.readyState === 'complete';
      const settleCheck = () => {
        if (cancelled()) return;
        repin();
        const y = window.scrollY;
        if (y === lastY) {
          stableCount += 1;
        } else {
          stableCount = 0;
          lastY = y;
        }
        const fontsOk = !document.fonts?.ready || (document.fonts as FontFaceSet & {status?: string}).status !== 'loading';
        const canFinish = loadSeen && stableCount >= 2 && fontsOk;
        if (canFinish) {
          signalDone();
        }
      };
      const onLoad = () => {
        loadSeen = true;
        settleCheck();
      };
      if (!loadSeen) window.addEventListener('load', onLoad, { once: true });
      if (document.fonts?.ready) {
        document.fonts.ready.then(() => settleCheck()).catch(() => {});
      }
      timers = [250, 500, 800, 1200, 1700, 2200].map((ms) =>
        setTimeout(settleCheck, ms)
      );
      timers.push(
        setTimeout(() => {
          window.removeEventListener('load', onLoad);
          signalDone(); // hard cap — never hold the curtain hostage
        }, 2200)
      );
    } else if (hash && navType === 'navigate') {
      // Fresh visit to a section link: go to that section, and treat it
      // as the saved place for this URL from now on.
      //
      // Repin on a settle schedule (not a one-shot): hydration may build
      // the section after first paint, and late content above it shifts
      // its top. Each repin re-measures and jumps instantly — the visitor
      // ends on the section instead of drifting to the top of the page.
      restoringRef.current = true;
      userScrolledRef.current = false;
      const repinHash = () => {
        if (cancelled()) return;
        let el: Element | null = null;
        try { el = document.querySelector(hash); } catch { el = null; }
        if (el) {
          jumpTo(el.getBoundingClientRect().top + window.scrollY);
          writeAnchor(pathname, captureAnchor());
        }
      };
      repinHash();
      let lastY = window.scrollY;
      let stableCount = 0;
      let loadSeen = document.readyState === 'complete';
      const settleCheck = () => {
        if (cancelled()) return;
        repinHash();
        const y = window.scrollY;
        if (y === lastY) {
          stableCount += 1;
        } else {
          stableCount = 0;
          lastY = y;
        }
        if (loadSeen && stableCount >= 2) signalDone();
      };
      const onLoad = () => {
        loadSeen = true;
        settleCheck();
      };
      if (!loadSeen) window.addEventListener('load', onLoad, { once: true });
      if (document.fonts?.ready) {
        document.fonts.ready.then(settleCheck).catch(() => {});
      }
      timers = [250, 500, 800, 1200, 1700].map((ms) =>
        setTimeout(settleCheck, ms)
      );
      timers.push(
        setTimeout(() => {
          window.removeEventListener('load', onLoad);
          signalDone();
        }, 1900)
      );
    } else {
      // Plain fresh navigation: top of page. Clear any stale anchor from
      // a previous visit so it can never hijack this navigation later.
      jumpTo(0);
      try {
        sessionStorage.removeItem(keyFor(pathname));
      } catch {
        /* ignore */
      }
      restoringRef.current = false;
      signalDone();
    }

    const cleanupTimers = timers;
    return () => {
      cleanupTimers.forEach(clearTimeout);
      scrollEvents.forEach((ev) =>
        window.removeEventListener(ev, onUserScrollAndLift)
      );
      document.documentElement.style.scrollBehavior = prevBehavior;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // ---- Save the visitor's place as they scroll --------------------------
  // Debounced 200ms: only a settled position is ever recorded. During any
  // programmatic flight (browser hash jump, anchor smooth-scroll) every
  // intermediate position is ignored, so a reload mid-flight can never
  // persist a half-travelled spot over the real one. Paused entirely
  // while a restore is running.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const onScroll = () => {
      if (restoringRef.current) return; // never overwrite mid-restore
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (restoringRef.current) return;
        writeAnchor(pathname, captureAnchor());
      }, 200);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (timer) clearTimeout(timer);
    };
  }, [pathname]);

  return null;
}
