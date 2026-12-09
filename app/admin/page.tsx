'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BedDouble,
  Users,
  Banknote,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { adminAPI } from '@/lib/admin-api';
import { BookingStatusBadge, ErrorNote, Spinner, naira, formatDate, GOLD } from '@/components/admin/ui';
import { localDateKey, parseDateOnly } from '@/lib/bookingUtils';

interface Room {
  id: number;
  room_number: string;
  room_type: string;
  price_per_night: string;
  status: string;
  capacity: number;
  is_active: boolean;
}

interface Booking {
  id: number;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  room: { id: number; room_number: string; room_type: string } | null;
  check_in: string;
  check_out: string;
  number_of_nights: number;
  total_price: string;
  status: string;
  created_at: string;
}

const ROOM_COLORS: Record<string, string> = {
  AVAILABLE: '#10B981',
  OCCUPIED: '#334155',
  RESERVED: '#C8A96A',
  MAINTENANCE: '#F59E0B',
};
const ROOM_LABELS: Record<string, string> = {
  AVAILABLE: 'Available',
  OCCUPIED: 'Occupied',
  RESERVED: 'Reserved',
  MAINTENANCE: 'Maintenance',
};

function shortNaira(v: number) {
  if (v >= 1_000_000) return `₦${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `₦${(v / 1_000).toFixed(0)}k`;
  return `₦${v}`;
}

export default function AdminDashboard() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    if (!firstLoad.current) setRefreshing(true);
    try {
      const [roomsData, bookingsData] = await Promise.all([
        adminAPI.getAllRooms(),
        adminAPI.getAllBookings(),
      ]);
      setRooms(Array.isArray(roomsData) ? roomsData : []);
      setBookings(Array.isArray(bookingsData) ? bookingsData : []);
      setUpdatedAt(new Date());
      setError(null);
    } catch (err: any) {
      if (firstLoad.current) setError(err?.message || 'Failed to load dashboard data');
    } finally {
      firstLoad.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    // Refresh when the tab regains focus, and every 30s while it is visible,
    // so new bookings and status changes appear without a manual reload.
    const onFocus = () => {
      if (document.visibilityState === 'visible') load();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    const id = window.setInterval(onFocus, 30_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      window.clearInterval(id);
    };
  }, [load]);

  const stats = useMemo(() => {
    // The admin API returns every room, including ones taken off sale, so the
    // manager can still edit and reactivate them. Those rooms are not part of
    // the sellable inventory: counting them would report more rooms available
    // than the guest site can ever sell, and would drag occupancy down.
    const activeRooms = rooms.filter((r) => r.is_active !== false);
    const totalRooms = activeRooms.length;
    const inactiveRooms = rooms.length - totalRooms;
    const count = (s: string) => activeRooms.filter((r) => (r.status || '').toUpperCase() === s).length;
    const occupied = count('OCCUPIED');
    const available = count('AVAILABLE');
    const reserved = count('RESERVED');
    const occupancyRate = totalRooms ? ((occupied / totalRooms) * 100).toFixed(1) : '0.0';

    const today = localDateKey();
    const now = new Date();
    // A booking counts as revenue once it is paid: the guest has checked in
    // (payment taken on arrival) or completed their stay. Pending/unconfirmed
    // and cancelled bookings are never counted.
    const paidStatuses = ['CHECKED_IN', 'CHECKED_OUT', 'COMPLETED'];
    const paid = bookings.filter((b) => paidStatuses.includes(b.status));

    const todayRevenue = paid
      .filter((b) => (b.check_in || '').slice(0, 10) === today)
      .reduce((sum, b) => sum + Number(b.total_price || 0), 0);

    const monthRevenue = paid
      .filter((b) => {
        const d = parseDateOnly(b.check_in || b.created_at);
        return (
          d !== null &&
          d.getMonth() === now.getMonth() &&
          d.getFullYear() === now.getFullYear()
        );
      })
      .reduce((sum, b) => sum + Number(b.total_price || 0), 0);

    const monthLabel = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });

    const dayOf = (v?: string | null) => (v || '').slice(0, 10);
    // "Expected" means still to happen today: a confirmed guest who has not
    // arrived yet, and an in-house guest who has not departed yet. Already
    // checked-in / checked-out bookings are not expected — they happened.
    const checkIns = bookings.filter(
      (b) => dayOf(b.check_in) === today && b.status === 'CONFIRMED'
    ).length;
    const checkOuts = bookings.filter(
      (b) => dayOf(b.check_out) === today && b.status === 'CHECKED_IN'
    ).length;

    return {
      totalRooms, inactiveRooms, occupied, available, reserved, occupancyRate,
      todayRevenue, monthRevenue, monthLabel, checkIns, checkOuts,
    };
  }, [rooms, bookings]);

  const revenueData = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const totals = new Array(12).fill(0);
    bookings
      .filter((b) => ['CHECKED_IN', 'CHECKED_OUT', 'COMPLETED'].includes(b.status))
      .forEach((b) => {
        const d = parseDateOnly(b.check_in || b.created_at);
        if (d) totals[d.getMonth()] += Number(b.total_price || 0);
      });
    return months.map((month, i) => ({ month, revenue: totals[i] }));
  }, [bookings]);

  const pieData = useMemo(
    () =>
      ['AVAILABLE', 'OCCUPIED', 'RESERVED', 'MAINTENANCE']
        .map((k) => ({
          name: ROOM_LABELS[k],
          value: rooms.filter(
            (r) => r.is_active !== false && (r.status || '').toUpperCase() === k
          ).length,
          color: ROOM_COLORS[k],
        }))
        .filter((d) => d.value > 0),
    [rooms]
  );

  // Busiest check-in days: count of paid stays starting on each weekday.
  // Shown as a real count, not a meaningless "relative load" percentage.
  const weekly = useMemo(() => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const counts = new Array(7).fill(0);
    bookings
      .filter((b) => ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'COMPLETED'].includes(b.status))
      .forEach((b) => {
        const d = parseDateOnly(b.check_in);
        if (d) counts[d.getDay()] += 1;
      });
    return days.map((day, i) => ({ day, stays: counts[i] }));
  }, [bookings]);

  const recent = useMemo(
    () =>
      [...bookings]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 5),
    [bookings]
  );

  if (loading) return <Spinner label="Loading dashboard…" />;
  if (error) return <ErrorNote message={error} />;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-end gap-1.5 text-xs text-slate-400">
        <span className={`h-1.5 w-1.5 rounded-full ${refreshing ? 'animate-pulse bg-amber-400' : 'bg-emerald-400'}`} />
        {refreshing
          ? 'Refreshing…'
          : updatedAt
            ? `Live · updated ${updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : 'Live'}
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard title="Occupancy Rate" value={`${stats.occupancyRate}%`} sub={`${stats.occupied} of ${stats.totalRooms} rooms`} icon={Activity} accent={GOLD} href="/admin/rooms" />
        <KpiCard title="Available Rooms" value={String(stats.available)} sub={`${stats.reserved} reserved`} icon={BedDouble} accent="#10B981" href="/admin/rooms" />
        <KpiCard title="Occupied Rooms" value={String(stats.occupied)} sub="Active guests" icon={Users} accent="#334155" href="/admin/rooms" />
        <KpiCard title="Today's Revenue" value={naira(stats.todayRevenue)} sub="Check-ins today" icon={Banknote} accent={GOLD} href="/admin/bookings" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard title="Monthly Revenue" value={naira(stats.monthRevenue)} sub={stats.monthLabel} icon={TrendingUp} accent="#8B5CF6" href="/admin/bookings" />
        <KpiCard title="Expected Check-ins" value={String(stats.checkIns)} sub="Today" icon={ArrowUpRight} accent="#10B981" href="/admin/bookings" />
        <KpiCard title="Expected Check-outs" value={String(stats.checkOuts)} sub="Today" icon={ArrowDownRight} accent="#F59E0B" href="/admin/bookings" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-8">
          <h3 className="text-sm font-semibold text-[#0F172A]">Revenue Overview</h3>
          <p className="mb-5 mt-0.5 text-xs text-slate-400">Booked revenue by check-in month</p>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={revenueData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={GOLD} stopOpacity={0.18} />
                  <stop offset="95%" stopColor={GOLD} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} tickFormatter={(v) => shortNaira(Number(v))} width={56} />
              <Tooltip formatter={(v: any) => [naira(Number(v)), 'Revenue']} />
              <Area type="monotone" dataKey="revenue" stroke={GOLD} strokeWidth={2.5} fill="url(#revGrad)" dot={false} activeDot={{ r: 4, fill: GOLD, stroke: '#fff', strokeWidth: 2 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-4">
          <h3 className="text-sm font-semibold text-[#0F172A]">Room Status</h3>
          <p className="mb-3 text-xs text-slate-400">
            {stats.totalRooms} sellable rooms
            {stats.inactiveRooms > 0 && ` · ${stats.inactiveRooms} off sale`}
          </p>
          <ResponsiveContainer width="100%" height={150}>
            <PieChart>
              <Pie data={pieData} cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={3} dataKey="value" startAngle={90} endAngle={-270}>
                {pieData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} stroke="none" />
                ))}
              </Pie>
              <Tooltip formatter={(v: any, name: any) => [`${v} rooms`, name]} />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-2 space-y-2">
            {pieData.map((d) => (
              <div key={d.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ backgroundColor: d.color }} />
                  <span className="text-xs text-slate-500">{d.name}</span>
                </div>
                <span className="text-xs font-semibold text-[#0F172A]">{d.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-5">
          <h3 className="text-sm font-semibold text-[#0F172A]">Check-ins by Day</h3>
          <p className="mb-4 text-xs text-slate-400">Number of stays starting on each weekday</p>
          <ResponsiveContainer width="100%" height={140}>
            <BarChart data={weekly} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} allowDecimals={false} width={28} />
              <Tooltip formatter={(v: any) => [`${v} ${Number(v) === 1 ? 'stay' : 'stays'}`, 'Check-ins']} />
              <Bar dataKey="stays" radius={[6, 6, 0, 0]} fill={GOLD} fillOpacity={0.85} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F172A]">Recent Bookings</h3>
            <Link href="/admin/bookings" className="text-xs font-medium text-[#C8A96A] hover:underline">
              View all
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No bookings yet</p>
          ) : (
            <div className="space-y-3">
              {recent.map((b) => (
                <div key={b.id} className="flex items-center gap-3">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-slate-100">
                    <span className="text-xs font-semibold text-slate-600">
                      {(b.guest_name || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-[#0F172A]">{b.guest_name}</p>
                    <p className="text-[11px] text-slate-400">
                      {formatDate(b.check_in)} → {formatDate(b.check_out)}
                    </p>
                  </div>
                  <BookingStatusBadge status={b.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <h3 className="mb-4 text-sm font-semibold text-[#0F172A]">Activity Feed</h3>
        {recent.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">No recent activity</p>
        ) : (
          <div className="space-y-4">
            {recent.slice(0, 6).map((b) => (
              <div key={`act-${b.id}`} className="flex items-start gap-3">
                <span
                  className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full"
                  style={{ backgroundColor: GOLD }}
                />
                <div className="min-w-0">
                  <p className="text-xs text-[#0F172A]">
                    <span className="font-medium">{b.guest_name || 'A guest'}</span>{' '}
                    <span className="text-slate-500">
                      {b.status === 'CONFIRMED'
                        ? 'confirmed a booking for'
                        : b.status === 'CANCELLED'
                          ? 'cancelled a booking for'
                          : b.status === 'CHECKED_IN'
                            ? 'checked in to'
                            : b.status === 'CHECKED_OUT' || b.status === 'COMPLETED'
                              ? 'checked out of'
                              : 'booked'}
                    </span>{' '}
                    Room {b.room?.room_number || '—'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {formatDate(b.check_in)} → {formatDate(b.check_out)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  icon: Icon,
  accent,
  href,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ElementType;
  accent: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A96A]/50"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-500">{title}</span>
        <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: `${accent}1A` }}>
          <Icon className="h-[18px] w-[18px]" style={{ color: accent }} />
        </div>
      </div>
      <div>
        <p className="text-2xl font-semibold tracking-tight text-[#0F172A]">{value}</p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="text-xs text-slate-400">{sub}</p>
          <ArrowUpRight className="h-3.5 w-3.5 flex-shrink-0 text-slate-300 transition-colors group-hover:text-[#C8A96A]" />
        </div>
      </div>
    </Link>
  );
}
