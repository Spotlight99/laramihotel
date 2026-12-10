'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import clsx from 'clsx';
import { adminAPI, type AuditEntry } from '@/lib/admin-api';
import { PageHeader, TableSkeleton, ErrorNote } from '@/components/admin/ui';
import ActivityRow from '@/components/admin/ActivityRow';

const PAGE_SIZE = 25;

const CATEGORY_TABS = [
  { value: '', label: 'All changes' },
  { value: 'booking', label: 'Bookings' },
  { value: 'payment', label: 'Payments' },
  { value: 'room', label: 'Rooms' },
  { value: 'hotel', label: 'Hotel profile' },
  { value: 'account', label: 'Accounts' },
];

const ACTOR_OPTIONS = [
  { value: '', label: 'Everyone' },
  { value: 'manager', label: 'Managers' },
  { value: 'guest', label: 'Guests' },
  { value: 'system', label: 'System' },
];

export default function ActivityHistoryPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');
  const [actorType, setActorType] = useState('');
  const [query, setQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminAPI.getActivity({
        category: category || undefined,
        actor_type: actorType || undefined,
        q: query.trim() || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        page_size: PAGE_SIZE,
      });
      setEntries(Array.isArray(data?.results) ? data.results : []);
      setCount(typeof data?.count === 'number' ? data.count : 0);
    } catch (err: any) {
      setError(err?.message || 'Could not load the history. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [category, actorType, query, dateFrom, dateTo, page]);

  // Debounce the search box slightly so typing doesn't spam the API.
  useEffect(() => {
    const id = window.setTimeout(load, query ? 350 : 0);
    return () => window.clearTimeout(id);
  }, [load, query]);

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const resetPage = () => setPage(1);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <PageHeader
        title="History"
        subtitle="Every change across bookings, payments, rooms, the hotel profile and manager accounts — who did it, what changed, and when."
      />

      {/* Category tabs */}
      <div className="flex flex-wrap gap-2">
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.value || 'all'}
            type="button"
            onClick={() => {
              setCategory(tab.value);
              resetPage();
            }}
            className={clsx(
              'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
              category === tab.value
                ? 'bg-[#0F172A] text-white'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="relative block sm:col-span-2">
            <span className="sr-only">Search history</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                resetPage();
              }}
              placeholder="Search guest, room, booking ref, or manager…"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#C8A96A] focus:ring-2 focus:ring-[#C8A96A]/30"
            />
          </label>
          <label className="block">
            <span className="sr-only">Who</span>
            <select
              value={actorType}
              onChange={(e) => {
                setActorType(e.target.value);
                resetPage();
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#C8A96A] focus:ring-2 focus:ring-[#C8A96A]/30"
            >
              {ACTOR_OPTIONS.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-2">
            <label className="flex-1">
              <span className="sr-only">From date</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  resetPage();
                }}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#C8A96A] focus:ring-2 focus:ring-[#C8A96A]/30"
              />
            </label>
            <span className="text-xs text-slate-400">to</span>
            <label className="flex-1">
              <span className="sr-only">To date</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  resetPage();
                }}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#C8A96A] focus:ring-2 focus:ring-[#C8A96A]/30"
              />
            </label>
          </div>
        </div>
      </div>

      {error && <ErrorNote message={error} />}

      <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        {loading ? (
          <TableSkeleton label="Loading history" />
        ) : entries.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            No changes recorded for this view yet. New bookings, payments,
            room and profile edits will appear here as they happen.
          </p>
        ) : (
          <>
            <p className="mb-4 text-xs font-medium uppercase tracking-wide text-slate-400">
              {count.toLocaleString()} {count === 1 ? 'change' : 'changes'}
            </p>
            <ul className="divide-y divide-slate-100">
              {entries.map((entry) => (
                <li key={entry.id} className="py-4 first:pt-0 last:pb-0">
                  <ActivityRow item={entry} />
                </li>
              ))}
            </ul>

            {totalPages > 1 && (
              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" /> Previous
                </button>
                <span className="text-xs text-slate-500">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
