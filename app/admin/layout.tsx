'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  BedDouble,
  CalendarCheck,
  Building2,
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
import { isManager } from '@/lib/roles';
import { adminAPI } from '@/lib/admin-api';

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/admin/bookings', label: 'Bookings', icon: CalendarCheck },
  { href: '/admin/rooms', label: 'Rooms', icon: BedDouble },
  { href: '/admin/hotel', label: 'Hotel Info', icon: Building2 },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isLoginPage = pathname === '/admin/login';
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<{ id: string; text: string; time: string }[]>([]);
  const authResolved = useRef(false);

  useEffect(() => {
    if (isLoginPage) {
      setLoading(false);
      return;
    }

    const resolve = async (session: any) => {
      if (!session) {
        router.push('/admin/login');
        return;
      }
      let managerStatus = false;
      try {
        managerStatus = await isManager(session.user.id);
      } catch (err) {
        // If the role check fails (table not ready), keep the existing
        // behaviour: allow through, the login page assigns the role.
        console.warn('⚠️ Role check failed:', err);
        managerStatus = true;
      }
      if (!managerStatus) {
        router.push('/');
        return;
      }
      setUser(session.user);
    };

    const checkAuth = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        await resolve(session);
      } catch (err) {
        console.warn('⚠️ Auth check failed:', err);
      } finally {
        // Always release the loading gate, even if a network call throws,
        // so the portal can never get stuck on "Verifying access…".
        authResolved.current = true;
        setLoading(false);
      }
    };

    checkAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      // Skip the duplicate work for the initial session — checkAuth handles it.
      if (!authResolved.current) return;
      await resolve(session);
    });

    return () => subscription?.unsubscribe();
  }, [router, isLoginPage]);

  // Real notifications: pending bookings that need a manager's attention.
  useEffect(() => {
    if (isLoginPage || !user) return;
    let cancelled = false;
    adminAPI
      .getAllBookings()
      .then((bookings: any[]) => {
        if (cancelled) return;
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
    return () => {
      cancelled = true;
    };
  }, [user, isLoginPage]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/admin/login');
  };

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

  const email: string = user?.email ?? '';
  const displayName = email.split('@')[0] || 'Manager';
  const initials = displayName.slice(0, 2).toUpperCase();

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
            <div className="relative">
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
                  <div className="fixed inset-0 z-40" onClick={() => setBellOpen(false)} />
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
            <div className="relative">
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
                  <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                    <div className="border-b border-slate-100 px-4 py-3">
                      <p className="truncate text-sm font-semibold text-[#0F172A]">{email}</p>
                      <p className="text-xs text-slate-400">Signed in as manager</p>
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
                        href="/admin/hotel"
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
