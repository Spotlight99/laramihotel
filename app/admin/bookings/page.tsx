'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Eye,
  X,
  Mail,
  Phone,
  BedDouble,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import clsx from 'clsx';
import { adminAPI } from '@/lib/admin-api';
import {
  BookingStatusBadge,
  PaymentStatusBadge,
  ErrorNote,
  PageHeader,
  Spinner,
  EmptyState,
  naira,
  formatDate,
} from '@/components/admin/ui';

interface Booking {
  id: number;
  room: {
    id: number;
    room_number: string;
    room_type: string;
    price_per_night: number;
  } | null;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  check_in: string;
  check_out: string;
  status: string;
  payment_status: string;
  amount_paid: number;
  total_price: number;
  created_at: string;
}

type StatusTab = 'all' | 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED';

const TABS: { id: StatusTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'PENDING', label: 'Pending' },
  { id: 'CONFIRMED', label: 'Confirmed' },
  { id: 'CHECKED_IN', label: 'Checked In' },
  { id: 'CHECKED_OUT', label: 'Checked Out' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

const PAGE_SIZE = 20;

function nightsBetween(checkIn: string, checkOut: string) {
  const a = new Date(checkIn).getTime();
  const b = new Date(checkOut).getTime();
  if (isNaN(a) || isNaN(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

function initials(name: string) {
  return (name || '?')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export default function BookingsManagement() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusTab>('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Booking | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const load = async () => {
    try {
      const data = await adminAPI.getAllBookings();
      setBookings(data as Booking[]);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to load bookings');
      setSessionExpired(err?.name === 'SessionExpiredError');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // Keep the list fresh without a manual reload: refetch when the tab regains
    // focus and every 30s while it is visible.
    const refresh = () => {
      if (document.visibilityState === 'visible') load();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const id = window.setInterval(refresh, 30_000);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      const matchStatus = statusFilter === 'all' || b.status === statusFilter;
      if (!matchStatus) return false;
      if (!q) return true;
      return (
        b.guest_name?.toLowerCase().includes(q) ||
        b.guest_email?.toLowerCase().includes(q) ||
        String(b.id).includes(q) ||
        (b.room?.room_number ?? '').toLowerCase().includes(q)
      );
    });
  }, [bookings, statusFilter, search]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const tabCount = (id: StatusTab) =>
    id === 'all' ? bookings.length : bookings.filter((b) => b.status === id).length;

  const runAction = async (
    booking: Booking,
    action: 'confirm' | 'checkin' | 'checkout' | 'cancel'
  ) => {
    setActionLoading(booking.id);
    setActionError(null);
    setSessionExpired(false);
    try {
      if (action === 'confirm') await adminAPI.confirmBooking(booking.id);
      if (action === 'checkin') await adminAPI.checkInGuest(booking.id);
      if (action === 'checkout') await adminAPI.checkoutGuest(booking.id);
      if (action === 'cancel') await adminAPI.cancelBooking(booking.id);
      await load();
      setSelected(null);
      setConfirmingCancel(false);
    } catch (err: any) {
      setActionError(err?.message || 'Action failed');
      setSessionExpired(err?.name === 'SessionExpiredError');
    } finally {
      setActionLoading(null);
    }
  };

  const setPayment = async (booking: Booking, paymentStatus: string) => {
    setActionLoading(booking.id);
    setActionError(null);
    setSessionExpired(false);
    try {
      await adminAPI.markPaid(booking.id, paymentStatus);
      await load();
      setSelected(null);
    } catch (err: any) {
      setActionError(err?.message || 'Could not update payment');
      setSessionExpired(err?.name === 'SessionExpiredError');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookings"
        subtitle="Manage guest bookings and move each reservation through its stay"
      />

      {error && <ErrorNote message={error} />}
      {actionError && <ErrorNote message={actionError} />}
      {sessionExpired && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>Your session has expired, so that change wasn’t saved.</span>
          <a
            href="/admin/login"
            className="rounded-full bg-[#C8A96A] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#b8871f]"
          >
            Sign in again
          </a>
        </div>
      )}

      {/* Search */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search guests, booking ID, room…"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-700 placeholder:text-slate-400 transition-all focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/30"
          />
        </div>
      </div>

      {/* Status tabs */}
      <div className="no-scrollbar flex gap-1 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setStatusFilter(t.id)}
            className={clsx(
              'flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-medium transition-all',
              statusFilter === t.id
                ? 'bg-[#0F172A] text-white'
                : 'text-slate-500 hover:bg-white hover:text-slate-700'
            )}
          >
            {t.label}
            <span
              className={clsx(
                'rounded-full px-1.5 py-0.5 text-[11px]',
                statusFilter === t.id ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-500'
              )}
            >
              {tabCount(t.id)}
            </span>
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        {loading ? (
          <Spinner label="Loading bookings…" />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No bookings found"
            hint={
              bookings.length === 0
                ? 'New guest bookings will appear here.'
                : 'Try a different search or status filter.'
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/50">
                    {[
                      'Booking ID',
                      'Guest',
                      'Room',
                      'Check-In',
                      'Check-Out',
                      'Nights',
                      'Amount',
                      'Status',
                      '',
                    ].map((h) => (
                      <th
                        key={h}
                        className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((b, i) => (
                    <tr
                      key={b.id}
                      onClick={() => {
                        setSelected(b);
                        setConfirmingCancel(false);
                      }}
                      className={clsx(
                        'group cursor-pointer border-b border-slate-50 transition-colors hover:bg-slate-50/70',
                        i === pageItems.length - 1 && 'border-none'
                      )}
                    >
                      <td className="px-5 py-4">
                        <span className="font-mono text-xs font-semibold text-[#C8A96A]">
                          #{b.id}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-200 to-slate-300">
                            <span className="text-[10px] font-bold text-slate-600">
                              {initials(b.guest_name)}
                            </span>
                          </div>
                          <div>
                            <p className="whitespace-nowrap text-sm font-medium text-[#0F172A]">
                              {b.guest_name}
                            </p>
                            <p className="text-[11px] text-slate-400">{b.guest_email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {b.room?.room_number ?? '—'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {b.room?.room_type ?? 'Unassigned'}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span className="text-sm text-[#334155]">{formatDate(b.check_in)}</span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span className="text-sm text-[#334155]">{formatDate(b.check_out)}</span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span className="text-sm text-slate-500">
                          {nightsBetween(b.check_in, b.check_out)}N
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span className="text-sm font-semibold text-[#0F172A]">
                          {naira(b.total_price)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <BookingStatusBadge status={b.status} />
                          <PaymentStatusBadge status={b.payment_status} />
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <button className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 opacity-100 transition-opacity hover:bg-slate-200 lg:opacity-0 lg:group-hover:opacity-100">
                          <Eye className="h-3.5 w-3.5 text-slate-500" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/30 px-5 py-3">
              <p className="text-xs text-slate-400">
                Showing {pageItems.length} of {filtered.length} bookings
              </p>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 transition-colors hover:bg-white disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5 text-slate-500" />
                </button>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F172A] text-xs font-medium text-white">
                  {page}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                  disabled={page === pageCount}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 transition-colors hover:bg-white disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Detail drawer */}
      {selected && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/30"
            onClick={() => {
              setSelected(null);
              setConfirmingCancel(false);
            }}
          />
          <div className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-100 bg-white shadow-2xl sm:w-96">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">Booking Details</p>
                <p className="font-mono text-xs text-[#C8A96A]">#{selected.id}</p>
              </div>
              <button
                onClick={() => {
                  setSelected(null);
                  setConfirmingCancel(false);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 transition-colors hover:bg-slate-200"
              >
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <BookingStatusBadge status={selected.status} />
                  <PaymentStatusBadge status={selected.payment_status} />
                </div>
                <span className="text-xs text-slate-400">
                  {nightsBetween(selected.check_in, selected.check_out)} night
                  {nightsBetween(selected.check_in, selected.check_out) === 1 ? '' : 's'}
                </span>
              </div>

              <div className="space-y-3 rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Guest
                </p>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-slate-200 to-slate-300">
                    <span className="text-sm font-bold text-slate-600">
                      {initials(selected.guest_name)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#0F172A]">{selected.guest_name}</p>
                </div>
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    {selected.guest_email}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {selected.guest_phone}
                  </div>
                </div>
              </div>

              <div className="space-y-2 rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Room
                </p>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-base font-bold text-[#0F172A]">
                      Room {selected.room?.room_number ?? '—'}
                    </p>
                    <p className="text-xs text-slate-400">
                      {selected.room?.room_type ?? 'Unassigned'}
                    </p>
                  </div>
                  <BedDouble className="h-5 w-5 text-slate-300" />
                </div>
              </div>

              <div className="space-y-3 rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Stay
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] text-slate-400">Check-In</p>
                    <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                      {formatDate(selected.check_in)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-400">Check-Out</p>
                    <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                      {formatDate(selected.check_out)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-slate-200 pt-3">
                  <span className="text-xs text-slate-500">Total (VAT inclusive)</span>
                  <span className="text-base font-bold text-[#0F172A]">
                    {naira(selected.total_price)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Amount Paid</span>
                  <span
                    className={clsx(
                      'text-sm font-semibold',
                      Number(selected.amount_paid) >= Number(selected.total_price)
                        ? 'text-emerald-600'
                        : 'text-slate-600'
                    )}
                  >
                    {naira(selected.amount_paid ?? 0)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl border border-amber-100 bg-amber-50 p-4">
                <p className="text-xs font-semibold text-amber-800">Booking Flow</p>
                {[
                  { label: 'Pending', desc: 'Awaiting confirmation' },
                  { label: 'Confirmed', desc: 'Reservation accepted' },
                  { label: 'Checked In', desc: 'Guest has arrived' },
                  { label: 'Checked Out', desc: 'Guest has checked out' },
                ].map((s) => (
                  <div key={s.label} className="flex items-center gap-2 text-[11px] text-amber-700">
                    <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-amber-400" />
                    <span className="font-medium">{s.label}</span>
                    <span className="text-amber-600">—</span>
                    <span>{s.desc}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 p-5">
              {/* Stay lifecycle */}
              {selected.status === 'PENDING' && (
                <button
                  onClick={() => runAction(selected, 'confirm')}
                  disabled={actionLoading === selected.id}
                  className="w-full rounded-xl bg-[#C8A96A] py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#B8994A] disabled:opacity-60"
                >
                  {actionLoading === selected.id ? 'Working…' : 'Confirm Booking'}
                </button>
              )}
              {selected.status === 'CONFIRMED' && (
                <button
                  onClick={() => runAction(selected, 'checkin')}
                  disabled={actionLoading === selected.id}
                  className="w-full rounded-xl bg-[#C8A96A] py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#B8994A] disabled:opacity-60"
                >
                  {actionLoading === selected.id ? 'Working…' : 'Check In Guest'}
                </button>
              )}
              {selected.status === 'CHECKED_IN' && (
                <button
                  onClick={() => runAction(selected, 'checkout')}
                  disabled={actionLoading === selected.id}
                  className="w-full rounded-xl bg-[#C8A96A] py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#B8994A] disabled:opacity-60"
                >
                  {actionLoading === selected.id ? 'Working…' : 'Check Out Guest'}
                </button>
              )}

              {/* Payment — tracked separately from the stay */}
              {selected.status !== 'CANCELLED' && (
                <div className="space-y-1.5 rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Payment
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { value: 'UNPAID', label: 'Unpaid' },
                      { value: 'DEPOSIT_PAID', label: 'Deposit' },
                      { value: 'PAID', label: 'Paid' },
                      { value: 'REFUNDED', label: 'Refunded' },
                    ].map((p) => (
                      <button
                        key={p.value}
                        onClick={() => setPayment(selected, p.value)}
                        disabled={
                          actionLoading === selected.id ||
                          selected.payment_status === p.value
                        }
                        className={clsx(
                          'rounded-lg border py-1.5 text-xs font-medium transition-colors disabled:opacity-100',
                          selected.payment_status === p.value
                            ? 'border-[#0F172A] bg-[#0F172A] text-white'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        )}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {['PENDING', 'CONFIRMED', 'CHECKED_IN'].includes(selected.status) &&
                (confirmingCancel ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                    <p className="text-sm text-red-700">
                      Cancel the booking for <span className="font-semibold">{selected.guest_name}</span>? The
                      room becomes available again and this cannot be undone.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => runAction(selected, 'cancel')}
                        disabled={actionLoading === selected.id}
                        className="flex-1 rounded-lg bg-red-600 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-60"
                      >
                        {actionLoading === selected.id ? 'Cancelling…' : 'Yes, cancel booking'}
                      </button>
                      <button
                        onClick={() => setConfirmingCancel(false)}
                        disabled={actionLoading === selected.id}
                        className="flex-1 rounded-lg border border-slate-200 bg-white py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60"
                      >
                        Keep booking
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmingCancel(true)}
                    disabled={actionLoading === selected.id}
                    className="w-full rounded-xl border border-red-200 py-2.5 text-sm font-medium text-red-500 transition-colors hover:bg-red-50 disabled:opacity-60"
                  >
                    Cancel Booking
                  </button>
                ))}
              <button
                onClick={() => {
                  setSelected(null);
                  setConfirmingCancel(false);
                }}
                className="w-full rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
