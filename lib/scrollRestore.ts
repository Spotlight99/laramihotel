/**
 * Shared scroll-restore contract between ScrollRestoration, Rooms and
 * PageCurtain.
 *
 * WHY: On a reload the browser's own restore, our anchor restore, the
 * rooms pager's session restore and the brand curtain all run at once.
 * If the pager expands AFTER first paint, the page grows by ~2,800px and
 * every repin scrolls the visitor through the page — the "annoying fast
 * scroll on reload". The fix is one handshake:
 *
 *  - ScrollRestoration synchronously restores DURING hydration (before
 *    the curtain lifts) and pulses 'kelvina:restore-done' when stable.
 *  - Rooms reads its saved pager state during its FIRST RENDER (client
 *    component, sessionStorage present) so the correct number of rooms
 *    is in the very first paint — no post-paint growth, no jumps.
 *  - PageCurtain stays up until restore-done (or a short timeout), so
 *    any remaining sub-pixel settle happens covered, never visible.
 *
 * This module is the single source of truth for those keys/events.
 */

export const RESTORE_DONE_EVENT = 'kelvina:restore-done';
export const RESTORE_ANCHOR_KEY_PREFIX = 'scrollanchor:';
export const ROOMS_STATE_KEY = 'rooms-board-state';

export function markRestoreDone() {
  try {
    window.dispatchEvent(new CustomEvent(RESTORE_DONE_EVENT));
  } catch {
    /* non-DOM context — nothing to signal */
  }
}

/** Rooms pager state must be known during first render, not after mount. */
export function readRoomsBoardStateSync(): { rate: string; shown: number } | null {
  try {
    const raw = sessionStorage.getItem(ROOMS_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { rate?: unknown; shown?: unknown };
    const rateOk =
      parsed.rate === 'night' || parsed.rate === 'halfDay' || parsed.rate === 'shortRest';
    const shownOk =
      typeof parsed.shown === 'number' && Number.isFinite(parsed.shown) && parsed.shown > 0;
    if (!rateOk && !shownOk) return null;
    return {
      rate: rateOk ? (parsed.rate as string) : 'night',
      shown: shownOk ? Math.floor(parsed.shown as number) : 6, // PAGE_SIZE in Rooms.tsx
    };
  } catch {
    return null;
  }
}
