# Page Transitions — Decisions Record

**Date:** 2026-12-10 · **Commit:** `123253d` · **Status:** live on kelvinahotel.vercel.app
**Decided by:** Tonia (auto mode, per Emmanuel's instruction to choose and report)

## Why these choices

Stack is **Next 14.2 / React 18**, so Next 15's built-in view-transition hooks
don't exist. The professional 2026 pattern for this stack is the browser
**View Transitions API** (`document.startViewTransition`) with graceful
fallback to plain client navigation — no library that re-implements what the
platform now does natively.

## The taste calls (decided)

| # | Decision | Rationale |
|---|----------|-----------|
| 1 | **Warm cross-fade page-to-page, ~260ms**, gentle 8px rise, ease-out | Content is unrelated between routes; cross-fade is the honest default. Long fades feel laggy, instant cuts feel broken. 260ms sits in the proven 200–300ms band. |
| 2 | **Forest + gold brand curtain on full reload / direct open only** | Kills the old white-flash → content-pop. Never on SPA navigations (would feel heavy). Pointer-events none, so it can never block a tap or fight scroll restoration. |
| 3 | **Thin gold progress bar, only after 120ms** | NNGroup response-time model: under ~100ms no indicator is needed. Fast cached navigations show nothing; slow ones get feedback instead of a dead-feeling page. |
| 4 | **Route skeletons over spinners / "Loading…" text** | Layout-matched skeletons (booking route) remove perceived wait and prevent content jump. Spinners communicate "something is wrong"; skeletons communicate "your page is arriving". |
| 5 | **Header stays put during fades** (`view-transition-name: site-header`) | Persistent chrome that cross-fades with content feels unstable. The page changes; the frame doesn't. |
| 6 | **Reduced motion = instant everything** | `prefers-reduced-motion`: no fades, no curtain, no bar, instant navigation. Non-negotiable accessibility baseline, not a nice-to-have. |
| 7 | **Transitions never touch scroll restoration or anchors** | In-page `#anchor` jumps stay with native smooth scroll + ScrollRestoration (`e38b928`). Raw `<a href>` hard-reloads were converted to client navigations only where a route actually changes. |

## Invariants (do not regress)

- Scroll-history restore (`e38b928`) must keep working exactly: saved position
  wins on reload/back, hash applies only on fresh visits, manual scroll cancels
  restore. Verified live after `123253d`.
- No navigation may ever degrade to a hard document reload from an in-app tap.
- Every transition must be skippable by reduced-motion and must time out
  safely (5s guard in TransitionProvider) rather than trapping the user.
- Visual language stays forest/gold/cream tokens already in `globals.css` —
  transitions introduce no new palette or typeface.

## Files

- `lib/transition.ts` — context + feature detection
- `components/transitions/TransitionProvider.tsx` — delegated click → view transition
- `components/transitions/PageCurtain.tsx` — reload curtain
- `components/transitions/RouteProgress.tsx` — gold progress bar
- `app/booking/loading.tsx` — route skeleton
- `app/globals.css` — `::view-transition-*` keyframes, curtain, bar, skeleton
