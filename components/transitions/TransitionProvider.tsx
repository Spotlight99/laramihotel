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
 * Anchors (#rooms, #home) are left to ScrollRestoration + native smooth
 * scroll — view transitions never touch in-page anchor jumps, so the scroll
 * contract stays exactly as verified.
 */
export default function TransitionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isPending, setPending] = useState(false);
  const pushRef = useRef(router.push);
  const navigatingRef = useRef(false);
  useEffect(() => { pushRef.current = router.push; }, [router.push]);

  const go = useCallback((dest: string) => {
    const plain = () => pushRef.current(dest);

    if (!vtSupported() || reducedMotion()) {
      plain();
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

    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (e.button !== 0) return;
      if (navigatingRef.current) { e.preventDefault(); return; }

      const target = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!target || !canTransition(target)) return;

      const url = new URL(target.href, window.location.href);
      if (url.origin !== window.location.origin) return; // external: native

      const dest = url.pathname + url.search + url.hash;
      const here = window.location.pathname + window.location.search + window.location.hash;
      if (dest === here) return; // same URL: native handles it
      // Pure in-page hash navigation stays out of the transition system.
      if (url.pathname === window.location.pathname && url.hash) return;

      e.preventDefault();
      go(dest);
    }

    // Capture phase: pre-empt Next's own Link handler (which would otherwise
    // wrap the route change in startTransition without a view transition).
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [go]);

  const value: TransitionContextValue = {
    push: go,
    isPending,
    isSupported: vtSupported() && !reducedMotion(),
  };

  return <TransitionContext.Provider value={value}>{children}</TransitionContext.Provider>;
}
