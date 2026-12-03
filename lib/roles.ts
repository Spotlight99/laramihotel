import { supabase } from './auth';

// The role is only a UI hint — the backend enforces IsManager on every
// request — so we cache it aggressively and never let it block the portal.
// Two layers: an in-memory cache for the tab, and localStorage so a return
// visit renders instantly instead of waiting on a network round-trip.
const MEMORY_TTL_MS = 60_000;
const PERSIST_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const STORAGE_PREFIX = 'kelvina:role:';

let roleCache: { userId: string; role: string | null; at: number } | null = null;

const readStored = (userId: string): { role: string | null; at: number } | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + userId);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.at !== 'number') return null;
    if (Date.now() - parsed.at > PERSIST_TTL_MS) return null;
    return { role: typeof parsed.role === 'string' ? parsed.role : null, at: parsed.at };
  } catch {
    return null;
  }
};

const writeStored = (userId: string, role: string | null) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_PREFIX + userId,
      JSON.stringify({ role, at: Date.now() })
    );
  } catch {
    /* storage full or blocked — the memory cache still works */
  }
};

const remember = (userId: string, role: string | null) => {
  roleCache = { userId, role, at: Date.now() };
  writeStored(userId, role);
};

// Synchronous read used by the admin shell to render without a network call.
export const getCachedRole = (userId: string): string | null => {
  if (roleCache && roleCache.userId === userId && Date.now() - roleCache.at < MEMORY_TTL_MS) {
    return roleCache.role;
  }
  const stored = readStored(userId);
  return stored ? stored.role : null;
};

const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });

// Returns the role, or null when the user has no row (the login page assigns
// 'manager' on first sign-in). Throws only when the result is genuinely
// unknown after the timeout — callers treat that as "fail open".
export const checkUserRole = async (userId: string, timeoutMs = 4000): Promise<string | null> => {
  if (roleCache && roleCache.userId === userId && Date.now() - roleCache.at < MEMORY_TTL_MS) {
    return roleCache.role;
  }
  try {
    const query = Promise.resolve(
      supabase.from('user_roles').select('role').eq('user_id', userId).single()
    ) as unknown as Promise<{ data: any; error: any }>;
    const { data, error } = await withTimeout(query, timeoutMs, 'role check');

    if (error) {
      // Missing table or missing row: a known "no role yet", not a failure.
      if (error.code === 'PGRST116' || error.code === '42P01') {
        remember(userId, null);
        return null;
      }
      throw error;
    }

    const role = data?.role || null;
    remember(userId, role);
    return role;
  } catch (err) {
    // Offline or slow: fall back to whatever we last knew instead of
    // blocking (or bouncing a manager out) over a transient failure.
    const stored = readStored(userId);
    if (stored) {
      roleCache = { userId, role: stored.role, at: Date.now() };
      return stored.role;
    }
    throw err;
  }
};

export const isManager = async (userId: string, timeoutMs = 4000): Promise<boolean> => {
  try {
    return (await checkUserRole(userId, timeoutMs)) === 'manager';
  } catch {
    return getCachedRole(userId) === 'manager';
  }
};

// Background refresh: bypass the memory cache so a revoked role is caught,
// without holding up the UI. Failures leave the cached value untouched.
export const revalidateRole = async (userId: string, timeoutMs = 4000): Promise<string | null> => {
  roleCache = null;
  try {
    return await checkUserRole(userId, timeoutMs);
  } catch {
    return getCachedRole(userId);
  }
};

export const assignRole = async (userId: string, role: 'manager' | 'guest') => {
  try {
    const query = Promise.resolve(
      supabase.from('user_roles').upsert([{ user_id: userId, role }], { onConflict: 'user_id' })
    ) as unknown as Promise<{ error: any }>;
    const { error } = await withTimeout(query, 4000, 'role assign');

    if (error) {
      console.error('❌ Error assigning role:', error);
      return false;
    }

    remember(userId, role);
    return true;
  } catch (err) {
    console.error('❌ Error assigning role:', err);
    return false;
  }
};
