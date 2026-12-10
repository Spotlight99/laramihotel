'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  BedDouble,
  CalendarCheck,
  Building2,
  History,
  LogOut,
  Menu,
  X,
  Bell,
  ExternalLink,
  UserRound,
  Settings,
  LifeBuoy,
} from 'lucide-react';
import { supabase } from '@/lib/auth';
import { checkUserRole, getCachedRole, revalidateRole } from '@/lib/roles';
import { adminAPI } from '@/lib/admin-api';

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

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/admin/bookings', label: 'Bookings', icon: CalendarCheck },
  { href: '/admin/rooms', label: 'Rooms', icon: BedDouble },
  { href: '/admin/hotel', label: 'Hotel Info', icon: Building2 },
  { href: '/admin/activity', label: 'History', icon: History },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isLoginPage = pathname === '/admin/login' || pathname === '/admin/reset-password';
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<{ id: string; text: string; time: string }[]>([]);
  const [authError, setAuthError] = useState(false);
  const authResolved = useRef(false);
  const bellRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isLoginPage) {
      setLoading(false);
      return;
    }

    // A manager we already know about renders immediately from cache, then
    // the role is re-checked in the background. Everyone else waits for the
    // (bounded) session + role lookup below.
    const applySession = async (session: any) => {
      if (!session) {
        authResolved.current = true;
        setLoading(false);
        router.push('/admin/login');
        return;
      }

      const userId = session.user.id;
      const cached = getCachedRole(userId);

      if (cached === 'manager') {
        setUser(session.user);
        setLoading(false);
        authResolved.current = true;
        // Confirm in the background; only bounce if the role was revoked.
        revalidateRole(userId).then((role) => {
          if (role && role !== 'manager') router.push('/');
        });
        return;
      }

      try {
        const role = await checkUserRole(userId);
        if (role === 'manager') {
          setUser(session.user);
        } else {
          router.push('/');
        }
      } catch (err) {
        // Unknown after the timeout. The backend enforces manager on every
        // request, so letting the shell render is safe and beats a hang.
        console.warn('⚠️ Role check unavailable, allowing shell:', err);
        setUser(session.user);
      } finally {
        authResolved.current = true;
        setLoading(false);
      }
    };

    const checkAuth = async () => {
      try {
        const {
          data: { session },
        } = await withTimeout(
          Promise.resolve(supabase.auth.getSession()) as unknown as Promise<any>,
          5000,
          'session read'
        );
        await applySession(session);
      } catch (err) {
        // Could not read the session (offline / storage stall). Show a retry
        // panel instead of spinning forever.
        console.warn('⚠️ Auth check failed:', err);
        authResolved.current = true;
        setAuthError(true);
        setLoading(false);
      }
    };

    checkAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      // Skip the duplicate work for the initial session — checkAuth handles it.
      if (!authResolved.current) return;
      await applySession(session);
    });

    return () => subscription?.unsubscribe();
  }, [router, isLoginPage]);

  // Close the header popups on any tap outside them, or on Escape.
  // A `fixed inset-0` backdrop can't be used here: the header's `backdrop-blur`
  // creates a containing block, so a fixed child is trapped inside the 64px bar.
  useEffect(() => {
    if (!bellOpen && !menuOpen) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (bellOpen && bellRef.current && !bellRef.current.contains(target)) setBellOpen(false);
      if (menuOpen && menuRef.current && !menuRef.current.contains(target)) setMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBellOpen(false);
        setMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [bellOpen, menuOpen]);

  // Real notifications: pending bookings that need a manager's attention.
  // Deferred and cached so it never competes with the page's own data load.
  useEffect(() => {
    if (isLoginPage || !user) return;
    let cancelled = false;

    const load = () => {
      adminAPI
        .getBookings()
        .then((data: any) => {
          if (cancelled) return;
          const bookings: any[] = Array.isArray(data) ? data : data?.results || [];
          const pending = (bookings || []).filter((b) => b.status === 'PENDING');
          setNotifications(
            pending.slice(0, 8).map((b) => ({
              id: String(b.id),
              text: `${b.guest_name} booked room ${b.room?.room_number ?? '—'} · ${b.reference}`,
              time: b.created_at ? new Date(b.created_at).toLocaleString() : '',
            }))
          );
        })
        .catch(() => {
          /* notifications are non-critical; ignore failures */
        });
    };

    // Wait for the main thread to go idle so the page paints first.
    const idle = (window as any).requestIdleCallback;
    const handle = idle
      ? idle(load, { timeout: 2500 })
      : window.setTimeout(load, 800);

    return () => {
      cancelled = true;
      if (idle) (window as any).cancelIdleCallback?.(handle);
      else clearTimeout(handle);
    };
  }, [user, isLoginPage]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/admin/login');
  };

  // The signed-in manager's display name (Account Settings). Loaded here,
  // before any early return, so the sidebar/avatar/menu share one name.
  const email: string = user?.email ?? '';
  const [accountName, setAccountName] = useState('');
  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    adminAPI
      .getAccount()
      .then((account) => {
        if (!cancelled && account?.display_name) setAccountName(account.display_name);
      })
      .catch(() => {
        // Keep the email fallback; the settings page still works on retry.
      });
    return () => {
      cancelled = true;
    };
  }, [email, pathname]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-[#C8A96A]" />
          Verifying access…
        </div>
      </div>
    );
  }

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (authError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="mb-1 text-base font-semibold text-slate-900">Couldn&apos;t verify your session</p>
          <p className="mb-6 text-sm text-slate-500">
            The connection to the server timed out. This is usually temporary.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="w-full rounded-lg bg-[#C8A96A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#b3955a]"
          >
            Try again
          </button>
          <button
            onClick={() => router.push('/admin/login')}
            className="mt-3 w-full rounded-lg px-4 py-2 text-sm font-medium text-slate-500 transition hover:text-slate-800"
          >
            Sign in again
          </button>
        </div>
      </div>
    );
  }

  // The manager's own name from Account Settings, falling back to the
  // email local-part until they set one — so the sidebar/avatar always
  // show the same name the History records their actions under.
  const displayName = accountName.trim() || email.split('@')[0] || 'Manager';
  const initials = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || displayName.slice(0, 2).toUpperCase();

  const NavLinks = (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {NAV.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(item.href + '/');
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Icon className="h-[18px] w-[18px]" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 flex-col bg-[#0F172A] lg:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C8A96A] text-base font-bold text-[#0F172A]">
            K
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight text-white">Kelvina Hotel</p>
            <p className="text-[11px] text-slate-400">Manager Portal</p>
          </div>
        </div>
        {NavLinks}
        <div className="border-t border-white/10 p-3">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="mb-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            <ExternalLink className="h-[18px] w-[18px]" />
            View website
          </a>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-400"
          >
            <LogOut className="h-[18px] w-[18px]" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative flex h-full w-64 flex-col bg-[#0F172A]">
            <div className="flex items-center justify-between px-5 py-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C8A96A] text-base font-bold text-[#0F172A]">
                  K
                </div>
                <p className="text-sm font-semibold text-white">Kelvina Hotel</p>
              </div>
              <button onClick={() => setMobileOpen(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            {NavLinks}
            <div className="border-t border-white/10 p-3">
              <a
                href="/"
                target="_blank"
                rel="noreferrer"
                className="mb-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
              >
                <ExternalLink className="h-[18px] w-[18px]" />
                View website
              </a>
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 hover:text-red-400"
              >
                <LogOut className="h-[18px] w-[18px]" />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/80 px-4 backdrop-blur md:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-sm font-semibold text-[#0F172A]">
                {NAV.find((n) => (n.exact ? pathname === n.href : pathname.startsWith(n.href)))?.label ??
                  'Dashboard'}
              </p>
              <p className="hidden text-xs text-slate-400 sm:block">Kelvina Hotel management</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Notifications */}
            <div className="relative" ref={bellRef}>
              <button
                onClick={() => {
                  setBellOpen((v) => !v);
                  setMenuOpen(false);
                }}
                aria-label="Notifications"
                aria-expanded={bellOpen}
                className="relative rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              >
                <Bell className="h-5 w-5" />
                {notifications.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C8A96A] px-1 text-[10px] font-semibold text-[#0F172A]">
                    {notifications.length}
                  </span>
                )}
              </button>
              {bellOpen && (
                <>
                  <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                    <div className="border-b border-slate-100 px-4 py-3">
                      <p className="text-sm font-semibold text-[#0F172A]">Notifications</p>
                    </div>
                    <div className="max-h-80 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-6 text-center text-sm text-slate-400">
                          You&apos;re all caught up.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <Link
                            key={n.id}
                            href="/admin/bookings"
                            onClick={() => setBellOpen(false)}
                            className="flex items-start gap-3 border-b border-slate-50 px-4 py-3 last:border-0 hover:bg-slate-50"
                          >
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#C8A96A]" />
                            <span className="min-w-0">
                              <span className="block text-sm text-[#0F172A]">{n.text}</span>
                              <span className="block text-xs text-slate-400">{n.time}</span>
                            </span>
                          </Link>
                        ))
                      )}
                    </div>
                    <Link
                      href="/admin/bookings"
                      onClick={() => setBellOpen(false)}
                      className="block border-t border-slate-100 px-4 py-2.5 text-center text-xs font-medium text-[#0F172A] hover:bg-slate-50"
                    >
                      View all bookings
                    </Link>
                  </div>
                </>
              )}
            </div>

            {/* Profile menu */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => {
                  setMenuOpen((v) => !v);
                  setBellOpen(false);
                }}
                aria-label="Account menu"
                aria-expanded={menuOpen}
                className="flex items-center gap-2.5 rounded-xl py-1 pl-1 pr-2 transition-colors hover:bg-slate-100"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0F172A] text-xs font-semibold text-white">
                  {initials}
                </div>
                <div className="hidden text-left sm:block">
                  <p className="text-sm font-medium capitalize leading-tight text-[#0F172A]">
                    {displayName}
                  </p>
                  <p className="text-[11px] text-slate-400">{email}</p>
                </div>
              </button>
              {menuOpen && (
                <>
                  <div className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                    <div className="border-b border-slate-100 px-4 py-3">
                      <p className="truncate text-sm font-semibold text-[#0F172A]" title={email}>
                        {displayName}
                      </p>
                      <p className="truncate text-xs text-slate-400">{email} · Signed in as manager</p>
                    </div>
                    <div className="p-1.5">
                      <Link
                        href="/admin/hotel"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
                      >
                        <UserRound className="h-[18px] w-[18px]" />
                        Hotel profile
                      </Link>
                      <Link
                        href="/admin/settings"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
                      >
                        <Settings className="h-[18px] w-[18px]" />
                        Account settings
                      </Link>
                      <a
                        href="https://wa.me/2348146800508"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
                      >
                        <LifeBuoy className="h-[18px] w-[18px]" />
                        Get support
                      </a>
                    </div>
                    <div className="border-t border-slate-100 p-1.5">
                      <button
                        onClick={handleLogout}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-red-500 hover:bg-red-50"
                      >
                        <LogOut className="h-[18px] w-[18px]" />
                        Sign out
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 md:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
