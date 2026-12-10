'use client';

import { createContext, useContext } from 'react';

/**
 * 2026 page-transition primitive for this stack (Next 14 / React 18).
 *
 * Next 14 has no useTransitionRouter and React 19's <ViewTransition> isn't
 * available, so the professional pattern is the browser View Transitions API
 * (document.startViewTransition). The route change is committed synchronously
 * inside the update callback via flushSync, so the browser captures the new
 * DOM rather than a half-rendered one. On browsers without the API (older
 * Safari, embedded webviews) the call degrades to a plain client navigation —
 * no hard reloads are ever introduced.
 */

export type TransitionContextValue = {
  /** Client-side navigate with a view transition. */
  push: (href: string) => void;
  isPending: boolean;
  isSupported: boolean;
};

export const TransitionContext = createContext<TransitionContextValue | null>(null);

export function useTransitionNav(): TransitionContextValue {
  const ctx = useContext(TransitionContext);
  if (!ctx) throw new Error('useTransitionNav must be used inside TransitionProvider');
  return ctx;
}

export function vtSupported(): boolean {
  return typeof document !== 'undefined' && typeof document.startViewTransition === 'function';
}

export function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Run `update` inside a view transition. The caller commits its DOM change
 * synchronously (flushSync) inside `update` so the browser captures the new
 * state after the change is rendered.
 */
export function runWithViewTransition(update: () => void): Promise<void> {
  if (!vtSupported() || reducedMotion()) {
    update();
    return Promise.resolve();
  }
  try {
    const transition = document.startViewTransition(() => {
      update();
    });
    return transition.finished.catch(() => {});
  } catch {
    update();
    return Promise.resolve();
  }
}
