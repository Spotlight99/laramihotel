'use client';

import { useCallback, useEffect, useRef, useState, startTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  TransitionContext,
  type TransitionContextValue,
  reducedMotion,
  vtSupported,
} from '@/lib/transition';

/**
 * TransitionProvider — one delegated handler for every in-app navigation.
 *
 * Rather than refactoring every link in the app onto a custom <Link> wrapper
 * (a wholesale refactor risks breaking admin auth, booking state and tests),
 * we listen at document level for clicks on <a>/<Link> that point at a
 * same-origin path and route them through document.startViewTransition.
 * Raw `<a href="/#rooms">` links that used to hard-reload now navigate as
 * Next client-side routes too: same destination, but with a cross-fade
 * instead of a full document flash, and without losing SPA state.
 *
 * Contract (same as the 2026 reference implementation, next-view-transitions):
 * startViewTransition(() => React.startTransition(() => router.push(href))).
 * The transition's update callback commits the route change in React's
 * transition lane; the browser captures the new snapshot at the next
 * rendering opportunity, so the visitor keeps seeing the old page until the
 * new one is painted — no blank flash. On browsers without the API, or for
 * reduced-motion users, the click simply becomes a normal client navigation.
 *
 * In-page anchors (#rooms, #home): long jumps LAND INSTANTLY (no flight
 * through the page — that animated travel is the "fast scroll on button
 * tap" visitors flagged). Short hops keep native smooth. Cross-route
 * taps without the View Transitions API (Safari) land at top instantly
 * with a brief content fade. ScrollRestoration's reload contract is
 * untouched.
 */
export default function TransitionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isPending, setPending] = useState(false);
  const pushRef = useRef(router.push);
  const navigatingRef = useRef(false);
  useEffect(() => { pushRef.current = router.push; }, [router.push]);

  const go = useCallback((dest: string) => {
    const plain = () => pushRef.current(dest);

    // Safari / reduced-motion fallback: navigation must LAND at the top,
    // never fly there under `scroll-behavior: smooth`, and get a brief
    // content fade so the swap doesn't read as a glitch.
    if (!vtSupported() || reducedMotion()) {
      document.documentElement.classList.add('no-smooth-scroll');
      document.body.classList.add('route-fading');
      plain();
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        setTimeout(() => {
          document.documentElement.classList.remove('no-smooth-scroll');
          document.body.classList.remove('route-fading');
        }, 160);
      });
      return;
    }

    navigatingRef.current = true;
    setPending(true);
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      navigatingRef.current = false;
      setPending(false);
    };
    // Safety net: never leave the progress bar / guard stuck on.
    const guard = setTimeout(done, 5000);

    try {
      const transition = document.startViewTransition(() => {
        startTransition(() => plain());
      });
      transition.finished.catch(() => {}).finally(() => {
        clearTimeout(guard);
        done();
      });
    } catch {
      clearTimeout(guard);
      done();
      plain();
    }
  }, []);

  useEffect(() => {
    function canTransition(el: HTMLAnchorElement): boolean {
      if (el.target === '_blank') return false;
      if (el.hasAttribute('download')) return false;
      const href = el.getAttribute('href') || '';
      if (!href) return false;
      if (href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return false;
      if (href.startsWith('#')) return false; // pure anchor — smooth scroll owns it
      return true;
    }

    // Instant landing for long in-page jumps: place the visitor exactly
    // at the target instead of flying there. Short hops (<1.5 viewports)
    // keep the gentle native smooth scroll.
    function landInstantly(hash: string): boolean {
      let el: Element | null = null;
      try { el = document.querySelector(hash); } catch { el = null; }
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      const top = rect.top + window.scrollY;
      const distance = Math.abs(top - window.scrollY);
      if (distance <= window.innerHeight * 1.5) return false; // short hop: native smooth ok
      const root = document.documentElement;
      root.classList.add('no-smooth-scroll');
      window.scrollTo({ top, behavior: 'instant' as ScrollBehavior });
      // Keep the URL/hash in sync exactly like a native anchor tap.
      history.pushState(null, '', hash);
      // Repin once after paint in case late layout shifted the target.
      requestAnimationFrame(() => {
        const el2 = document.querySelector(hash);
        if (el2) {
          const t2 = el2.getBoundingClientRect().top + window.scrollY;
          if (Math.abs(t2 - window.scrollY) > 2) {
            window.scrollTo({ top: t2, behavior: 'instant' as ScrollBehavior });
          }
        }
        setTimeout(() => root.classList.remove('no-smooth-scroll'), 80);
      });
      return true;
    }

    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (e.button !== 0) return;
      if (navigatingRef.current) { e.preventDefault(); return; }

      const target = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!target) return;

      const rawHref = target.getAttribute('href') || '';
      // Pure in-page anchor tap: land instantly when far, else native.
      if (rawHref.startsWith('#')) {
        if (landInstantly(rawHref)) e.preventDefault();
        return;
      }
      if (!canTransition(target)) return;

      const url = new URL(target.href, window.location.href);
      if (url.origin !== window.location.origin) return; // external: native

      const dest = url.pathname + url.search + url.hash;
      const here = window.location.pathname + window.location.search + window.location.hash;
      if (dest === here) return; // same URL: native handles it

      // Same-page hash change via path+hash (e.g. /#rooms from /booking):
      // push the route, then land instantly on the section.
      if (url.pathname === window.location.pathname && url.hash) {
        if (landInstantly(url.hash)) {
          e.preventDefault();
          return;
        }
        return; // short hop: let Next/native handle it
      }

      e.preventDefault();
      go(dest);
    }

    // Capture phase: pre-empt Next's own Link handler (which would otherwise
    // wrap the route change in startTransition without a view transition).
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.documentElement.classList.remove('no-smooth-scroll');
      document.body.classList.remove('route-fading');
    };
  }, [go]);

  const value: TransitionContextValue = {
    push: go,
    isPending,
    isSupported: vtSupported() && !reducedMotion(),
  };

  return <TransitionContext.Provider value={value}>{children}</TransitionContext.Provider>;
}
