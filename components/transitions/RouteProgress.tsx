'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Thin gold progress bar for client-side navigations.
 *
 * Why: NNGroup's response-time model — under 100ms a change needs no
 * indicator, 1s interrupts flow. Kept honest: it only appears when a route
 * change takes longer than 120ms, then completes the instant the new route
 * paints. It is purely decorative (aria-hidden) and lives outside the view
 * transition snapshot so it never cross-fades with the page.
 */
export default function RouteProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const key = `${pathname}?${search?.toString() ?? ''}`;
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');
  const pendingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doneRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevKey = useRef(key);

  useEffect(() => {
    if (prevKey.current === key) return;
    prevKey.current = key;

    if (doneRef.current) clearTimeout(doneRef.current);
    // Delay showing the bar so quick cached navigations show nothing.
    pendingRef.current = setTimeout(() => setState('loading'), 120);

    // Route committed → finish, then fade away.
    const finish = () => {
      if (pendingRef.current) clearTimeout(pendingRef.current);
      setState('done');
      doneRef.current = setTimeout(() => setState('idle'), 260);
    };
    const raf = requestAnimationFrame(() => requestAnimationFrame(finish));

    return () => {
      cancelAnimationFrame(raf);
      if (pendingRef.current) clearTimeout(pendingRef.current);
    };
  }, [key]);

  useEffect(() => () => {
    if (pendingRef.current) clearTimeout(pendingRef.current);
    if (doneRef.current) clearTimeout(doneRef.current);
  }, []);

  if (state === 'idle') return null;
  return <div aria-hidden="true" className={`route-progress route-progress-${state}`} />;
}
